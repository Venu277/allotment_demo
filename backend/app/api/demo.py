"""Demo convenience endpoints: one-click reset and dinner-rush traffic injection."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.venue import _get_venue
from app.config import get_settings
from app.database import get_db
from app.models import (
    Assignment,
    EventLog,
    Feedback,
    MenuItem,
    Order,
    OrderItem,
    Party,
    Reward,
    ServiceCall,
    Station,
    Table,
    TableMerge,
    Ticket,
    Venue,
    Zone,
)
from app.observability import rate_limiter
from app.schemas.contracts import CreateOrderIn, CreatePartyIn, OrderItemIn
from app.security import require_role
from app.seed import seed_demo_data
from app.services.order_svc import create_order
from app.services.seating_svc import create_party
from app.ws.hub import hub

router = APIRouter(prefix="/demo", tags=["demo"])


def _ensure_not_production() -> None:
    if get_settings().app_env == "production":
        raise HTTPException(status_code=403, detail="Demo endpoints are disabled in production")


@router.post("/reset", dependencies=[Depends(require_role("owner", "admin"))])
async def demo_reset(db: Session = Depends(get_db)):
    """Wipes all venue data and re-seeds the clean demo restaurant state."""
    _ensure_not_production()
    for model in (
        Reward,
        Feedback,
        ServiceCall,
        Ticket,
        OrderItem,
        Order,
        Assignment,
        TableMerge,
        Party,
        MenuItem,
        Station,
        Table,
        Zone,
        EventLog,
        Venue,
    ):
        db.execute(delete(model))
    db.commit()

    venue = seed_demo_data(db)
    await hub.flush_namespace(venue.code)
    rate_limiter.reset()

    await hub.publish("floor.updated", {"action": "reset"}, venue.code)
    await hub.publish("load.updated", {"overall_score": 0, "level": "LOW", "bottleneck_station": None, "stations": []}, venue.code)
    return {"status": "reset", "venue_code": venue.code}


@router.post("/seed-rush", dependencies=[Depends(require_role("owner", "admin"))])
async def demo_seed_rush(db: Session = Depends(get_db)):
    """Injects busy kitchen orders and 3 waiting parties for instant demo testing."""
    _ensure_not_production()
    venue = _get_venue(db)
    menu_rows = list(
        db.execute(
            select(MenuItem, Station.name)
            .join(Station, MenuItem.station_id == Station.id)
            .where(Station.venue_id == venue.id)
        ).all()
    )
    by_station: dict[str, list[MenuItem]] = {}
    for item, st_name in menu_rows:
        by_station.setdefault(st_name, []).append(item)

    grill = by_station.get("Grill", [])
    curry = by_station.get("Curry", [])
    fryer = by_station.get("Fryer", [])

    orders_created = []
    # 3 Grill + 2 Curry + 1 Fryer order pushes kitchen load sharply upward.
    order_specs = [
        ("T1", [(grill[0].id, 2), (curry[0].id, 1)]),
        ("T2", [(grill[1].id, 2), (fryer[0].id, 1)]),
        ("T3", [(grill[0].id, 1), (curry[1].id, 2)]),
        ("T4", [(curry[0].id, 2), (fryer[1].id, 1)]),
    ]
    for table_code, pairs in order_specs:
        res = await create_order(
            db,
            venue.id,
            venue.code,
            CreateOrderIn(
                table_code=table_code,
                items=[OrderItemIn(menu_item_id=mid, quantity=qty) for mid, qty in pairs],
            ),
        )
        orders_created.append(res["order_id"])

    party_specs = [
        CreatePartyIn(name="Rohan Family", size=4, needs_wheelchair=True),
        CreatePartyIn(name="Priya Group", size=4, prefers_quiet=True),
        CreatePartyIn(name="Kabir Reservation", size=2, is_reservation=True),
    ]
    parties_created = []
    for pdata in party_specs:
        p = await create_party(db, venue.id, venue.code, pdata)
        parties_created.append({"id": p.id, "name": p.name, "size": p.size, "noshow_score": p.noshow_score})

    return {
        "status": "rush_seeded",
        "orders_created": len(orders_created),
        "parties_created": parties_created,
    }
