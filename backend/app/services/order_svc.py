from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.engines.eta import compute_eta_range
from app.engines.load_scorer import compute_kitchen_load
from app.models import EventLog, MenuItem, Order, OrderItem, Party, Station, Ticket
from app.observability import metrics
from app.schemas.contracts import CreateOrderIn
from app.ws.hub import hub


def compute_observed_prep_sec(db: Session) -> dict[str, float]:
    """Computes average observed prep durations (cooking_at -> ready_at) per station."""
    rows = db.execute(
        select(Ticket.station_id, Ticket.cooking_at, Ticket.ready_at).where(
            Ticket.cooking_at.is_not(None),
            Ticket.ready_at.is_not(None),
        )
    ).all()
    buckets: dict[str, list[float]] = {}
    for station_id, c_at, r_at in rows:
        if c_at is None or r_at is None:
            continue
        delta = (r_at - c_at).total_seconds()
        if 10.0 <= delta <= 3600.0:
            buckets.setdefault(station_id, []).append(delta)
    return {sid: sum(vals) / len(vals) for sid, vals in buckets.items() if len(vals) >= 3}


def _log_event(db: Session, venue_code: str, event_type: str, payload: dict) -> None:
    db.add(EventLog(venue_id=venue_code, event_type=event_type, payload=payload))


async def _publish_load_and_eta(db: Session, venue_id: str, venue_code: str, party_id: str | None = None) -> dict:
    settings = get_settings()
    load = compute_kitchen_load(db, venue_id)
    observed = compute_observed_prep_sec(db)
    load_dict = load.model_dump()
    await hub.set_kv(f"kitchen:load:{venue_code}", load_dict, ttl_sec=120)
    await hub.publish("load.updated", load_dict, venue_code)

    if load.overall_score >= settings.overload_threshold:
        alert_payload = {
            "score": load.overall_score,
            "bottleneck_station": load.bottleneck_station,
            "message": f"Kitchen load at {load.overall_score}% (bottleneck: {load.bottleneck_station or 'unknown'})",
        }
        _log_event(db, venue_code, "overload.alert", alert_payload)
        db.commit()
        await hub.publish("overload.alert", alert_payload, venue_code)

    # Update ETA for waiting/seated parties.
    waiting = list(db.scalars(select(Party).where(Party.venue_id == venue_id, Party.status == "WAITING").order_by(Party.arrival_at)))
    for idx, p in enumerate(waiting):
        eta_min, eta_max = compute_eta_range(load, party_size=p.size, queue_position=idx, seated=False, observed_prep_sec=observed)
        p.eta_min = eta_min
        p.eta_max = eta_max
        await hub.set_kv(f"eta:party:{p.id}", {"eta_min": eta_min, "eta_max": eta_max}, ttl_sec=120)
        await hub.publish("eta.updated", {"party_id": p.id, "eta_min": eta_min, "eta_max": eta_max, "load_score": load.overall_score}, venue_code)

    if party_id:
        party = db.get(Party, party_id)
        if party and party.status != "WAITING":
            eta_min, eta_max = compute_eta_range(load, party_size=party.size, seated=True, observed_prep_sec=observed)
            party.eta_min = eta_min
            party.eta_max = eta_max
            await hub.set_kv(f"eta:party:{party.id}", {"eta_min": eta_min, "eta_max": eta_max}, ttl_sec=120)
            await hub.publish("eta.updated", {"party_id": party.id, "eta_min": eta_min, "eta_max": eta_max, "load_score": load.overall_score}, venue_code)

    db.commit()
    return load_dict


async def create_order(db: Session, venue_id: str, venue_code: str, data: CreateOrderIn) -> dict:
    item_ids = [i.menu_item_id for i in data.items]
    menu_rows = list(db.scalars(select(MenuItem).where(MenuItem.id.in_(item_ids))))
    menu_map = {m.id: m for m in menu_rows}
    if len(menu_map) != len(set(item_ids)):
        raise HTTPException(status_code=404, detail="One or more menu items not found")

    if data.party_id:
        party = db.get(Party, data.party_id)
        if party is None or party.venue_id != venue_id:
            raise HTTPException(status_code=404, detail="Party not found")

    station_check_ids = list({m.station_id for m in menu_map.values()})
    valid_stations = set(
        db.scalars(select(Station.id).where(Station.id.in_(station_check_ids), Station.venue_id == venue_id))
    )
    if len(valid_stations) != len(station_check_ids):
        raise HTTPException(status_code=404, detail="One or more menu items not found")

    total = 0
    by_station: dict[str, list[tuple[MenuItem, int]]] = {}
    order = Order(venue_id=venue_id, party_id=data.party_id, table_code=data.table_code, total_inr=0, status="OPEN")
    db.add(order)
    db.flush()

    for line in data.items:
        m = menu_map[line.menu_item_id]
        total += m.price_inr * line.quantity
        db.add(OrderItem(order_id=order.id, menu_item_id=m.id, quantity=line.quantity, unit_price_inr=m.price_inr))
        by_station.setdefault(m.station_id, []).append((m, line.quantity))

    order.total_inr = total

    station_rows = list(db.scalars(select(Station).where(Station.id.in_(list(by_station.keys())))))
    station_names = {s.id: s.name for s in station_rows}

    created_tickets: list[dict] = []
    for station_id, pairs in by_station.items():
        summary = ", ".join(f"{qty}x {m.name}" for m, qty in pairs)
        item_count = sum(qty for _m, qty in pairs)
        ticket = Ticket(order_id=order.id, station_id=station_id, summary=summary, item_count=item_count, status="NEW")
        db.add(ticket)
        db.flush()
        t_payload = {
            "id": ticket.id,
            "order_id": order.id,
            "party_id": order.party_id,
            "station_id": station_id,
            "station_name": station_names.get(station_id, ""),
            "table_code": order.table_code,
            "summary": summary,
            "item_count": item_count,
            "status": ticket.status,
        }
        created_tickets.append(t_payload)
        _log_event(db, venue_code, "ticket.created", t_payload)

    _log_event(db, venue_code, "order.created", {"order_id": order.id, "total_inr": total, "ticket_count": len(created_tickets)})
    db.commit()
    metrics.inc("orders_created")

    await hub.publish("order.created", {"order_id": order.id, "party_id": order.party_id, "table_code": order.table_code, "total_inr": total}, venue_code)
    for t_payload in created_tickets:
        await hub.publish("ticket.created", t_payload, venue_code)

    load_dict = await _publish_load_and_eta(db, venue_id, venue_code, party_id=order.party_id)
    party = db.get(Party, order.party_id) if order.party_id else None

    return {
        "order_id": order.id,
        "total_inr": total,
        "tickets": created_tickets,
        "kitchen_load": load_dict,
        "eta_min": party.eta_min if party else None,
        "eta_max": party.eta_max if party else None,
    }


VALID_TRANSITIONS = {
    "NEW": {"COOKING", "CANCELLED"},
    "COOKING": {"READY", "CANCELLED"},
    "READY": {"SERVED"},
    "SERVED": set(),
    "CANCELLED": set(),
}


async def update_ticket_status(db: Session, venue_id: str, venue_code: str, ticket_id: str, new_status: str) -> dict:
    ticket = db.get(Ticket, ticket_id)
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    order = db.get(Order, ticket.order_id)
    if not order or order.venue_id != venue_id:
        raise HTTPException(status_code=404, detail="Ticket not found")

    if new_status != ticket.status and new_status not in VALID_TRANSITIONS.get(ticket.status, set()):
        raise HTTPException(
            status_code=409,
            detail=f"Invalid ticket transition: {ticket.status} -> {new_status}",
        )

    now = datetime.now(timezone.utc)
    ticket.status = new_status
    if new_status == "COOKING":
        ticket.cooking_at = now
    elif new_status == "READY":
        ticket.ready_at = now
    elif new_status == "SERVED":
        ticket.served_at = now

    station = db.get(Station, ticket.station_id)
    payload = {
        "id": ticket.id,
        "order_id": ticket.order_id,
        "party_id": order.party_id if order else None,
        "station_id": ticket.station_id,
        "station_name": station.name if station else "",
        "table_code": order.table_code if order else None,
        "summary": ticket.summary,
        "status": ticket.status,
    }
    _log_event(db, venue_code, "ticket.status_changed", payload)
    db.commit()
    metrics.inc("tickets_transitioned")

    await hub.publish("ticket.status_changed", payload, venue_code)
    if new_status == "READY":
        await hub.publish("ticket.ready", payload, venue_code)

    load_dict = await _publish_load_and_eta(db, venue_id, venue_code, party_id=order.party_id if order else None)
    return {"ticket": payload, "kitchen_load": load_dict}
