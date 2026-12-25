"""Background automation: auto CP-SAT re-planner & reservation grace-timer expiry worker."""

import asyncio
from datetime import datetime, timezone
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.models import Assignment, EventLog, Party, Table, Venue
from app.services.seating_svc import replan_waiting_parties
from app.ws.hub import hub

logger = logging.getLogger(__name__)


class AutomationState:
    def __init__(self) -> None:
        settings = get_settings()
        self.auto_replan_enabled: bool = settings.auto_replan_enabled
        self.auto_replan_interval_sec: int = settings.auto_replan_interval_sec
        self.grace_sweep_interval_sec: int = settings.grace_sweep_interval_sec
        self.last_replan_at: str | None = None
        self.last_replan_assigned: int = 0
        self.last_sweep_at: str | None = None
        self.last_sweep_expired: int = 0
        self._tasks: list[asyncio.Task] = []

    def status(self) -> dict:
        return {
            "auto_replan_enabled": self.auto_replan_enabled,
            "auto_replan_interval_sec": self.auto_replan_interval_sec,
            "grace_sweep_interval_sec": self.grace_sweep_interval_sec,
            "last_replan_at": self.last_replan_at,
            "last_replan_assigned": self.last_replan_assigned,
            "last_sweep_at": self.last_sweep_at,
            "last_sweep_expired": self.last_sweep_expired,
        }


automation = AutomationState()


async def sweep_expired_reservations(db: Session, venue_id: str, venue_code: str) -> dict:
    """Marks overdue reservations as NO_SHOW, releases any held tables, and emits events."""
    now = datetime.now(timezone.utc)
    candidates = list(
        db.scalars(
            select(Party).where(
                Party.venue_id == venue_id,
                Party.is_reservation.is_(True),
                Party.status.in_(["WAITING", "ASSIGNED"]),
                Party.grace_expires_at.is_not(None),
            )
        )
    )
    expired_parties: list[dict] = []
    released_tables: list[str] = []

    for party in candidates:
        grace = party.grace_expires_at
        if grace is None:
            continue
        if grace.tzinfo is None:
            grace = grace.replace(tzinfo=timezone.utc)
        if grace > now:
            continue

        party.status = "NO_SHOW"
        active_assignments = list(
            db.scalars(select(Assignment).where(Assignment.party_id == party.id, Assignment.active.is_(True)))
        )
        for a in active_assignments:
            a.active = False
            tb = db.get(Table, a.table_id)
            if tb:
                tb.status = "FREE"
                tb.merge_group_id = None
                released_tables.append(tb.code)

        ev = {
            "party_id": party.id,
            "party_name": party.name,
            "noshow_score": party.noshow_score,
            "released_table_codes": released_tables,
            "simulated": True,
        }
        db.add(EventLog(venue_id=venue_code, event_type="noshow.risk", payload=ev))
        expired_parties.append(ev)

    if expired_parties:
        from app.observability import metrics
        metrics.inc("reservations_expired", len(expired_parties))
        db.commit()
        for ev in expired_parties:
            await hub.publish("noshow.risk", ev, venue_code)
        if released_tables:
            await hub.publish("floor.updated", {"action": "noshow_released", "table_codes": released_tables}, venue_code)

    automation.last_sweep_at = now.isoformat()
    automation.last_sweep_expired = len(expired_parties)
    return {"expired_count": len(expired_parties), "expired": expired_parties, "released_tables": released_tables}


async def _replan_loop() -> None:
    settings = get_settings()
    while True:
        await asyncio.sleep(max(5, automation.auto_replan_interval_sec))
        if not automation.auto_replan_enabled:
            continue
        ttl = max(10, automation.auto_replan_interval_sec - 2)
        if not await hub.acquire_lock("lock:worker:replan", ttl_sec=ttl):
            continue
        db = SessionLocal()
        try:
            venue = db.scalar(select(Venue).where(Venue.code == settings.venue_code))
            if venue:
                res = await replan_waiting_parties(db, venue.id, venue.code)
                automation.last_replan_at = datetime.now(timezone.utc).isoformat()
                automation.last_replan_assigned = len(res.get("assigned", []))
        except Exception as exc:
            logger.warning("Auto CP-SAT replan error: %s", exc)
        finally:
            db.close()
            await hub.release_lock("lock:worker:replan")


async def _grace_sweep_loop() -> None:
    settings = get_settings()
    while True:
        await asyncio.sleep(max(5, automation.grace_sweep_interval_sec))
        ttl = max(10, automation.grace_sweep_interval_sec - 2)
        if not await hub.acquire_lock("lock:worker:grace", ttl_sec=ttl):
            continue
        db = SessionLocal()
        try:
            venue = db.scalar(select(Venue).where(Venue.code == settings.venue_code))
            if venue:
                await sweep_expired_reservations(db, venue.id, venue.code)
        except Exception as exc:
            logger.warning("Reservation grace sweep error: %s", exc)
        finally:
            db.close()
            await hub.release_lock("lock:worker:grace")


def start_workers() -> None:
    settings = get_settings()
    if not settings.enable_background_workers:
        return
    if not automation._tasks:
        automation._tasks = [
            asyncio.create_task(_replan_loop()),
            asyncio.create_task(_grace_sweep_loop()),
        ]


async def stop_workers() -> None:
    for task in automation._tasks:
        task.cancel()
    for task in automation._tasks:
        try:
            await task
        except asyncio.CancelledError:
            pass
    automation._tasks.clear()
