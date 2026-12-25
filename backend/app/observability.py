"""Runtime metrics, structured request logging, redaction, alerting, and rate limiting."""

from collections import deque
import json
import logging
import threading
import time
from typing import Any
import uuid

from fastapi import HTTPException, Request
import httpx
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings
from app.security import get_client_ip

logger = logging.getLogger("dineyatra")

SENSITIVE_KEYS = frozenset({"authorization", "x-api-key", "wifi_password", "password"})


def redact_sensitive(data: dict[str, Any]) -> dict[str, Any]:
    """Redacts sensitive keys/headers before logging."""
    out: dict[str, Any] = {}
    for k, v in data.items():
        if k.lower() in SENSITIVE_KEYS:
            out[k] = "[REDACTED]"
        elif isinstance(v, dict):
            out[k] = redact_sensitive(v)
        else:
            out[k] = v
    return out


class MetricsRegistry:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.counters: dict[str, int] = {
            "requests_total": 0,
            "orders_created": 0,
            "tickets_transitioned": 0,
            "parties_seated": 0,
            "table_merges": 0,
            "reservations_expired": 0,
            "sim_runs": 0,
            "rate_limited": 0,
        }
        self.cpsat_solve_ms: deque[float] = deque(maxlen=100)
        self.request_ms: deque[float] = deque(maxlen=200)

    def inc(self, name: str, delta: int = 1) -> None:
        with self._lock:
            self.counters[name] = self.counters.get(name, 0) + delta

    def observe_cpsat(self, ms: float) -> None:
        with self._lock:
            self.cpsat_solve_ms.append(ms)

    def observe_request(self, ms: float) -> None:
        with self._lock:
            self.request_ms.append(ms)

    def snapshot(self, ws_clients: int, bus_mode: str) -> dict:
        with self._lock:
            req_samples = list(self.request_ms)
            cp_samples = list(self.cpsat_solve_ms)
            return {
                "counters": dict(self.counters),
                "ws_connected_clients": ws_clients,
                "event_bus_mode": bus_mode,
                "avg_request_ms": round(sum(req_samples) / len(req_samples), 2) if req_samples else 0.0,
                "avg_cpsat_solve_ms": round(sum(cp_samples) / len(cp_samples), 2) if cp_samples else 0.0,
                "cpsat_samples": len(cp_samples),
            }


metrics = MetricsRegistry()


class SlidingWindowRateLimiter:
    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str, limit_per_min: int) -> None:
        if limit_per_min <= 0:
            return
        now = time.monotonic()
        cutoff = now - 60.0
        with self._lock:
            q = self._buckets.setdefault(key, deque())
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= limit_per_min:
                metrics.inc("rate_limited")
                raise HTTPException(status_code=429, detail="Rate limit exceeded; retry in a moment")
            q.append(now)

    async def check_async(self, key: str, limit_per_min: int) -> None:
        """Uses Redis sorted-set sliding window when Redis event bus is active, else memory."""
        if limit_per_min <= 0:
            return
        from app.ws.hub import hub

        if hub.mode == "redis" and hub.redis is not None:
            redis_key = f"rl:{key}"
            now_ms = int(time.time() * 1000)
            cutoff_ms = now_ms - 60_000
            member = f"{now_ms}:{uuid.uuid4().hex[:8]}"
            try:
                pipe = hub.redis.pipeline(transaction=True)
                pipe.zremrangebyscore(redis_key, 0, cutoff_ms)
                pipe.zcard(redis_key)
                pipe.zadd(redis_key, {member: now_ms})
                pipe.expire(redis_key, 65)
                results = await pipe.execute()
                current_count = int(results[1])
                if current_count >= limit_per_min:
                    await hub.redis.zrem(redis_key, member)
                    metrics.inc("rate_limited")
                    raise HTTPException(status_code=429, detail="Rate limit exceeded; retry in a moment")
                return
            except HTTPException:
                raise
            except Exception as exc:
                logger.warning("Redis rate limiter error (%s); falling back to memory", exc)
        self.check(key, limit_per_min)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()


async def enforce_rate_limit(request: Request) -> None:
    settings = get_settings()
    client_ip = get_client_ip(request)
    await rate_limiter.check_async(f"{client_ip}:{request.url.path}", settings.rate_limit_per_min)


_alert_last_sent: dict[str, float] = {}
_alert_lock = threading.Lock()


import ipaddress
from urllib.parse import urlparse


def is_safe_webhook_url(url: str) -> bool:
    """Allows only public HTTPS webhook URLs (blocks http://, localhost, and private/link-local IPs)."""
    try:
        parsed = urlparse(url)
    except Exception:
        return False
    if parsed.scheme != "https" or not parsed.hostname:
        return False
    host = parsed.hostname.strip().lower()
    if host in {"localhost", "127.0.0.1", "::1"} or host.endswith(".local"):
        return False
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved:
            return False
    except ValueError:
        pass
    return True


async def send_alert_webhook(
    event_type: str,
    message: str,
    details: dict[str, Any] | None = None,
    debounce_sec: int = 60,
) -> bool:
    """Sends a debounced, scrubbed alert payload to an HTTPS-only settings.error_webhook_url."""
    settings = get_settings()
    url = settings.error_webhook_url.strip()
    if not url:
        return False
    if not is_safe_webhook_url(url):
        logger.warning("Rejected unsafe error_webhook_url (must be public HTTPS)")
        return False

    now = time.monotonic()
    with _alert_lock:
        last = _alert_last_sent.get(event_type, 0.0)
        if now - last < debounce_sec:
            return False
        _alert_last_sent[event_type] = now

    payload: dict[str, Any] = {
        "env": settings.app_env,
        "event_type": event_type,
        "message": message[:500],
        "details": redact_sensitive(details or {}),
    }
    try:
        async with httpx.AsyncClient(timeout=5.0, follow_redirects=False) as client:
            await client.post(url, json=payload)
        return True
    except Exception as exc:
        logger.warning("Failed to send alert webhook: %s", exc)
        return False


class RequestLogMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        req_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())[:8]
        request.state.req_id = req_id
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000.0
        metrics.inc("requests_total")
        metrics.observe_request(elapsed_ms)
        response.headers["X-Request-ID"] = req_id
        log_record = redact_sensitive(
            {
                "req_id": req_id,
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "ms": round(elapsed_ms, 2),
                "client_ip": get_client_ip(request),
            }
        )
        logger.info(json.dumps(log_record))
        return response
