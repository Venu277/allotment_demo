from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.venue import _get_venue
from app.database import get_db
from app.models import Order, Station, Ticket
from app.schemas.contracts import CreateOrderIn, UpdateTicketStatusIn
from app.services.order_svc import create_order, update_ticket_status

router = APIRouter(tags=["orders"])


@router.post("/orders", status_code=201)
async def post_order(data: CreateOrderIn, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await create_order(db, venue.id, venue.code, data)


@router.get("/tickets")
def list_tickets(status: str | None = Query(default=None), db: Session = Depends(get_db)):
    venue = _get_venue(db)
    stmt = (
        select(Ticket, Station.name, Order.table_code, Order.party_id)
        .join(Station, Ticket.station_id == Station.id)
        .join(Order, Ticket.order_id == Order.id)
        .where(Order.venue_id == venue.id)
        .order_by(Ticket.created_at)
    )
    if status:
        stmt = stmt.where(Ticket.status == status.upper())
    rows = db.execute(stmt).all()
    return [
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
        for tk, st_name, t_code, p_id in rows
    ]


@router.patch("/tickets/{ticket_id}/status")
async def patch_ticket_status(ticket_id: str, data: UpdateTicketStatusIn, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await update_ticket_status(db, venue.id, venue.code, ticket_id, data.status)
