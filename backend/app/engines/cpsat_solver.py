from dataclasses import dataclass

from ortools.sat.python import cp_model


@dataclass(frozen=True)
class SolverParty:
    id: str
    size: int
    needs_wheelchair: bool
    prefers_quiet: bool


@dataclass(frozen=True)
class SolverOption:
    table_ids: tuple[str, ...]
    seats: int
    wheelchair_ok: bool
    is_quiet: bool
    is_merge: bool


def solve_batch_seating(
    parties: list[SolverParty],
    options: list[SolverOption],
    kitchen_load_score: int,
) -> dict[str, tuple[str, ...]]:
    """Assigns waiting parties to single or 2+2 merged tables using Google OR-Tools CP-SAT.

    Returns mapping: party_id -> tuple of assigned table_ids.
    """
    if not parties or not options:
        return {}

    model = cp_model.CpModel()
    x: dict[tuple[int, int], cp_model.IntVar] = {}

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

    if not x:
        return {}

    # Each party gets at most one option.
    for p_idx in range(len(parties)):
        vars_for_p = [x[(p_idx, o_idx)] for o_idx in range(len(options)) if (p_idx, o_idx) in x]
        if vars_for_p:
            model.add(sum(vars_for_p) <= 1)

    # Each physical table can be used by at most one selected option.
    all_table_ids = {tid for opt in options for tid in opt.table_ids}
    for tid in all_table_ids:
        vars_using_table = [
            var
            for (_p_idx, o_idx), var in x.items()
            if tid in options[o_idx].table_ids
        ]
        if vars_using_table:
            model.add(sum(vars_using_table) <= 1)

    # Objective: maximize seated parties, minimize wasted seats, merges, and overload strain.
    objective_terms = []
    for (p_idx, o_idx), var in x.items():
        party = parties[p_idx]
        opt = options[o_idx]
        waste = opt.seats - party.size
        merge_cost = 12 if opt.is_merge else 0
        # Reward seating each party strongly, subtracting waste/merge/overload penalties.
        net_value = 1000 - (waste * 15) - merge_cost - (overload_penalty if party.size >= 4 else 0)
        objective_terms.append(net_value * var)

    model.maximize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 1.0
    status = solver.solve(model)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return {}

    plan: dict[str, tuple[str, ...]] = {}
    for (p_idx, o_idx), var in x.items():
        if solver.value(var) == 1:
            plan[parties[p_idx].id] = options[o_idx].table_ids
    return plan
