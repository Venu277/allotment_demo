# DineYatra — 2-Person Hackathon Plan

This split separates **Frontend & Demo UX** from **Backend, Realtime & Smarts** so both teammates work in parallel with zero Git merge conflicts.

## Parallel Workflow

```mermaid
flowchart LR
    C["Hour 0-2: Both agree on shared/schemas.md (REST + WS JSON)"]
    C --> P1["Person 1: Frontend & UX (frontend/src/*)"]
    C --> P2["Person 2: Backend, Realtime & Smarts (backend/app/*)"]
    P1 --> S1["Hour 12: Live Connect (QR -> KDS -> Load -> Floor Map)"]
    P2 --> S1
    S1 --> P1b["Person 1: Rush chart, 1 game, waiter call, polish"]
    S1 --> P2b["Person 2: 2+2 rules/CP-SAT, ETA, SimPy Rush endpoint"]
    P1b --> S2["Hour 20-24: Feature freeze, E2E test, backup video"]
    P2b --> S2
```

## Ownership Matrix

| Area | **Person 1 — Frontend & Demo UX** | **Person 2 — Backend, Realtime & Smarts** |
|---|---|---|
| **Folders** | `frontend/src/*` | `backend/app/*`, `docker-compose.yml` |
| **Layers** | **L1** (Presentation) | **L2–L6** (API, WS, Services, Intelligence, DB, Redis, Docker) |
| **Must (Core Loop)** | `/host` (SVG floor map, 2+2 merge visual, queue, load gauge), `/kds` (`New -> Cooking -> Ready`), `/guest` (QR menu, order submit, live ETA), `lib/api.ts`, auto-reconnect `lib/ws.ts` | Docker Compose (`postgres`, `redis`, `backend`), seed data, FastAPI REST routers (`orders`, `tickets`, `tables`, `parties`), Redis Pub/Sub + WS hub, Kitchen Load Scorer, ETA calculator, 2+2 merge rule |
| **Stretch (V2 Edge)** | `/owner` (Recharts Rush comparison, alert feed), waiter call, WiFi copy, 1 mini-game (pauses on `ticket.ready`), policy-compliant rating screen | SimPy Dinner Rush script (`First-Fit` vs `DineYatra` endpoint), OR-Tools CP-SAT upgrade, service call & capped reward APIs, compliant feedback API, Redis TTL no-show grace timer |
| **Deployment** | Vercel (React SPA) | Render / Railway (FastAPI + PostgreSQL + Redis) |

## 24-Hour Parallel Schedule

| Hours | Person 1 (Frontend) | Person 2 (Backend) |
|---|---|---|
| **0–2** | **Together:** lock `shared/schemas.md`, init monorepo, create mock JSON | **Together:** lock `shared/schemas.md`, spin up Docker Compose (PG + Redis) |
| **2–8** | Build `/host` SVG map, `/kds` board, `/guest` QR menu on **mock JSON** | Build DB models, seed script, `POST /orders`, `PATCH /tickets/{id}`, WS hub |
| **8–12** | Swap mocks for real REST + WS client (`api.ts`, `ws.ts`) | Build Kitchen Load Scorer, ETA range calc, 2+2 merge logic + push events |
| **12–13** | **Sync Gate #1:** verify `QR order -> KDS -> load rises -> party of 4 merges 2+2 -> ETA updates` | **Sync Gate #1:** fix event payloads, race conditions, table locks |
| **13–18** | Build `/owner` load & Rush chart, waiter call, WiFi copy, 1 mini-game | Build SimPy Rush benchmark (`POST /sim/rush`), optional CP-SAT upgrade, alerts |
| **18–20** | Polish mobile QR view, rating screen (no review gating), connect Rush button | Add no-show grace badge logic, seed demo script, deploy backend |
| **20–24** | **Freeze features:** deploy frontend, test on phones, record 3-min backup video, rehearse | **Freeze features:** load-test demo path, lock `requirements.txt` & `package.json`, rehearse |

> **If you have 36 hours:** spend Hours 20–28 adding periodic CP-SAT re-planning (every 30–60s), a LightGBM/scikit-learn no-show model trained on SimPy synthetic data, and extra UI polish before freezing at Hour 30.

## Feature Priority & Cut Line

- **Skip completely for 2 people:** Stall map & cuisine-diversity scoring (#12), FSSAI/hygiene uploads (#13), delivery throttling (#15), payments/WhatsApp/forecasting/loyalty/auth (#16).
- **Build order:** Rule-based 2+2 scoring **first** (fast, deterministic for the demo), then layer **CP-SAT** and **SimPy Rush** only after Sync Gate #1 works end to end.
- **Dependency hygiene:** Lock latest stable releases in `requirements.txt` and `package.json`.

## Pre-Presentation Checklist

- **Review gating (policy fix):** Do **not** send only 4–5★ guests to Google — Google's review policy prohibits review gating. Show the Google review link to **everyone**, and *also* alert managers on 1–3★ ratings.
- **ML data honesty:** State clearly that models run on **simulated data** (no historical venue logs yet).
- **Targets & benchmarks:** Keep the "not measured results" label and show what the SimPy simulator actually outputs.
- **Slide typo:** Fix `"PRESENYTED BY"` on slide 1.
- **Slide layout:** Check slide 9 headings and architecture labels on the actual presentation laptop to prevent font-substitution overlap.
