from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.engines.load_scorer import compute_kitchen_load
from app.models import EventLog, MenuItem, Order, Party, Station, Table, Ticket, Venue, Zone
from app.observability import enforce_rate_limit, metrics
from app.schemas.contracts import AnalyticsEventIn
from app.security import require_role
from app.ws.hub import hub

router = APIRouter(tags=["venue"])


def _get_venue(db: Session) -> Venue:
    settings = get_settings()
    venue = db.scalar(select(Venue).where(Venue.code == settings.venue_code))
    if not venue:
        raise HTTPException(status_code=404, detail="Venue not seeded")
    return venue


@router.get("/health")
def health():
    settings = get_settings()
    db_type = "postgres" if "postgres" in settings.normalized_database_url else "sqlite"
    return {
        "status": "ok",
        "db": db_type,
        "bus": hub.mode,
        "venue_code": settings.venue_code,
    }


@router.get("/readyz")
async def readyz(db: Session = Depends(get_db)):
    db_ok = True
    bus_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    if hub.mode == "redis" and hub.redis is not None:
        try:
            await hub.redis.ping()
        except Exception:
            bus_ok = False

    if db_ok and bus_ok:
        return {"status": "ready", "db": "ok", "bus": hub.mode}

    return JSONResponse(
        status_code=503,
        content={
            "status": "unhealthy",
            "db": "ok" if db_ok else "error",
            "bus": hub.mode if bus_ok else "error",
        },
    )


@router.get("/metrics", dependencies=[Depends(require_role("owner", "admin"))])
def get_metrics():
    ws_count = sum(len(s) for s in hub.connections.values())
    return metrics.snapshot(ws_clients=ws_count, bus_mode=hub.mode)


@router.post("/analytics/event", status_code=202, dependencies=[Depends(enforce_rate_limit)])
def post_analytics_event(data: AnalyticsEventIn):
    """Cookieless funnel counter increment (no PII stored, no cookies set)."""
    metrics.inc(f"funnel:{data.event}")
    return {"status": "recorded", "event": data.event}


@router.get("/menu")
def get_menu(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "public, max-age=30"
    venue = _get_venue(db)
    rows = db.execute(
        select(MenuItem, Station.name)
        .join(Station, MenuItem.station_id == Station.id)
        .where(Station.venue_id == venue.id, MenuItem.available.is_(True))
        .order_by(MenuItem.category, MenuItem.name)
    ).all()
    return [
        {
            "id": m.id,
            "name": m.name,
            "category": m.category,
            "price_inr": m.price_inr,
            "prep_sec": m.prep_sec,
            "station_id": m.station_id,
            "station_name": st_name,
        }
        for m, st_name in rows
    ]


@router.get("/venue/state")
def get_venue_state(db: Session = Depends(get_db)):
    settings = get_settings()
    venue = _get_venue(db)
    load = compute_kitchen_load(db, venue.id)

    table_rows = db.execute(
        select(Table, Zone.name)
        .join(Zone, Table.zone_id == Zone.id)
        .where(Zone.venue_id == venue.id)
        .order_by(Table.code)
    ).all()
    tables = [
        {
            "id": t.id,
            "zone_id": t.zone_id,
            "zone_name": z_name,
            "code": t.code,
            "seats": t.seats,
            "x": t.x,
            "y": t.y,
            "wheelchair_ok": t.wheelchair_ok,
            "is_quiet": t.is_quiet,
            "adjacent_group": t.adjacent_group,
            "status": t.status,
            "merge_group_id": t.merge_group_id,
        }
        for t, z_name in table_rows
    ]

    parties = [
        {
            "id": p.id,
            "name": p.name,
            "size": p.size,
            "needs_wheelchair": p.needs_wheelchair,
            "prefers_quiet": p.prefers_quiet,
            "is_reservation": p.is_reservation,
            "noshow_score": p.noshow_score,
            "noshow_simulated": True,
            "grace_expires_at": p.grace_expires_at,
            "status": p.status,
            "eta_min": p.eta_min,
            "eta_max": p.eta_max,
            "arrival_at": p.arrival_at,
        }
        for p in db.scalars(select(Party).where(Party.venue_id == venue.id).order_by(Party.arrival_at))
    ]

    ticket_rows = db.execute(
        select(Ticket, Station.name, Order.table_code, Order.party_id)
        .join(Station, Ticket.station_id == Station.id)
        .join(Order, Ticket.order_id == Order.id)
        .where(Order.venue_id == venue.id, Ticket.status.in_(["NEW", "COOKING", "READY"]))
        .order_by(Ticket.created_at)
    ).all()
    tickets = [
        {
            "id": tk.id,
            "order_id": tk.order_id,
            "party_id": p_id,
            "station_id": tk.station_id,
            "station_name": st_name,
            "table_code": t_code,
            "summary": tk.summary,
            "item_count": tk.item_count,
            "status": tk.status,
            "created_at": tk.created_at,
            "cooking_at": tk.cooking_at,
            "ready_at": tk.ready_at,
        }
        for tk, st_name, t_code, p_id in ticket_rows
    ]

    alerts = [
        {
            "id": e.id,
            "event_type": e.event_type,
            "payload": e.payload,
            "created_at": e.created_at,
        }
        for e in db.scalars(
            select(EventLog)
            .where(
                EventLog.venue_id == venue.code,
                EventLog.event_type.in_(["waiter.called", "review.low_rating", "overload.alert", "table.merged"]),
            )
            .order_by(EventLog.created_at.desc())
            .limit(20)
        )
    ]

    return {
        "venue": {
            "id": venue.id,
            "code": venue.code,
            "name": venue.name,
            "wifi_ssid": venue.wifi_ssid,
            "wifi_password": venue.wifi_password if settings.expose_wifi_password_public else None,
        },
        "kitchen_load": load.model_dump(),
        "tables": tables,
        "parties": parties,
        "tickets": tickets,
        "alerts": alerts,
    }
