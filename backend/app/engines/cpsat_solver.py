from dataclasses import dataclass
import time
from typing import Any

from ortools.sat.python import cp_model


@dataclass(frozen=True)
class SolverParty:
    id: str
    size: int
    needs_wheelchair: bool
    prefers_quiet: bool
    noshow_score: float = 0.05


@dataclass(frozen=True)
class SolverOption:
    table_ids: tuple[str, ...]
    seats: int
    wheelchair_ok: bool
    is_quiet: bool
    is_merge: bool


def solve_batch_seating_with_meta(
    parties: list[SolverParty],
    options: list[SolverOption],
    kitchen_load_score: int,
) -> dict[str, Any]:
    """Assigns waiting parties using Google OR-Tools CP-SAT with solver explainability metadata."""
    start = time.perf_counter()
    if not parties or not options:
        return {"plan": {}, "explanations": {}, "solve_time_ms": 0.0, "objective_value": 0, "status": "EMPTY"}

    model = cp_model.CpModel()
    x: dict[tuple[int, int], cp_model.IntVar] = {}
    meta: dict[tuple[int, int], dict[str, Any]] = {}

    overload_penalty = 25 if kitchen_load_score >= 80 else (10 if kitchen_load_score >= 60 else 0)

    for p_idx, party in enumerate(parties):
        for o_idx, opt in enumerate(options):
            if opt.seats < party.size:
                continue
            if party.needs_wheelchair and not opt.wheelchair_ok:
                continue
            if party.prefers_quiet and not opt.is_quiet:
                continue
            x[(p_idx, o_idx)] = model.new_bool_var(f"x_{p_idx}_{o_idx}")
            waste = opt.seats - party.size
            merge_cost = 12 if opt.is_merge else 0
            party_overload = overload_penalty if party.size >= 4 else 0
            # Slightly prioritize low-no-show parties during high demand.
            noshow_penalty = round(party.noshow_score * 20)
            net_value = 1000 - (waste * 15) - merge_cost - party_overload - noshow_penalty
            meta[(p_idx, o_idx)] = {
                "waste_seats": waste,
                "merge_penalty": merge_cost,
                "overload_penalty": party_overload,
                "noshow_penalty": noshow_penalty,
                "net_value": net_value,
                "reason": "2+2 merge avoids wasting oversized table" if opt.is_merge else ("exact-fit single table" if waste == 0 else f"best feasible (+{waste} spare seats)"),
            }

    if not x:
        elapsed = round((time.perf_counter() - start) * 1000.0, 2)
        return {"plan": {}, "explanations": {}, "solve_time_ms": elapsed, "objective_value": 0, "status": "INFEASIBLE"}

    for p_idx in range(len(parties)):
        vars_for_p = [x[(p_idx, o_idx)] for o_idx in range(len(options)) if (p_idx, o_idx) in x]
        if vars_for_p:
            model.add(sum(vars_for_p) <= 1)

    all_table_ids = {tid for opt in options for tid in opt.table_ids}
    for tid in all_table_ids:
        vars_using_table = [var for (_p_idx, o_idx), var in x.items() if tid in options[o_idx].table_ids]
        if vars_using_table:
            model.add(sum(vars_using_table) <= 1)

    model.maximize(sum(meta[key]["net_value"] * var for key, var in x.items()))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 1.0
    status = solver.solve(model)
    elapsed = round((time.perf_counter() - start) * 1000.0, 2)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return {"plan": {}, "explanations": {}, "solve_time_ms": elapsed, "objective_value": 0, "status": solver.status_name(status)}

    plan: dict[str, tuple[str, ...]] = {}
    explanations: dict[str, dict[str, Any]] = {}
    for (p_idx, o_idx), var in x.items():
        if solver.value(var) == 1:
            pid = parties[p_idx].id
            plan[pid] = options[o_idx].table_ids
            explanations[pid] = meta[(p_idx, o_idx)]

    return {
        "plan": plan,
        "explanations": explanations,
        "solve_time_ms": elapsed,
        "objective_value": round(solver.objective_value),
        "status": solver.status_name(status),
    }


def solve_batch_seating(
    parties: list[SolverParty],
    options: list[SolverOption],
    kitchen_load_score: int,
) -> dict[str, tuple[str, ...]]:
    return solve_batch_seating_with_meta(parties, options, kitchen_load_score)["plan"]
