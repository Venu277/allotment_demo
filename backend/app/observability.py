"""Runtime metrics, structured request logging, and lightweight rate limiting."""

from collections import deque
import json
import logging
import threading
import time
import uuid

from fastapi import HTTPException, Request
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings

logger = logging.getLogger("dineyatra")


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

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()


def enforce_rate_limit(request: Request) -> None:
    settings = get_settings()
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"{client_ip}:{request.url.path}", settings.rate_limit_per_min)


class RequestLogMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        req_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())[:8]
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000.0
        metrics.inc("requests_total")
        metrics.observe_request(elapsed_ms)
        response.headers["X-Request-ID"] = req_id
        logger.info(
            json.dumps(
                {
                    "req_id": req_id,
                    "method": request.method,
                    "path": request.url.path,
                    "status": response.status_code,
                    "ms": round(elapsed_ms, 2),
                }
            )
        )
        return response
