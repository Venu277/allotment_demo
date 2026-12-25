#!/usr/bin/env python3
"""Offline evaluation harness for DineYatra's OR/SimPy/ML components.

Evaluates:
  (a) OR-Tools CP-SAT seating solver optimality & solve latency on synthetic batches
  (b) SimPy dinner-rush simulation stability across 5 deterministic seeds
  (c) scikit-learn `noshow_ml` LogisticRegression ROC-AUC & Brier score on a held-out synthetic split

NOTE: All inputs are synthetic. Output is explicitly tagged `"simulated": true`.
"""

from __future__ import annotations

import json
from pathlib import Path
import statistics
import sys

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sklearn.metrics import accuracy_score, brier_score_loss, roc_auc_score  # noqa: E402
from sklearn.model_selection import train_test_split  # noqa: E402

from app.engines.cpsat_solver import SolverOption, SolverParty, solve_batch_seating_with_meta  # noqa: E402
from app.engines.noshow_ml import _generate_synthetic_dataset, ensure_trained  # noqa: E402
from app.sim.rush_sim import run_rush_comparison  # noqa: E402


def eval_cpsat() -> dict:
    options = [
        SolverOption(("T1",), 2, True, False, False),
        SolverOption(("T2",), 2, True, False, False),
        SolverOption(("T3",), 2, False, True, False),
        SolverOption(("T4",), 2, False, True, False),
        SolverOption(("T5",), 2, False, False, False),
        SolverOption(("T6",), 2, False, False, False),
        SolverOption(("T7",), 4, True, False, False),
        SolverOption(("T8",), 6, True, False, False),
        SolverOption(("T1", "T2"), 4, True, False, True),
        SolverOption(("T3", "T4"), 4, False, True, True),
        SolverOption(("T5", "T6"), 4, False, False, True),
    ]

    scenarios = [
        {
            "name": "balanced_dinner_batch",
            "kitchen_load_score": 52,
            "parties": [
                SolverParty("p1", 2, True, False, 0.08),
                SolverParty("p2", 4, False, False, 0.12),
                SolverParty("p3", 2, False, True, 0.05),
                SolverParty("p4", 5, False, False, 0.18),
            ],
        },
        {
            "name": "overloaded_rush_batch",
            "kitchen_load_score": 88,
            "parties": [
                SolverParty("p1", 4, False, False, 0.10),
                SolverParty("p2", 4, False, True, 0.06),
                SolverParty("p3", 2, True, False, 0.04),
                SolverParty("p4", 2, False, False, 0.25),
                SolverParty("p5", 6, False, False, 0.30),
            ],
        },
        {
            "name": "tight_constraints_batch",
            "kitchen_load_score": 65,
            "parties": [
                SolverParty("p1", 4, True, False, 0.05),
                SolverParty("p2", 3, False, True, 0.09),
                SolverParty("p3", 2, False, False, 0.11),
                SolverParty("p4", 2, False, False, 0.14),
            ],
        },
    ]

    results = []
    latencies: list[float] = []
    optimal_count = 0
    for sc in scenarios:
        res = solve_batch_seating_with_meta(sc["parties"], options, sc["kitchen_load_score"])
        latencies.append(float(res["solve_time_ms"]))
        if res["status"] == "OPTIMAL":
            optimal_count += 1
        results.append(
            {
                "scenario": sc["name"],
                "status": res["status"],
                "assigned_parties": len(res["plan"]),
                "total_parties": len(sc["parties"]),
                "objective_value": res["objective_value"],
                "solve_time_ms": res["solve_time_ms"],
            }
        )

    return {
        "scenarios_total": len(scenarios),
        "optimal_count": optimal_count,
        "all_optimal": optimal_count == len(scenarios),
        "mean_solve_time_ms": round(statistics.mean(latencies), 2),
        "max_solve_time_ms": round(max(latencies), 2),
        "scenarios": results,
    }


def eval_simpy_multi_seed(seeds: list[int]) -> dict:
    ff_waits: list[float] = []
    dy_waits: list[float] = []
    dy_peaks: list[int] = []
    ff_peaks: list[int] = []
    per_seed = []

    for seed in seeds:
        out = run_rush_comparison(
            duration_minutes=120,
            arrival_rate_per_hour=16,
            seed=seed,
            kitchen_overload_threshold=80,
            runs=1,
        )
        ff = out["first_fit"]
        dy = out["dineyatra"]
        ff_waits.append(float(ff["avg_wait_min"]))
        dy_waits.append(float(dy["avg_wait_min"]))
        ff_peaks.append(int(ff["peak_load_pct"]))
        dy_peaks.append(int(dy["peak_load_pct"]))
        per_seed.append(
            {
                "seed": seed,
                "first_fit_avg_wait_min": ff["avg_wait_min"],
                "dineyatra_avg_wait_min": dy["avg_wait_min"],
                "first_fit_peak_load_pct": ff["peak_load_pct"],
                "dineyatra_peak_load_pct": dy["peak_load_pct"],
                "delta_wasted_seats": out["delta"]["wasted_seats"],
            }
        )

    return {
        "seed_count": len(seeds),
        "seeds": seeds,
        "first_fit_mean_avg_wait_min": round(statistics.mean(ff_waits), 2),
        "dineyatra_mean_avg_wait_min": round(statistics.mean(dy_waits), 2),
        "dineyatra_wait_stdev_min": round(statistics.pstdev(dy_waits), 2),
        "first_fit_mean_peak_load_pct": round(statistics.mean(ff_peaks), 2),
        "dineyatra_mean_peak_load_pct": round(statistics.mean(dy_peaks), 2),
        "dineyatra_peak_load_stdev_pct": round(statistics.pstdev(dy_peaks), 2),
        "per_seed": per_seed,
    }


def eval_noshow_ml() -> dict:
    st = ensure_trained()
    assert st.model is not None
    # Evaluate on the exact held-out split used by noshow_ml.ensure_trained()
    X, y = _generate_synthetic_dataset(n_samples=800, seed=42)
    _, X_test, _, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    probs = st.model.predict_proba(X_test)[:, 1]
    preds = st.model.predict(X_test)

    # Also check out-of-seed generalization on an independent synthetic cohort
    X_oos, y_oos = _generate_synthetic_dataset(n_samples=400, seed=2026)
    probs_oos = st.model.predict_proba(X_oos)[:, 1]

    return {
        "model": "scikit-learn LogisticRegression",
        "holdout_samples": len(y_test),
        "holdout_accuracy": round(float(accuracy_score(y_test, preds)), 4),
        "holdout_roc_auc": round(float(roc_auc_score(y_test, probs)), 4),
        "holdout_brier_score": round(float(brier_score_loss(y_test, probs)), 4),
        "oos_synthetic_samples": len(y_oos),
        "oos_roc_auc": round(float(roc_auc_score(y_oos, probs_oos)), 4),
        "oos_brier_score": round(float(brier_score_loss(y_oos, probs_oos)), 4),
    }


def main() -> int:
    report = {
        "simulated": True,
        "note": "All benchmarks use synthetic party/table batches, Poisson rush traffic, and synthetic no-show cohorts (no real venue history).",
        "cpsat": eval_cpsat(),
        "simpy_multi_seed": eval_simpy_multi_seed([42, 43, 44, 45, 46]),
        "noshow_ml": eval_noshow_ml(),
    }
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
