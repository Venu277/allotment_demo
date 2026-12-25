import asyncio
from datetime import datetime, timezone
import json
import logging
import time
from typing import Any

from fastapi import WebSocket

from app.config import get_settings
from app.schemas.contracts import EventEnvelope

logger = logging.getLogger(__name__)

CHANNEL_MAP = {
    "order.created": "events.orders",
    "ticket.created": "events.tickets",
    "ticket.status_changed": "events.tickets",
    "ticket.ready": "events.tickets",
    "load.updated": "events.kitchen",
    "overload.alert": "events.alerts",
    "floor.updated": "events.floor",
    "table.merged": "events.floor",
    "table.split": "events.floor",
    "party.seated": "events.floor",
    "eta.updated": "events.eta",
    "waiter.called": "events.alerts",
    "review.low_rating": "events.alerts",
    "sim.completed": "events.sim",
}


class EventHub:
    """Unified WebSocket fan-out + optional Redis Pub/Sub / KV backend."""

    def __init__(self) -> None:
        self.connections: dict[str, set[WebSocket]] = {}
        self.redis = None
        self.pubsub = None
        self._listener_task: asyncio.Task | None = None
        self._locks: dict[str, float] = {}
        self._kv: dict[str, tuple[Any, float]] = {}
        self.mode: str = "memory"

    async def start(self) -> None:
        settings = get_settings()
        if not settings.redis_url:
            self.mode = "memory"
            return
        try:
            import redis.asyncio as aioredis

            client = aioredis.from_url(settings.redis_url, decode_responses=True)
            await client.ping()
            self.redis = client
            self.pubsub = client.pubsub()
            await self.pubsub.subscribe(*set(CHANNEL_MAP.values()))
            self._listener_task = asyncio.create_task(self._listen_redis())
            self.mode = "redis"
            logger.info("Connected to Redis event bus")
        except Exception as exc:
            logger.warning("Redis unavailable (%s); falling back to in-memory event bus", exc)
            self.redis = None
            self.pubsub = None
            self.mode = "memory"

    async def stop(self) -> None:
        if self._listener_task:
            self._listener_task.cancel()
            try:
                await self._listener_task
            except asyncio.CancelledError:
                pass
            self._listener_task = None
        if self.pubsub:
            try:
                await self.pubsub.close()
            except Exception:
                pass
            self.pubsub = None
        if self.redis:
            try:
                await self.redis.close()
            except Exception:
                pass
            self.redis = None

    async def _listen_redis(self) -> None:
        """Listens to Redis Pub/Sub channels with exponential-backoff reconnect."""
        channels = tuple(set(CHANNEL_MAP.values()))
        backoff = 1.0
        max_backoff = 30.0

        while True:
            try:
                if self.redis is None:
                    await asyncio.sleep(backoff)
                    backoff = min(max_backoff, backoff * 2)
                    continue
                if self.pubsub is None:
                    self.pubsub = self.redis.pubsub()
                    await self.pubsub.subscribe(*channels)

                async for message in self.pubsub.listen():
                    backoff = 1.0
                    if message.get("type") != "message":
                        continue
                    try:
                        envelope = json.loads(message["data"])
                        await self._fanout(envelope)
                    except Exception as exc:
                        logger.warning("Failed to dispatch Redis event: %s", exc)

                logger.warning("Redis Pub/Sub stream ended; reconnecting in %.1fs", backoff)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning("Redis Pub/Sub listener error (%s); reconnecting in %.1fs", exc, backoff)
                if self.pubsub is not None:
                    try:
                        await self.pubsub.close()
                    except Exception:
                        pass
                    self.pubsub = None

            await asyncio.sleep(backoff)
            backoff = min(max_backoff, backoff * 2)

    async def connect(self, role: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.connections.setdefault(role, set()).add(websocket)

    def disconnect(self, role: str, websocket: WebSocket) -> None:
        bucket = self.connections.get(role)
        if bucket:
            bucket.discard(websocket)
            if not bucket:
                self.connections.pop(role, None)

    def _target_roles(self, event_name: str, payload: dict[str, Any]) -> set[str]:
        targets = {"owner", "host"}
        if event_name in {"order.created", "ticket.created", "ticket.status_changed", "ticket.ready", "load.updated"}:
            targets.add("kds")
        if event_name in {"ticket.ready", "eta.updated", "party.seated", "ticket.status_changed"}:
            party_id = payload.get("party_id")
            if party_id:
                targets.add(f"guest:{party_id}")
        return targets

    async def _fanout(self, envelope: dict[str, Any]) -> None:
        event_name = envelope.get("event", "")
        payload = envelope.get("payload", {})
        targets = self._target_roles(event_name, payload)
        dead: list[tuple[str, WebSocket]] = []

        for role, sockets in list(self.connections.items()):
            if role not in targets:
                continue
            for ws in list(sockets):
                try:
                    await ws.send_json(envelope)
                except Exception:
                    dead.append((role, ws))

        for role, ws in dead:
            self.disconnect(role, ws)

    def build_envelope(self, event_name: str, payload: dict[str, Any], venue_id: str | None = None) -> dict[str, Any]:
        settings = get_settings()
        return EventEnvelope(
            event=event_name,
            ts=datetime.now(timezone.utc).isoformat(),
            venue_id=venue_id or settings.venue_code,
            payload=payload,
        ).model_dump()

    async def publish(self, event_name: str, payload: dict[str, Any], venue_id: str | None = None) -> dict[str, Any]:
        envelope = self.build_envelope(event_name, payload, venue_id)
        if self.redis is not None and self.mode == "redis":
            channel = CHANNEL_MAP.get(event_name, "events.alerts")
            await self.redis.publish(channel, json.dumps(envelope))
        else:
            await self._fanout(envelope)
        return envelope

    async def set_kv(self, key: str, value: dict[str, Any], ttl_sec: int = 60) -> None:
        if self.redis is not None and self.mode == "redis":
            await self.redis.set(key, json.dumps(value), ex=ttl_sec)
        else:
            self._kv[key] = (value, time.monotonic() + ttl_sec)

    async def get_kv(self, key: str) -> dict[str, Any] | None:
        if self.redis is not None and self.mode == "redis":
            raw = await self.redis.get(key)
            return json.loads(raw) if raw else None
        entry = self._kv.get(key)
        if not entry:
            return None
        val, expires_at = entry
        if time.monotonic() > expires_at:
            self._kv.pop(key, None)
            return None
        return val

    async def pop_kv(self, key: str) -> dict[str, Any] | None:
        """Atomically reads and deletes a key (single-use tickets / nonces)."""
        if self.redis is not None and self.mode == "redis":
            raw = await self.redis.execute_command("GETDEL", key)
            return json.loads(raw) if raw else None
        entry = self._kv.pop(key, None)
        if not entry:
            return None
        val, expires_at = entry
        if time.monotonic() > expires_at:
            return None
        return val

    async def flush_namespace(self, venue_code: str) -> None:
        """Clears cached KV and locks for a venue namespace in both memory and Redis."""
        exact_patterns = (
            f"kitchen:load:{venue_code}",
            f"*{venue_code}*",
            "eta:party:*",
            "idem:order:*",
            "lock:table:*",
            "lock:worker:*",
            "rl:*",
        )
        # Clear matching in-memory entries (and exact venue keys).
        for k in list(self._kv.keys()):
            if venue_code in k or k.startswith(("kitchen:load:", "eta:party:", "idem:order:")):
                self._kv.pop(k, None)
        for k in list(self._locks.keys()):
            if venue_code in k or k.startswith(("lock:table:", "lock:worker:")):
                self._locks.pop(k, None)

        if self.redis is not None and self.mode == "redis":
            for pattern in exact_patterns:
                try:
                    keys = [key async for key in self.redis.scan_iter(match=pattern)]
                    if keys:
                        await self.redis.delete(*keys)
                except Exception as exc:
                    logger.warning("Failed to flush Redis pattern %s: %s", pattern, exc)

    async def acquire_lock(self, key: str, ttl_sec: int = 10) -> bool:
        if self.redis is not None and self.mode == "redis":
            return bool(await self.redis.set(key, "1", nx=True, ex=ttl_sec))
        now = time.monotonic()
        expires_at = self._locks.get(key, 0.0)
        if expires_at > now:
            return False
        self._locks[key] = now + ttl_sec
        return True

    async def release_lock(self, key: str) -> None:
        if self.redis is not None and self.mode == "redis":
            await self.redis.delete(key)
        else:
            self._locks.pop(key, None)

    async def acquire_table_lock(self, table_id: str, ttl_sec: int = 10) -> bool:
        return await self.acquire_lock(f"lock:table:{table_id}", ttl_sec=ttl_sec)

    async def release_table_lock(self, table_id: str) -> None:
        await self.release_lock(f"lock:table:{table_id}")


hub = EventHub()
