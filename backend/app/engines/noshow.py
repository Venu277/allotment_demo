def estimate_noshow_risk(size: int, is_reservation: bool, kitchen_load_score: int) -> float:
    """Deterministic V2 rule-based no-show risk score (0.0-0.95).

    NOTE: No historical venue data exists yet; this is a simulated heuristic score.
    """
    score = 0.06
    if is_reservation:
        score += 0.14
    if size >= 4:
        score += 0.08
    if kitchen_load_score >= 70:
        score += 0.10
    elif kitchen_load_score >= 45:
        score += 0.05
    return round(min(0.95, score), 2)
