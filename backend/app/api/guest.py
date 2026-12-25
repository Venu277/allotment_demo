from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.venue import _get_venue
from app.database import get_db
from app.observability import enforce_rate_limit
from app.schemas.contracts import FeedbackIn, RewardClaimIn, ServiceCallIn
from app.security import require_role
from app.services.guest_svc import claim_reward, create_service_call, list_service_calls, resolve_service_call, submit_feedback

router = APIRouter(tags=["guest"])


@router.get("/service-calls", dependencies=[Depends(require_role("host", "owner", "admin"))])
def get_service_calls(resolved: bool | None = Query(default=None), db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return list_service_calls(db, venue.id, resolved=resolved)


@router.post("/service-calls", status_code=201, dependencies=[Depends(enforce_rate_limit)])
async def post_service_call(data: ServiceCallIn, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await create_service_call(db, venue.id, venue.code, data)


@router.patch("/service-calls/{call_id}/resolve", dependencies=[Depends(require_role("host", "owner", "admin"))])
async def patch_resolve_service_call(call_id: str, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await resolve_service_call(db, venue.code, call_id, venue_id=venue.id)


@router.post("/feedback", status_code=201)
async def post_feedback(data: FeedbackIn, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await submit_feedback(db, venue.id, venue.code, data)


@router.post("/rewards/claim", status_code=201)
def post_reward_claim(data: RewardClaimIn, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return claim_reward(db, data, venue_id=venue.id)
