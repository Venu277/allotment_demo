from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Station, Ticket
from app.schemas.contracts import KitchenLoadOut, StationLoadOut


def _level(score: int) -> str:
    if score < 35:
        return "LOW"
    if score < 65:
        return "MODERATE"
    if score < 80:
        return "HIGH"
    return "OVERLOAD"


def compute_kitchen_load(db: Session, venue_id: str) -> KitchenLoadOut:
    """Computes bottleneck-weighted kitchen load (0-100) from open (NEW/COOKING) tickets."""
    stations = list(db.scalars(select(Station).where(Station.venue_id == venue_id).order_by(Station.name)))
    if not stations:
        return KitchenLoadOut(overall_score=0, level="LOW", bottleneck_station=None, stations=[])

    counts_rows = db.execute(
        select(Ticket.station_id, func.count(Ticket.id))
        .where(Ticket.status.in_(["NEW", "COOKING"]))
        .group_by(Ticket.station_id)
    ).all()
    counts = {station_id: int(cnt) for station_id, cnt in counts_rows}

    station_outs: list[StationLoadOut] = []
    weighted_sum = 0.0
    weight_total = 0.0
    max_util = 0.0
    bottleneck: str | None = None

    for st in stations:
        open_cnt = counts.get(st.id, 0)
        cap = max(1, st.max_concurrent)
        util = min(1.5, open_cnt / cap)
        if util > max_util and open_cnt > 0:
            max_util = util
            bottleneck = st.name
        weighted_sum += util * st.weight
        weight_total += st.weight
        station_outs.append(
            StationLoadOut(
                station_id=st.id,
                station_name=st.name,
                open_tickets=open_cnt,
                max_concurrent=cap,
                utilization=round(util, 2),
                avg_prep_sec=st.avg_prep_sec,
            )
        )

    weighted_avg = (weighted_sum / weight_total) if weight_total > 0 else 0.0
    raw_score = (0.55 * max_util + 0.45 * weighted_avg) * 100.0
    score = max(0, min(100, round(raw_score)))

    return KitchenLoadOut(
        overall_score=score,
        level=_level(score),  # type: ignore[arg-type]
        bottleneck_station=bottleneck,
        stations=station_outs,
    )
