from app.engines.noshow_ml import predict_noshow_prob


def estimate_noshow_risk(size: int, is_reservation: bool, kitchen_load_score: int) -> float:
    """Predicts no-show risk (0.01-0.95) using synthetic-trained scikit-learn model, with rule fallback.

    NOTE: No historical venue data exists yet; predictions are explicitly labeled simulated.
    """
    try:
        return predict_noshow_prob(size=size, is_reservation=is_reservation, kitchen_load_score=kitchen_load_score)
    except Exception:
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
