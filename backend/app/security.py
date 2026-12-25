"""Security middlewares, API-key RBAC, WebSocket validation, and input sanitization."""

from collections.abc import Callable
import hmac
import json
import re
import secrets
from typing import Any

from fastapi import Header, HTTPException, WebSocket
from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import get_settings

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f]")
_DOC_PATHS = frozenset({"/docs", "/redoc", "/openapi.json"})
_STAFF_ROLES = frozenset({"host", "kds", "owner"})


def sanitize_text(val: str) -> str:
    """Strips ASCII control characters (\\x00-\\x1f, \\x7f) to prevent log injection."""
    if not val:
        return val
    return _CONTROL_CHARS_RE.sub("", val).strip()


def get_client_ip(request: Request) -> str:
    """Returns client IP, honoring X-Forwarded-For only when trust_proxy_headers=True."""
    settings = get_settings()
    if settings.trust_proxy_headers:
        xff = request.headers.get("X-Forwarded-For") or request.headers.get("x-forwarded-for")
        if xff:
            first_hop = xff.split(",")[0].strip()
            if first_hop:
                return first_hop
    return request.client.host if request.client else "unknown"


def _role_key_map() -> dict[str, str]:
    settings = get_settings()
    return {
        "host": settings.host_api_key,
        "kds": settings.kds_api_key,
        "owner": settings.owner_api_key,
        "admin": settings.admin_api_key,
    }


def _match_roles(token: str) -> set[str]:
    if not token:
        return set()
    matched: set[str] = set()
    for role_name, configured_key in _role_key_map().items():
        if configured_key and hmac.compare_digest(token, configured_key):
            matched.add(role_name)
    return matched


def require_role(*allowed_roles: str) -> Callable[..., Any]:
    """FastAPI dependency enforcing X-API-Key RBAC when auth_enabled=True."""
    allowed = frozenset(allowed_roles)

    def _dependency(x_api_key: str | None = Header(default=None, alias="X-API-Key")) -> str:
        settings = get_settings()
        if not settings.auth_enabled:
            return "anonymous"
        if not x_api_key:
            raise HTTPException(status_code=401, detail="Missing API key")
        matched = _match_roles(x_api_key)
        if not matched:
            raise HTTPException(status_code=401, detail="Invalid API key")
        if allowed and not (matched & allowed):
            raise HTTPException(status_code=403, detail="Insufficient role permissions")
        return next(iter(matched & allowed)) if allowed else next(iter(matched))

    return _dependency


def _is_valid_ws_role(role: str) -> bool:
    if role in _STAFF_ROLES:
        return True
    if role.startswith("guest:"):
        party_id = role[6:]
        return bool(party_id.strip()) and len(party_id) <= 128 and ":" not in party_id and not _CONTROL_CHARS_RE.search(party_id)
    return False


async def issue_ws_ticket(role: str, x_api_key: str | None) -> dict[str, Any]:
    """Issues a short-lived, single-use WebSocket ticket so raw API keys never appear in WS URLs/logs."""
    from app.ws.hub import hub

    settings = get_settings()
    if not _is_valid_ws_role(role):
        raise HTTPException(status_code=400, detail="Invalid WebSocket role")

    if settings.auth_enabled and role in _STAFF_ROLES:
        if not x_api_key:
            raise HTTPException(status_code=401, detail="Missing API key")
        matched = _match_roles(x_api_key)
        if not matched:
            raise HTTPException(status_code=401, detail="Invalid API key")
        permitted = {role, "owner", "admin"} if role != "owner" else {"owner", "admin"}
        if not (matched & permitted):
            raise HTTPException(status_code=403, detail="Insufficient role permissions for WebSocket channel")

    ticket = secrets.token_urlsafe(24)
    await hub.set_kv(f"ws:ticket:{ticket}", {"role": role}, ttl_sec=30)
    return {"ticket": ticket, "role": role, "expires_in_sec": 30}


async def validate_ws_connection(websocket: WebSocket, role: str) -> bool:
    """Validates WebSocket role allow-list, connection cap, Origin (prod), and single-use ticket (auth)."""
    from app.ws.hub import hub

    settings = get_settings()

    if not _is_valid_ws_role(role):
        await websocket.close(code=1008, reason="Invalid WebSocket channel")
        return False

    current_connections = sum(len(s) for s in hub.connections.values())
    if current_connections >= settings.max_ws_connections:
        await websocket.close(code=1013, reason="Server WebSocket capacity reached")
        return False

    if settings.app_env == "production":
        origin = websocket.headers.get("origin")
        if origin is not None and origin not in settings.cors_origin_list:
            await websocket.close(code=1008, reason="Origin not allowed")
            return False

    if settings.auth_enabled and role in _STAFF_ROLES:
        # Reject raw API keys in URL query strings; require single-use short-lived ?ticket=
        ticket = websocket.query_params.get("ticket", "")
        if not ticket:
            await websocket.close(code=1008, reason="Missing single-use WebSocket ticket")
            return False
        record = await hub.pop_kv(f"ws:ticket:{ticket}")
        if not record or record.get("role") != role:
            await websocket.close(code=1008, reason="Invalid or expired WebSocket ticket")
            return False

    return True


class SecurityHeadersMiddleware:
    """Pure ASGI middleware adding hardened HTTP security headers to all HTTP responses."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        settings = get_settings()

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                raw_headers = list(message.get("headers", []))
                existing = {k.lower() for k, _ in raw_headers}

                def _add(name: str, value: str) -> None:
                    if name.lower().encode("latin-1") not in existing:
                        raw_headers.append((name.encode("latin-1"), value.encode("latin-1")))

                _add("X-Content-Type-Options", "nosniff")
                _add("X-Frame-Options", "DENY")
                _add("Referrer-Policy", "strict-origin-when-cross-origin")
                _add("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
                if settings.app_env == "production":
                    _add("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
                if path not in _DOC_PATHS:
                    _add("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")

                message = {**message, "headers": raw_headers}
            await send(message)

        await self.app(scope, receive, send_with_headers)


class _BodyTooLargeError(Exception):
    pass


class BodySizeLimitMiddleware:
    """Pure ASGI middleware rejecting HTTP request bodies exceeding max_bytes with 413."""

    def __init__(self, app: ASGIApp, max_bytes: int | None = None) -> None:
        self.app = app
        self.max_bytes = max_bytes

    def _limit(self) -> int:
        if self.max_bytes is not None:
            return self.max_bytes
        return get_settings().max_request_bytes

    async def _send_413(self, send: Send) -> None:
        body = json.dumps({"detail": "Payload Too Large"}).encode("utf-8")
        await send(
            {
                "type": "http.response.start",
                "status": 413,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(body)).encode("latin-1")),
                ],
            }
        )
        await send({"type": "http.response.body", "body": body})

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        limit = self._limit()
        headers = {k.lower(): v for k, v in scope.get("headers", [])}
        content_length = headers.get(b"content-length")
        if content_length is not None:
            try:
                if int(content_length.decode("latin-1")) > limit:
                    await self._send_413(send)
                    return
            except ValueError:
                pass

        received_bytes = 0
        response_started = False

        async def limited_receive() -> Message:
            nonlocal received_bytes
            message = await receive()
            if message["type"] == "http.request":
                chunk = message.get("body", b"")
                received_bytes += len(chunk)
                if received_bytes > limit:
                    raise _BodyTooLargeError()
            return message

        async def tracking_send(message: Message) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, limited_receive, tracking_send)
        except _BodyTooLargeError:
            if not response_started:
                await self._send_413(send)
