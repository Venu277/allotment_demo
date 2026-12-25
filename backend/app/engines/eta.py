from app.schemas.contracts import KitchenLoadOut


def compute_eta_range(
    load: KitchenLoadOut,
    party_size: int = 2,
    queue_position: int = 0,
    seated: bool = False,
    observed_prep_sec: dict[str, float] | None = None,
) -> tuple[int, int]:
    """Calculates [eta_min, eta_max] in minutes from kitchen load, calibrated station prep time, and queue depth."""
    bottleneck_min = 6.0
    if load.stations:
        active = [s for s in load.stations if s.open_tickets > 0]
        target = max(active, key=lambda s: s.utilization) if active else max(load.stations, key=lambda s: s.avg_prep_sec)
        base_sec = float(target.avg_prep_sec)
        if observed_prep_sec and target.station_id in observed_prep_sec:
            # Blend 60% observed duration with 40% configured station default.
            base_sec = 0.6 * observed_prep_sec[target.station_id] + 0.4 * base_sec
        bottleneck_min = base_sec / 60.0

    load_multiplier = 1.0 + (load.overall_score / 100.0) * 1.1
    prep_eta = bottleneck_min * load_multiplier

    if seated:
        low = max(4, round(prep_eta * 0.85))
        high = max(low + 3, round(prep_eta * 1.2 + 2))
        return low, high

    queue_wait = queue_position * 4.0 + max(0, party_size - 2) * 1.5
    low = max(5, round(queue_wait + prep_eta * 0.7))
    high = max(low + 5, round(queue_wait + prep_eta * 1.15 + 4))
    return low, high
