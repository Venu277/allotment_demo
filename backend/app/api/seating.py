from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.venue import _get_venue
from app.database import get_db
from app.models import Party
from app.schemas.contracts import AutoReplanIn, CreatePartyIn, SeatPartyIn
from app.security import require_role
from app.services.automation import automation, sweep_expired_reservations
from app.services.guest_svc import delete_party_data
from app.services.seating_svc import create_party, mark_table_clean, release_table, replan_waiting_parties, seat_party

router = APIRouter(tags=["seating"])


@router.get("/parties", dependencies=[Depends(require_role("host", "owner", "admin"))])
def list_parties(db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return [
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


@router.post("/parties", status_code=201)
async def post_party(data: CreatePartyIn, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    p = await create_party(db, venue.id, venue.code, data)
    return {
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


@router.delete("/parties/{party_id}/data")
def remove_party_data(party_id: str, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return delete_party_data(db, venue.id, party_id)


@router.post("/parties/{party_id}/seat", dependencies=[Depends(require_role("host", "owner", "admin"))])
async def post_seat_party(party_id: str, data: SeatPartyIn = SeatPartyIn(), db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await seat_party(db, venue.id, venue.code, party_id, strategy=data.strategy)


@router.post("/tables/{table_id}/release", dependencies=[Depends(require_role("host", "owner", "admin"))])
async def post_release_table(
    table_id: str,
    require_cleaning: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    venue = _get_venue(db)
    return await release_table(db, venue.code, table_id, require_cleaning=require_cleaning, venue_id=venue.id)


@router.post("/tables/{table_id}/mark-clean", dependencies=[Depends(require_role("host", "owner", "admin"))])
async def post_mark_clean(table_id: str, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await mark_table_clean(db, venue.code, table_id, venue_id=venue.id)


@router.post("/optimize/replan", dependencies=[Depends(require_role("host", "owner", "admin"))])
async def post_replan(db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await replan_waiting_parties(db, venue.id, venue.code)


@router.get("/optimize/auto", dependencies=[Depends(require_role("host", "owner", "admin"))])
def get_auto_replan_status():
    return automation.status()


@router.post("/optimize/auto", dependencies=[Depends(require_role("host", "owner", "admin"))])
def set_auto_replan(data: AutoReplanIn):
    automation.auto_replan_enabled = data.enabled
    automation.auto_replan_interval_sec = data.interval_sec
    return automation.status()


@router.post("/reservations/sweep", dependencies=[Depends(require_role("host", "owner", "admin"))])
async def post_sweep_reservations(db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await sweep_expired_reservations(db, venue.id, venue.code)
