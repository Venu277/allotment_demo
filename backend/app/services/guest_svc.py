from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import EventLog, Feedback, Party, Reward, ServiceCall
from app.schemas.contracts import FeedbackIn, RewardClaimIn, ServiceCallIn
from app.ws.hub import hub


async def create_service_call(db: Session, venue_id: str, venue_code: str, data: ServiceCallIn) -> dict:
    call = ServiceCall(
        venue_id=venue_id,
        party_id=data.party_id,
        table_code=data.table_code,
        reason=data.reason,
        resolved=False,
    )
    db.add(call)
    payload = {
        "party_id": data.party_id,
        "table_code": data.table_code,
        "reason": data.reason,
    }
    db.add(EventLog(venue_id=venue_code, event_type="waiter.called", payload=payload))
    db.commit()
    db.refresh(call)
    payload["id"] = call.id
    await hub.publish("waiter.called", payload, venue_code)
    return payload


def list_service_calls(db: Session, venue_id: str, resolved: bool | None = None) -> list[dict]:
    stmt = select(ServiceCall).where(ServiceCall.venue_id == venue_id).order_by(ServiceCall.created_at.desc())
    if resolved is not None:
        stmt = stmt.where(ServiceCall.resolved.is_(resolved))
    return [
        {
            "id": c.id,
            "party_id": c.party_id,
            "table_code": c.table_code,
            "reason": c.reason,
            "resolved": c.resolved,
            "created_at": c.created_at,
        }
        for c in db.scalars(stmt)
    ]


async def resolve_service_call(db: Session, venue_code: str, call_id: str) -> dict:
    call = db.get(ServiceCall, call_id)
    if not call:
        raise HTTPException(status_code=404, detail="Service call not found")
    call.resolved = True
    db.commit()
    payload = {"id": call.id, "table_code": call.table_code, "resolved": True}
    await hub.publish("waiter.resolved", payload, venue_code)
    return payload


async def submit_feedback(db: Session, venue_id: str, venue_code: str, data: FeedbackIn) -> dict:
    """Policy-compliant review routing: ALWAYS show Google review link to everyone.

    Additionally alerts managers when stars <= 3.
    """
    settings = get_settings()
    alert_manager = data.stars <= 3
    fb = Feedback(
        venue_id=venue_id,
        party_id=data.party_id,
        stars=data.stars,
        comment=data.comment,
        manager_alerted=alert_manager,
        google_link_shown=True,
    )
    db.add(fb)
    if alert_manager:
        db.add(
            EventLog(
                venue_id=venue_code,
                event_type="review.low_rating",
                payload={"stars": data.stars, "comment": data.comment, "party_id": data.party_id},
            )
        )
    db.commit()
    db.refresh(fb)

    if alert_manager:
        await hub.publish(
            "review.low_rating",
            {"feedback_id": fb.id, "stars": data.stars, "comment": data.comment, "party_id": data.party_id},
            venue_code,
        )

    return {
        "id": fb.id,
        "stars": fb.stars,
        "google_review_url": settings.google_review_url,
        "google_link_shown": True,
        "manager_alerted": alert_manager,
    }


def claim_reward(db: Session, data: RewardClaimIn) -> dict:
    settings = get_settings()
    party = db.get(Party, data.party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    already_awarded = int(
        db.scalar(select(func.coalesce(func.sum(Reward.points_awarded), 0)).where(Reward.party_id == data.party_id)) or 0
    )
    remaining = max(0, settings.max_reward_per_party - already_awarded)
    awarded = min(data.requested_points, remaining)
    capped = awarded < data.requested_points

    reward = Reward(
        party_id=data.party_id,
        game_name=data.game_name,
        points_awarded=awarded,
        capped=capped,
    )
    db.add(reward)
    db.commit()
    db.refresh(reward)

    return {
        "id": reward.id,
        "party_id": data.party_id,
        "points_awarded": awarded,
        "total_awarded_for_party": already_awarded + awarded,
        "max_reward_per_party": settings.max_reward_per_party,
        "capped": capped,
    }
