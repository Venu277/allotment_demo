from fastapi import APIRouter

from app.config import get_settings
from app.engines.noshow_ml import get_model_status
from app.observability import metrics
from app.schemas.contracts import RushSimIn
from app.sim.rush_sim import run_rush_comparison
from app.ws.hub import hub

router = APIRouter(tags=["simulation"])


@router.post("/sim/rush")
async def post_sim_rush(data: RushSimIn = RushSimIn()):
    result = run_rush_comparison(
        duration_minutes=data.duration_minutes,
        arrival_rate_per_hour=data.arrival_rate_per_hour,
        seed=data.seed,
        kitchen_overload_threshold=data.kitchen_overload_threshold,
        runs=data.runs,
    )
    metrics.inc("sim_runs")
    settings = get_settings()
    await hub.publish("sim.completed", {"delta": result["delta"], "simulated": True}, settings.venue_code)
    return result


@router.get("/ml/noshow/status")
def get_noshow_ml_status():
    return get_model_status()
