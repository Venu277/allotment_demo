import math
import random
from typing import Any

import simpy


def _percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    k = (len(ordered) - 1) * (pct / 100.0)
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return ordered[int(k)]
    return ordered[f] * (c - k) + ordered[c] * (k - f)


def _generate_arrivals(duration_min: int, arrival_rate_per_hour: int, seed: int) -> list[tuple[float, int, float]]:
    """Generates (arrival_time_min, party_size, dine_duration_min) using seeded Poisson arrivals."""
    rng = random.Random(seed)
    t = 0.0
    arrivals: list[tuple[float, int, float]] = []
    rate_per_min = arrival_rate_per_hour / 60.0
    size_choices = [1, 2, 2, 2, 3, 4, 4, 5, 6]

    while t < duration_min:
        t += rng.expovariate(rate_per_min)
        if t >= duration_min:
            break
        size = rng.choice(size_choices)
        dine_min = max(25.0, rng.gauss(42.0, 9.0))
        arrivals.append((t, size, dine_min))
    return arrivals


def _run_policy(
    policy: str,
    arrivals: list[tuple[float, int, float]],
    duration_min: int,
    overload_threshold: int,
) -> dict[str, Any]:
    """Runs one policy through SimPy with identical table layout & kitchen capacity."""
    env = simpy.Environment()

    # Mirror the demo layout: 6 two-seaters (3 mergeable pairs), 1 four-seater, 1 six-seater.
    tables = [
        {"id": "T1", "seats": 2, "group": "G1", "busy": False},
        {"id": "T2", "seats": 2, "group": "G1", "busy": False},
        {"id": "T3", "seats": 2, "group": "G2", "busy": False},
        {"id": "T4", "seats": 2, "group": "G2", "busy": False},
        {"id": "T5", "seats": 2, "group": "G3", "busy": False},
        {"id": "T6", "seats": 2, "group": "G3", "busy": False},
        {"id": "T7", "seats": 4, "group": None, "busy": False},
        {"id": "T8", "seats": 6, "group": None, "busy": False},
    ]

    kitchen_cap = 10  # concurrent dish batches before >100% load
    active_batches = 0
    wait_times: list[float] = []
    seated_count = 0
    merged_count = 0
    wasted_seats = 0
    peak_load = 0
    overload_samples = 0
    timeline: list[dict[str, Any]] = []

    def current_load_pct() -> int:
        return min(120, round((active_batches / kitchen_cap) * 100))

    def try_allocate(party_size: int, load_pct: int) -> list[dict] | None:
        free = [tb for tb in tables if not tb["busy"]]
        if not free:
            return None

        if policy == "first_fit":
            # Naive first-fit: grabs the first single table that fits (no 2+2 merging, wastes large tables).
            for tb in free:
                if tb["seats"] >= party_size:
                    return [tb]
            return None

        # DineYatra load-aware seating:
        # 1. Compute projected kitchen batch load so we avoid spiking past overload_threshold.
        projected_batches = active_batches + max(1, math.ceil(party_size / 2))
        projected_load_pct = round((projected_batches / kitchen_cap) * 100)

        # 2. Exact/tightest single table first (saves larger tables and avoids unnecessary merges).
        singles = sorted([tb for tb in free if tb["seats"] >= party_size], key=lambda tb: tb["seats"] - party_size)
        if singles and (singles[0]["seats"] - party_size <= 2 or party_size <= 2):
            if projected_load_pct <= overload_threshold + 10 or party_size <= 2:
                return [singles[0]]
            return None

        # 3. For 3-4 guests, prefer merging an adjacent 2+2 pair over wasting a 6-seater.
        if 3 <= party_size <= 4 and projected_load_pct <= overload_threshold:
            by_group: dict[str, list[dict]] = {}
            for tb in free:
                if tb["group"]:
                    by_group.setdefault(tb["group"], []).append(tb)
            for grp_tbs in by_group.values():
                if len(grp_tbs) >= 2:
                    return grp_tbs[:2]

        if singles and projected_load_pct <= overload_threshold + 10:
            return [singles[0]]
        return None

    def handle_party(arr_time: float, size: int, dine_min: float):
        nonlocal active_batches, seated_count, merged_count, wasted_seats
        yield env.timeout(arr_time)

        allocated = None
        while allocated is None:
            allocated = try_allocate(size, current_load_pct())
            if allocated is None:
                yield env.timeout(1.0)

        for tb in allocated:
            tb["busy"] = True
        if len(allocated) > 1:
            merged_count += 1
        wasted_seats += sum(tb["seats"] for tb in allocated) - size

        wait_times.append(env.now - arr_time)
        seated_count += 1

        # Kitchen batch burden scales with party size and drops after prep.
        batch_units = max(1, math.ceil(size / 2))
        prep_min = 10.0 + max(0.0, (current_load_pct() - 50) * 0.12)
        active_batches += batch_units
        yield env.timeout(prep_min)
        active_batches = max(0, active_batches - batch_units)

        yield env.timeout(max(5.0, dine_min - prep_min))
        for tb in allocated:
            tb["busy"] = False

    def monitor():
        nonlocal peak_load, overload_samples
        for minute in range(0, duration_min + 1, 10):
            if env.now < minute:
                yield env.timeout(minute - env.now)
            load_pct = current_load_pct()
            peak_load = max(peak_load, load_pct)
            if load_pct >= overload_threshold:
                overload_samples += 1
            busy_tables = sum(1 for tb in tables if tb["busy"])
            timeline.append(
                {
                    "minute": minute,
                    "load_pct": load_pct,
                    "utilization_pct": round((busy_tables / len(tables)) * 100),
                }
            )

    for arr_time, size, dine_min in arrivals:
        env.process(handle_party(arr_time, size, dine_min))
    env.process(monitor())
    env.run(until=duration_min + 90)

    avg_wait = round(sum(wait_times) / len(wait_times), 2) if wait_times else 0.0
    p95_wait = round(_percentile(wait_times, 95), 2)

    return {
        "policy": policy,
        "parties_seated": seated_count,
        "unseated_at_end": len(arrivals) - seated_count,
        "merged_pairs": merged_count,
        "wasted_seats": wasted_seats,
        "avg_wait_min": avg_wait,
        "p95_wait_min": p95_wait,
        "peak_load_pct": peak_load,
        "overload_intervals": overload_samples,
        "timeline": timeline,
    }


def run_rush_comparison(
    duration_minutes: int = 120,
    arrival_rate_per_hour: int = 16,
    seed: int = 42,
    kitchen_overload_threshold: int = 80,
    runs: int = 1,
) -> dict[str, Any]:
    runs = max(1, min(20, runs))
    all_ff: list[dict[str, Any]] = []
    all_dy: list[dict[str, Any]] = []
    primary_arrivals_count = 0

    for offset in range(runs):
        arrivals = _generate_arrivals(duration_minutes, arrival_rate_per_hour, seed + offset)
        if offset == 0:
            primary_arrivals_count = len(arrivals)
        all_ff.append(_run_policy("first_fit", arrivals, duration_minutes, kitchen_overload_threshold))
        all_dy.append(_run_policy("dineyatra", arrivals, duration_minutes, kitchen_overload_threshold))

    first_fit = all_ff[0]
    dineyatra = all_dy[0]

    def _agg(items: list[dict[str, Any]]) -> dict[str, float]:
        n = len(items)
        return {
            "mean_parties_seated": round(sum(i["parties_seated"] for i in items) / n, 2),
            "mean_unseated_at_end": round(sum(i["unseated_at_end"] for i in items) / n, 2),
            "mean_wasted_seats": round(sum(i["wasted_seats"] for i in items) / n, 2),
            "mean_avg_wait_min": round(sum(i["avg_wait_min"] for i in items) / n, 2),
            "mean_p95_wait_min": round(sum(i["p95_wait_min"] for i in items) / n, 2),
            "mean_peak_load_pct": round(sum(i["peak_load_pct"] for i in items) / n, 2),
            "mean_overload_intervals": round(sum(i["overload_intervals"] for i in items) / n, 2),
        }

    result: dict[str, Any] = {
        "simulated": True,
        "note": "Simulation results generated from synthetic Poisson dinner-rush traffic (not measured venue results).",
        "params": {
            "duration_minutes": duration_minutes,
            "arrival_rate_per_hour": arrival_rate_per_hour,
            "seed": seed,
            "runs": runs,
            "total_arrivals": primary_arrivals_count,
            "kitchen_overload_threshold": kitchen_overload_threshold,
        },
        "first_fit": first_fit,
        "dineyatra": dineyatra,
        "delta": {
            "parties_seated": dineyatra["parties_seated"] - first_fit["parties_seated"],
            "wasted_seats": dineyatra["wasted_seats"] - first_fit["wasted_seats"],
            "avg_wait_min": round(dineyatra["avg_wait_min"] - first_fit["avg_wait_min"], 2),
            "p95_wait_min": round(dineyatra["p95_wait_min"] - first_fit["p95_wait_min"], 2),
            "peak_load_pct": dineyatra["peak_load_pct"] - first_fit["peak_load_pct"],
            "overload_intervals": dineyatra["overload_intervals"] - first_fit["overload_intervals"],
        },
    }
    if runs > 1:
        ff_agg = _agg(all_ff)
        dy_agg = _agg(all_dy)
        result["multi_seed_summary"] = {
            "runs": runs,
            "first_fit": ff_agg,
            "dineyatra": dy_agg,
            "delta_mean_parties_seated": round(dy_agg["mean_parties_seated"] - ff_agg["mean_parties_seated"], 2),
            "delta_mean_peak_load_pct": round(dy_agg["mean_peak_load_pct"] - ff_agg["mean_peak_load_pct"], 2),
        }
    return result
