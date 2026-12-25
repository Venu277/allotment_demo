from app.schemas.contracts import KitchenLoadOut


def compute_eta_range(
    load: KitchenLoadOut,
    party_size: int = 2,
    queue_position: int = 0,
    seated: bool = False,
) -> tuple[int, int]:
    """Calculates [eta_min, eta_max] in minutes from kitchen load, bottleneck prep time, and queue depth."""
    bottleneck_min = 6.0
    if load.stations:
        active = [s for s in load.stations if s.open_tickets > 0]
        target = max(active, key=lambda s: s.utilization) if active else max(load.stations, key=lambda s: s.avg_prep_sec)
        bottleneck_min = target.avg_prep_sec / 60.0

    # Kitchen load stretches prep time smoothly as load approaches/exceeds 100.
    load_multiplier = 1.0 + (load.overall_score / 100.0) * 1.1
    prep_eta = bottleneck_min * load_multiplier

    if seated:
        low = max(4, round(prep_eta * 0.85))
        high = max(low + 3, round(prep_eta * 1.2 + 2))
        return low, high

    # Waiting party: include seating buffer from queue position and party size (larger groups wait slightly more).
    queue_wait = queue_position * 4.0 + max(0, party_size - 2) * 1.5
    low = max(5, round(queue_wait + prep_eta * 0.7))
    high = max(low + 5, round(queue_wait + prep_eta * 1.15 + 4))
    return low, high
