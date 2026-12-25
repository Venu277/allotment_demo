from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.venue import _get_venue
from app.database import get_db
from app.schemas.contracts import FeedbackIn, RewardClaimIn, ServiceCallIn
from app.services.guest_svc import claim_reward, create_service_call, submit_feedback

router = APIRouter(tags=["guest"])


@router.post("/service-calls", status_code=201)
async def post_service_call(data: ServiceCallIn, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await create_service_call(db, venue.id, venue.code, data)


@router.post("/feedback", status_code=201)
async def post_feedback(data: FeedbackIn, db: Session = Depends(get_db)):
    venue = _get_venue(db)
    return await submit_feedback(db, venue.id, venue.code, data)


@router.post("/rewards/claim", status_code=201)
def post_reward_claim(data: RewardClaimIn, db: Session = Depends(get_db)):
    return claim_reward(db, data)
