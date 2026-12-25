from datetime import datetime, timedelta, timezone
from itertools import combinations
import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.engines.cpsat_solver import SolverOption, SolverParty, solve_batch_seating
from app.engines.eta import compute_eta_range
from app.engines.load_scorer import compute_kitchen_load
from app.engines.noshow import estimate_noshow_risk
from app.models import Assignment, EventLog, Party, Table, TableMerge, Zone
from app.schemas.contracts import CreatePartyIn
from app.ws.hub import hub


def _log(db: Session, venue_code: str, event_type: str, payload: dict) -> None:
    db.add(EventLog(venue_id=venue_code, event_type=event_type, payload=payload))


def _build_candidate_options(tables: list[Table]) -> list[SolverOption]:
    free_tables = [t for t in tables if t.status == "FREE"]
    options: list[SolverOption] = []

    # Single free tables.
    for t in free_tables:
        options.append(
            SolverOption(
                table_ids=(t.id,),
                seats=t.seats,
                wheelchair_ok=t.wheelchair_ok,
                is_quiet=t.is_quiet,
                is_merge=False,
            )
        )

    # Adjacent 2+2 free table pairs in the same adjacent_group.
    by_group: dict[str, list[Table]] = {}
    for t in free_tables:
        if t.adjacent_group:
            by_group.setdefault(t.adjacent_group, []).append(t)

    for group_tables in by_group.values():
        if len(group_tables) < 2:
            continue
        for a, b in combinations(group_tables, 2):
            options.append(
                SolverOption(
                    table_ids=(a.id, b.id),
                    seats=a.seats + b.seats,
                    wheelchair_ok=a.wheelchair_ok and b.wheelchair_ok,
                    is_quiet=a.is_quiet and b.is_quiet,
                    is_merge=True,
                )
            )
    return options


async def create_party(db: Session, venue_id: str, venue_code: str, data: CreatePartyIn) -> Party:
    settings = get_settings()
    load = compute_kitchen_load(db, venue_id)
    waiting_count = len(list(db.scalars(select(Party).where(Party.venue_id == venue_id, Party.status == "WAITING"))))
    eta_min, eta_max = compute_eta_range(load, party_size=data.size, queue_position=waiting_count, seated=False)
    noshow = estimate_noshow_risk(data.size, data.is_reservation, load.overall_score)
    grace_expires = (
        datetime.now(timezone.utc) + timedelta(seconds=settings.default_grace_seconds)
        if data.is_reservation
        else None
    )

    party = Party(
        venue_id=venue_id,
        name=data.name,
        size=data.size,
        needs_wheelchair=data.needs_wheelchair,
        prefers_quiet=data.prefers_quiet,
        is_reservation=data.is_reservation,
        noshow_score=noshow,
        grace_expires_at=grace_expires,
        status="WAITING",
        eta_min=eta_min,
        eta_max=eta_max,
    )
    db.add(party)
    db.commit()
    db.refresh(party)

    await hub.publish(
        "eta.updated",
        {"party_id": party.id, "eta_min": eta_min, "eta_max": eta_max, "load_score": load.overall_score},
        venue_code,
    )
    return party


async def _commit_assignment(
    db: Session,
    venue_id: str,
    venue_code: str,
    party: Party,
    target_tables: list[Table],
    strategy: str,
) -> dict:
    locked: list[str] = []
    for t in target_tables:
        ok = await hub.acquire_table_lock(t.id, ttl_sec=10)
        if not ok:
            for prev_id in locked:
                await hub.release_table_lock(prev_id)
            raise HTTPException(status_code=409, detail=f"Table {t.code} is currently locked")
        locked.append(t.id)

    try:
        is_merge = len(target_tables) > 1
        merge_group_id = str(uuid.uuid4()) if is_merge else None
        load = compute_kitchen_load(db, venue_id)
        eta_min, eta_max = compute_eta_range(load, party_size=party.size, seated=True)

        for t in target_tables:
            t.status = "MERGED_OCCUPIED" if is_merge else "OCCUPIED"
            t.merge_group_id = merge_group_id
            if is_merge and merge_group_id:
                db.add(TableMerge(merge_group_id=merge_group_id, table_id=t.id, active=True))
            db.add(
                Assignment(
                    party_id=party.id,
                    table_id=t.id,
                    merge_group_id=merge_group_id,
                    strategy=strategy,
                    eta_min=eta_min,
                    eta_max=eta_max,
                    active=True,
                )
            )

        party.status = "SEATED"
        party.eta_min = eta_min
        party.eta_max = eta_max

        codes = sorted([t.code for t in target_tables], key=lambda c: int(c[1:]) if c[1:].isdigit() else 999)
        result = {
            "party_id": party.id,
            "party_name": party.name,
            "table_codes": codes,
            "table_ids": [t.id for t in target_tables],
            "merged": is_merge,
            "merge_group_id": merge_group_id,
            "strategy": strategy,
            "eta_min": eta_min,
            "eta_max": eta_max,
            "kitchen_load_score": load.overall_score,
        }
        _log(db, venue_code, "party.seated", result)
        if is_merge:
            _log(db, venue_code, "table.merged", {"merge_group_id": merge_group_id, "table_codes": codes})
        db.commit()
    finally:
        for tid in locked:
            await hub.release_table_lock(tid)

    if result["merged"]:
        await hub.publish("table.merged", {"merge_group_id": result["merge_group_id"], "table_codes": result["table_codes"]}, venue_code)
    await hub.publish("party.seated", result, venue_code)
    await hub.publish("floor.updated", {"action": "seated", "table_codes": result["table_codes"], "merged": result["merged"]}, venue_code)
    await hub.publish("eta.updated", {"party_id": party.id, "eta_min": eta_min, "eta_max": eta_max, "load_score": result["kitchen_load_score"]}, venue_code)
    return result


async def seat_party(db: Session, venue_id: str, venue_code: str, party_id: str, strategy: str = "rule_2plus2") -> dict:
    party = db.get(Party, party_id)
    if not party or party.venue_id != venue_id:
        raise HTTPException(status_code=404, detail="Party not found")
    if party.status != "WAITING":
        raise HTTPException(status_code=409, detail=f"Party is already {party.status}")

    tables = list(
        db.scalars(
            select(Table)
            .join(Zone, Table.zone_id == Zone.id)
            .where(Zone.venue_id == venue_id)
            .order_by(Table.code)
        )
    )
    table_map = {t.id: t for t in tables}
    options = _build_candidate_options(tables)

    if strategy == "cpsat":
        plan = solve_batch_seating(
            [SolverParty(id=party.id, size=party.size, needs_wheelchair=party.needs_wheelchair, prefers_quiet=party.prefers_quiet)],
            options,
            compute_kitchen_load(db, venue_id).overall_score,
        )
        chosen_ids = plan.get(party.id)
        if not chosen_ids:
            raise HTTPException(status_code=409, detail="No feasible table or 2+2 merge pair matches party preferences")
        return await _commit_assignment(db, venue_id, venue_code, party, [table_map[tid] for tid in chosen_ids], "cpsat")

    # Deterministic rule_2plus2 scorer:
    # prefer exact-fit single table, then 2+2 merge over wasting seats on an oversized 6-seater.
    feasible: list[tuple[int, SolverOption]] = []
    for opt in options:
        if opt.seats < party.size:
            continue
        if party.needs_wheelchair and not opt.wheelchair_ok:
            continue
        if party.prefers_quiet and not opt.is_quiet:
            continue
        waste = opt.seats - party.size
        score = waste * 15 + (8 if opt.is_merge else 0)
        feasible.append((score, opt))

    if not feasible:
        raise HTTPException(status_code=409, detail="No feasible table or 2+2 merge pair available")

    feasible.sort(key=lambda pair: (pair[0], len(pair[1].table_ids), pair[1].table_ids))
    chosen = feasible[0][1]
    return await _commit_assignment(db, venue_id, venue_code, party, [table_map[tid] for tid in chosen.table_ids], "rule_2plus2")


async def replan_waiting_parties(db: Session, venue_id: str, venue_code: str) -> dict:
    """Runs OR-Tools CP-SAT jointly over all WAITING parties."""
    waiting = list(
        db.scalars(
            select(Party)
            .where(Party.venue_id == venue_id, Party.status == "WAITING")
            .order_by(Party.arrival_at)
        )
    )
    if not waiting:
        return {"assigned": [], "unassigned_count": 0, "strategy": "cpsat"}

    tables = list(
        db.scalars(
            select(Table)
            .join(Zone, Table.zone_id == Zone.id)
            .where(Zone.venue_id == venue_id)
            .order_by(Table.code)
        )
    )
    table_map = {t.id: t for t in tables}
    party_map = {p.id: p for p in waiting}
    options = _build_candidate_options(tables)
    load = compute_kitchen_load(db, venue_id)

    plan = solve_batch_seating(
        [SolverParty(id=p.id, size=p.size, needs_wheelchair=p.needs_wheelchair, prefers_quiet=p.prefers_quiet) for p in waiting],
        options,
        load.overall_score,
    )

    assigned = []
    for pid, tids in plan.items():
        res = await _commit_assignment(db, venue_id, venue_code, party_map[pid], [table_map[tid] for tid in tids], "cpsat")
        assigned.append(res)

    return {
        "assigned": assigned,
        "unassigned_count": len(waiting) - len(assigned),
        "strategy": "cpsat",
        "kitchen_load_score": load.overall_score,
    }


async def release_table(db: Session, venue_code: str, table_id: str) -> dict:
    table = db.get(Table, table_id)
    if not table:
        raise HTTPException(status_code=404, detail="Table not found")

    released_codes: list[str] = []
    was_merged = bool(table.merge_group_id)

    if table.merge_group_id:
        mg_id = table.merge_group_id
        paired = list(db.scalars(select(Table).where(Table.merge_group_id == mg_id)))
        for t in paired:
            t.status = "FREE"
            t.merge_group_id = None
            released_codes.append(t.code)
        for m in db.scalars(select(TableMerge).where(TableMerge.merge_group_id == mg_id, TableMerge.active.is_(True))):
            m.active = False
        for a in db.scalars(select(Assignment).where(Assignment.merge_group_id == mg_id, Assignment.active.is_(True))):
            a.active = False
            p = db.get(Party, a.party_id)
            if p and p.status in {"SEATED", "DINING"}:
                p.status = "COMPLETED"
    else:
        table.status = "FREE"
        released_codes.append(table.code)
        for a in db.scalars(select(Assignment).where(Assignment.table_id == table.id, Assignment.active.is_(True))):
            a.active = False
            p = db.get(Party, a.party_id)
            if p and p.status in {"SEATED", "DINING"}:
                p.status = "COMPLETED"

    _log(db, venue_code, "floor.updated", {"action": "released", "table_codes": released_codes, "split": was_merged})
    db.commit()

    if was_merged:
        await hub.publish("table.split", {"table_codes": released_codes}, venue_code)
    await hub.publish("floor.updated", {"action": "released", "table_codes": released_codes, "split": was_merged}, venue_code)
    return {"released_table_codes": released_codes, "split": was_merged}
