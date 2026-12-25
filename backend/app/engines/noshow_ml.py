"""Lightweight scikit-learn no-show classifier trained on synthetic data.

NOTE: No real venue history exists yet; all training samples are synthetic
and predictions are explicitly flagged simulated=True.
"""

from dataclasses import dataclass
import math
import random
import threading

from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split


@dataclass
class NoShowModelState:
    model: LogisticRegression | None = None
    accuracy: float = 0.0
    sample_count: int = 0
    trained: bool = False


_state = NoShowModelState()
_lock = threading.Lock()


def _generate_synthetic_dataset(n_samples: int = 800, seed: int = 42) -> tuple[list[list[float]], list[int]]:
    rng = random.Random(seed)
    X: list[list[float]] = []
    y: list[int] = []
    for _ in range(n_samples):
        size = rng.choice([1, 2, 2, 3, 4, 4, 5, 6])
        is_res = 1 if rng.random() < 0.55 else 0
        load = rng.randint(0, 100)
        hour_norm = rng.uniform(0.0, 1.0)  # 0=off-peak, 1=peak dinner
        # True latent log-odds for synthetic no-show generation
        logit = -2.6 + (1.2 * is_res) + (0.28 * max(0, size - 2)) + (0.015 * max(0, load - 45)) + (0.4 * hour_norm)
        prob = 1.0 / (1.0 + math.exp(-logit))
        label = 1 if rng.random() < prob else 0
        X.append([float(size), float(is_res), float(load), hour_norm])
        y.append(label)
    return X, y


def ensure_trained() -> NoShowModelState:
    with _lock:
        if _state.trained and _state.model is not None:
            return _state
        X, y = _generate_synthetic_dataset()
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
        clf = LogisticRegression(max_iter=300, random_state=42)
        clf.fit(X_train, y_train)
        preds = clf.predict(X_test)
        _state.model = clf
        _state.accuracy = round(float(accuracy_score(y_test, preds)), 3)
        _state.sample_count = len(X)
        _state.trained = True
        return _state


def predict_noshow_prob(size: int, is_reservation: bool, kitchen_load_score: int, hour_norm: float = 0.7) -> float:
    st = ensure_trained()
    assert st.model is not None
    prob = float(st.model.predict_proba([[float(size), float(1 if is_reservation else 0), float(kitchen_load_score), hour_norm]])[0][1])
    return round(max(0.01, min(0.95, prob)), 2)


def get_model_status() -> dict:
    st = ensure_trained()
    return {
        "model": "scikit-learn LogisticRegression",
        "trained": st.trained,
        "sample_count": st.sample_count,
        "holdout_accuracy": st.accuracy,
        "simulated": True,
        "note": "Trained on synthetic dinner-rush booking data (not real venue history).",
    }
