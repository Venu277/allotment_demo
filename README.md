<p align="center">
  <img src="frontend/public/dineyatra-logo.jpg" alt="DineYatra Logo" width="220" />
</p>

# DineYatra (`allotment_demo`)

<p align="center">
  <a href="https://venu277.github.io/allotment_demo/"><strong>Live Demo → https://venu277.github.io/allotment_demo/</strong></a>
  &nbsp;·&nbsp;
  <a href="https://venu277.github.io/allotment_demo/host">Host</a>
  &nbsp;·&nbsp;
  <a href="https://venu277.github.io/allotment_demo/kds">KDS</a>
  &nbsp;·&nbsp;
  <a href="https://venu277.github.io/allotment_demo/guest">Guest QR</a>
  &nbsp;·&nbsp;
  <a href="https://venu277.github.io/allotment_demo/owner">Owner Lab</a>
</p>

> [!IMPORTANT]
> **Scope Lock:** **Kitchen-aware table seating is the hero.** All architectural decisions optimize for the live closed loop:
> `QR Order -> Kitchen Load Rises -> Table Allotment / 2+2 Merge Adapts -> ETA Updates Live -> SimPy Rush Benchmark`.
> Frontend runs in interactive **Demo Sim** mode automatically on GitHub Pages when no backend URL is configured, and switches to **Live API + WebSocket** mode whenever connected to the FastAPI backend.

## Contents

1. [3-Minute Demo & Tech Stack](#1-3-minute-demo--tech-stack)
2. [Version Roadmap](#2-version-roadmap)
3. [The 6 System Layers](#3-the-6-system-layers)
4. [Layered Architecture Diagram](#4-layered-architecture-diagram)
5. [Core Hero Loop Sequence Diagram](#5-core-hero-loop-sequence-diagram)
6. [Realtime Event Bus & WebSocket Contract](#6-realtime-event-bus--websocket-contract)
7. [Core Domain State Machines](#7-core-domain-state-machines)
8. [Data Architecture (PostgreSQL + Redis)](#8-data-architecture-postgresql--redis)
9. [Intelligence, Optimization & Simulation Pipeline](#9-intelligence-optimization--simulation-pipeline)
10. [Deployment Topology](#10-deployment-topology)
11. [Monorepo Structure](#11-monorepo-structure)
12. [2-Person Hackathon Plan](#12-2-person-hackathon-plan)
13. [Pre-Presentation Checklist](#13-pre-presentation-checklist)
14. [Security & Production Hardening](#14-security--production-hardening)

---

## 1. 3-Minute Demo & Tech Stack

**Demo Flow:** Scan QR (`/guest`) -> order appears in kitchen (`/kds`) -> load gauge rises (`/host`, `/owner`) -> group of 4 arrives -> adjacent 2+2 tables merge (`/host`) -> ETA updates live (`/guest`) -> **Rush** button compares **DineYatra** vs **First-Fit** (`/owner`).

- **Frontend:** React, Vite, Tailwind CSS, SVG floor map, Recharts (one SPA: `/guest`, `/host`, `/kds`, `/owner`)
- **Backend:** Python, FastAPI, WebSockets, Pydantic v2, SQLAlchemy 2.x
- **Data & Realtime:** PostgreSQL (permanent records) + Redis (live state & Pub/Sub event bus)
- **Optimization & ML:** Google OR-Tools CP-SAT, LightGBM / scikit-learn, SimPy
- **Deployment:** Docker Compose locally; **GitHub Pages** (frontend — auto-deploys from `main` for all contributors) + Render or Railway (backend)

Lock latest stable releases in `requirements.txt` and `package.json`.

---

## 2. Version Roadmap

| Version | What Gets Added | Done When |
|---|---|---|
| **V0: Clickable mock** | Screens with fake data | Story can be clicked through |
| **V1: Core loop** | Features 1–6 | A QR order changes kitchen load and ETA live |
| **V2: Smart layer** | Features 7–11, 14, CP-SAT re-planning (30–60s) | You can compare DineYatra against first-fit seating |
| **V3: Venue admin** | Features 12, 13, 15 | An admin can place a stall and see its score |
| **V4: Production** | Feature 16, logins, multi-branch | A real venue can pilot it |

---

## 3. The 6 System Layers

| Layer | Name | Responsibilities | Tech Stack | Features |
|---|---|---|---|---|
| **L1** | **Presentation** | Single SPA with role routes, live SVG floor map, KDS board, QR ordering, 1 game, owner charts | React, Vite, Tailwind, SVG, Recharts | #1, #2, #4–#15 |
| **L2** | **API & Realtime** | REST endpoints, validation, WebSocket hub, role-room broadcasts | FastAPI, WebSockets, Pydantic v2 | All REST + live push |
| **L3** | **Domain Services** | Orders, table/party lifecycle, 2+2 merge rules, waiter calls, capped rewards, compliant review routing | Python modular monolith | #3, #5–#10, #14 |
| **L4** | **Intelligence & Sim** | Kitchen load scoring, CP-SAT re-planner, ETA range calc, no-show scoring (rules -> ML), SimPy rush lab | OR-Tools CP-SAT, scikit-learn / LightGBM, SimPy | #2, #3, #4, #7, #11, #12 (V3) |
| **L5** | **Data & Event Bus** | Permanent relational records, hot live state, Pub/Sub event bus | PostgreSQL, SQLAlchemy 2.x, Redis | Persistence + fan-out |
| **L6** | **Infrastructure** | Reproducible local stack & split cloud deploy | Docker Compose, Vercel, Render / Railway | All environments |

---

## 4. Layered Architecture Diagram

```mermaid
flowchart TB
    subgraph L1["L1: Presentation Layer (Single React + Vite SPA)"]
        Guest["/guest (QR Menu, ETA, Waiter Call, WiFi, 1 Game, Rating)"]
        Host["/host (Live SVG Floor Map, Queue, 2+2 Merge, No-Show Badges)"]
        KDS["/kds (Ticket Board: New -> Cooking -> Ready)"]
        Owner["/owner (Load Gauge, Charts, Alert Feed, Rush Toggle)"]
        Admin["/admin - V3 (Stall Grid, FSSAI Upload, Delivery Throttle)"]
    end

    subgraph L2["L2: API & Realtime Layer (FastAPI)"]
        REST["REST Routers + Pydantic Validation"]
        WS["WebSocket Hub (role rooms: host, kds, owner, guest:id)"]
    end

    subgraph L3["L3: Domain Services Layer"]
        OrderSvc["Order & KDS Service"]
        SeatSvc["Seating & Merge Service"]
        GuestSvc["Service Call, Reward & Review Service"]
        VenueSvc["Venue & Stall Service (V3)"]
    end

    subgraph L4["L4: Intelligence & Simulation Layer"]
        LoadEng["Kitchen Load Scorer"]
        CPSAT["OR-Tools CP-SAT Re-planner (30-60s + on demand)"]
        ETAEng["ETA Range Calculator"]
        NoShow["No-Show Predictor (Rules V2 -> LightGBM)"]
        Sim["SimPy Dinner Rush Simulator (First-Fit vs CP-SAT)"]
    end

    subgraph L5["L5: Data & Event Bus Layer"]
        PG["PostgreSQL + SQLAlchemy (Permanent Records)"]
        RedisState["Redis KV (Hot Load, Live Table Locks, Grace Timers)"]
        RedisBus["Redis Pub/Sub (Domain Event Bus)"]
    end

    Guest & Host & KDS & Owner & Admin -->|"HTTPS REST"| REST
    WS -->|"Live JSON Events"| Guest & Host & KDS & Owner & Admin

    REST --> OrderSvc & SeatSvc & GuestSvc & VenueSvc
    OrderSvc & SeatSvc & GuestSvc & VenueSvc --> PG
    OrderSvc & SeatSvc --> RedisState
    OrderSvc & SeatSvc & GuestSvc --> RedisBus

    RedisBus --> LoadEng & ETAEng & WS
    LoadEng --> RedisState
    LoadEng --> CPSAT
    ETAEng --> RedisState
    NoShow --> SeatSvc
    Sim -->|"Benchmark Run"| CPSAT
    Sim -->|"Metrics"| Owner
    CPSAT --> SeatSvc
```

---

## 5. Core Hero Loop Sequence Diagram

```mermaid
sequenceDiagram
    actor G as Guest (/guest)
    actor H as Host (/host)
    actor K as Kitchen (/kds)
    participant API as FastAPI + WS Hub
    participant Svc as Domain Services
    participant Int as Load / CP-SAT / ETA
    participant R as Redis (State + Bus)
    participant DB as PostgreSQL

    G->>API: POST /orders (QR menu items)
    API->>Svc: Create order + station tickets
    Svc->>DB: Persist order & tickets (status: NEW)
    Svc->>R: PUBLISH ticket.created
    R-->>API: Fan-out to WS rooms
    API-->>K: WS ticket.created (appears on KDS)

    R-->>Int: Trigger Kitchen Load Scorer
    Int->>DB: Query open tickets per station
    Int->>R: SET kitchen:load & PUBLISH load.updated
    Int->>R: Recompute ETA range & PUBLISH eta.updated
    API-->>H: WS load.updated (gauge rises)
    API-->>G: WS eta.updated (wait range updates)

    H->>API: POST /parties (size: 4, prefs)
    API->>Svc: Register party & request seat
    Svc->>Int: Score tables / run CP-SAT (or merge rule)
    Int-->>Svc: Assign merged pair T3 + T4 (2+2)
    Svc->>DB: Save assignment + table merge record
    Svc->>R: PUBLISH floor.updated
    API-->>H: WS floor.updated (T3+T4 highlighted merged)

    K->>API: PATCH /tickets/{id} (NEW -> COOKING -> READY)
    API->>Svc: Transition ticket state
    Svc->>R: PUBLISH ticket.ready
    API-->>G: WS ticket.ready (auto-pauses mini-game)

    H->>API: POST /sim/rush (compare mode)
    API->>Int: Run SimPy (First-Fit vs DineYatra CP-SAT)
    Int-->>API: Avg wait, P95 wait, peak overload, flips
    API-->>H: Stream benchmark chart to /owner
```

---

## 6. Realtime Event Bus & WebSocket Contract

Unified JSON envelope shared across all routes and workers:

```json
{
  "event": "load.updated",
  "version": "1",
  "ts": "2026-12-26T19:30:00Z",
  "venue_id": "v_demo",
  "payload": {}
}
```

| Redis Channel | Event Name | Producer | Consumers | UI Effect |
|---|---|---|---|---|
| `events.orders` | `order.created` | Order Service | KDS, Owner | New order summary |
| `events.tickets` | `ticket.created`, `ticket.status_changed`, `ticket.ready` | KDS / Order Service | Load Scorer, ETA, Guest, KDS | Moves card; pauses game on `ready` |
| `events.kitchen` | `load.updated` | Load Scorer | CP-SAT, Host, Owner, ETA | Updates load gauge & station bars |
| `events.floor` | `floor.updated`, `table.merged`, `table.split`, `party.seated` | Seating / CP-SAT | Host, Owner | Redraws SVG floor map live |
| `events.eta` | `eta.updated` | ETA Calculator | Guest, Host | Updates wait-time range badge |
| `events.alerts` | `waiter.called`, `review.low_rating`, `noshow.risk`, `overload.alert` | Guest / No-Show / Load | Host, Owner | Toast alert + alert feed entry |
| `events.sim` | `sim.progress`, `sim.completed` | SimPy Runner | Owner | Updates First-Fit vs CP-SAT chart |

---

## 7. Core Domain State Machines

### Ticket Lifecycle (KDS)

```mermaid
stateDiagram-v2
    [*] --> NEW: QR Order placed
    NEW --> COOKING: Chef claims ticket
    COOKING --> READY: Dish plated (pauses guest game)
    READY --> SERVED: Runner delivers
    NEW --> CANCELLED: Voided
    COOKING --> CANCELLED: Kitchen void
    SERVED --> [*]
    CANCELLED --> [*]
```

### Table Lifecycle (Floor Map & 2+2 Merge)

```mermaid
stateDiagram-v2
    [*] --> FREE
    FREE --> RESERVED: Hold for party (grace timer in Redis)
    RESERVED --> OCCUPIED: Party seated
    RESERVED --> FREE: Grace expired / No-show
    FREE --> MERGED_FREE: Pair adjacent 2+2 tables
    MERGED_FREE --> MERGED_OCCUPIED: Party of 3-4 seated
    MERGED_OCCUPIED --> CLEANING: Check closed
    MERGED_FREE --> FREE: Auto-split on demand
    OCCUPIED --> CLEANING: Party leaves
    CLEANING --> FREE: Table reset
```

### Party Lifecycle (Queue & No-Show)

```mermaid
stateDiagram-v2
    [*] --> WAITING: Check-in / Booking
    WAITING --> ASSIGNED: Table or 2+2 pair allocated
    ASSIGNED --> SEATED: Confirmed within grace timer
    ASSIGNED --> NO_SHOW: Grace timer expired
    SEATED --> DINING: First order placed
    DINING --> COMPLETED: Payment / Exit
    NO_SHOW --> [*]
    COMPLETED --> [*]
```

---

## 8. Data Architecture (PostgreSQL + Redis)

> [!TIP]
> **Rule of thumb:** PostgreSQL stores durable facts; Redis stores ephemeral live state that changes every second.

```mermaid
erDiagram
    VENUES ||--o{ ZONES : has
    ZONES ||--o{ TABLES : contains
    TABLES ||--o{ TABLE_MERGES : participates_in
    PARTIES ||--o{ ASSIGNMENTS : receives
    TABLES ||--o{ ASSIGNMENTS : assigned_to
    PARTIES ||--o{ ORDERS : places
    ORDERS ||--o{ TICKETS : splits_into
    STATIONS ||--o{ TICKETS : prepares
    PARTIES ||--o{ SERVICE_CALLS : triggers
    PARTIES ||--o{ REWARDS : earns
    PARTIES ||--o{ FEEDBACK : submits
    VENUES ||--o{ STALLS : hosts_v3
    VENUES ||--o{ EVENT_LOGS : records

    TABLES {
        uuid id PK
        uuid zone_id FK
        string code
        int seats
        int x
        int y
        bool wheelchair_ok
        bool is_quiet
        string status
    }
    PARTIES {
        uuid id PK
        string name
        int size
        bool needs_wheelchair
        bool prefers_quiet
        float noshow_score
        string status
        timestamp arrival_at
    }
    ASSIGNMENTS {
        uuid id PK
        uuid party_id FK
        uuid table_id FK
        uuid merge_group_id
        string strategy
        int eta_min
        int eta_max
        timestamp seated_at
    }
    STATIONS {
        uuid id PK
        string name
        int max_concurrent
        int avg_prep_sec
    }
    TICKETS {
        uuid id PK
        uuid order_id FK
        uuid station_id FK
        string status
        timestamp created_at
        timestamp cooking_at
        timestamp ready_at
    }
    FEEDBACK {
        uuid id PK
        uuid party_id FK
        int stars
        bool manager_alerted
        bool google_link_shown
    }
    EVENT_LOGS {
        uuid id PK
        string event_type
        jsonb payload
        timestamp created_at
    }
```

### Redis Hot Keys

| Key Pattern | Type | TTL | Purpose |
|---|---|---|---|
| `kitchen:load:{venue_id}` | Hash | 60s | Overall load (0–100) + per-station utilization |
| `eta:party:{party_id}` | String (JSON) | 120s | Latest `[eta_min, eta_max]` calculation |
| `grace:{party_id}` | String | Grace period | Countdown / expiry tracking for reservations |
| `lock:table:{table_id}` | String | 10s | Prevents double-assignment during concurrent writes |
| `throttle:delivery:{venue_id}` | String | Persistent | V3 flag to slow delivery intake above load threshold |

---

## 9. Intelligence, Optimization & Simulation Pipeline

> [!NOTE]
> Because there is no historical venue data yet, the **SimPy simulator** generates synthetic dinner-rush traffic. Label ML/no-show predictions as **simulated data** and benchmark outputs as **simulation results**.

```mermaid
flowchart LR
    subgraph Inputs["Live Signals"]
        T["Open Tickets & Station Ages"]
        F["Floor Map, Adjacency & Prefs"]
        P["Waiting Parties & Grace Timers"]
    end

    subgraph Engine["Decision Engines (L4)"]
        Load["Kitchen Load Score (0-100, bottleneck-weighted)"]
        Filter["Hard Filters (capacity, wheelchair, quiet, locked)"]
        Solver["OR-Tools CP-SAT (min wait + merge cost + overload)"]
        ETA["ETA Calculator (queue wait + bottleneck prep -> min..max)"]
    end

    subgraph SimLab["SimPy Rush Lab"]
        Gen["Synthetic Dinner Rush (Poisson arrivals + group sizes)"]
        FF["Baseline: First-Fit Greedy"]
        DY["DineYatra: Load-Aware CP-SAT"]
        Cmp["Metrics Comparator (avg wait, P95, peak load, util)"]
    end

    T --> Load
    Load --> ETA
    Load --> Solver
    F & P --> Filter --> Solver
    Solver --> Out["Assignment Plan (Single or 2+2 Merge)"]
    ETA --> Out2["Live Guest ETA Range"]

    Gen --> FF & DY
    FF & DY --> Cmp
```

### Policy-Compliant Review Routing (Feature #14)

```mermaid
flowchart LR
    R["Guest Submits 1-5 Star Rating"] --> All["Show Google Review Link to EVERYONE (compliant)"]
    R --> Check{"Stars 1-3?"}
    Check -->|"Yes"| Alert["Publish review.low_rating -> Manager Alert Feed on /owner"]
    Check -->|"No (4-5)"| Log["Log Positive Feedback"]
```

---

## 10. Deployment Topology

```mermaid
flowchart LR
    subgraph Local["Local Dev (Docker Compose)"]
        DFE["frontend (Vite dev :5173)"]
        DBE["backend (FastAPI :8000)"]
        DPG["postgres (:5432)"]
        DRD["redis (:6379)"]
        DFE <--> DBE
        DBE <--> DPG & DRD
    end

    subgraph Cloud["Cloud Deploy (Hackathon Prod)"]
        Users["Browsers / Phones (Guest QR, Host, KDS, Owner)"]
        Vercel["Vercel (Static React SPA)"]
        Render["Render / Railway (FastAPI + WS + CP-SAT + SimPy)"]
        ManagedPG["Managed PostgreSQL"]
        ManagedRD["Managed Redis"]

        Users -->|"HTTPS"| Vercel
        Users <-->|"REST + WSS"| Render
        Render <--> ManagedPG
        Render <--> ManagedRD
    end
```

---

## 11. Monorepo Structure

```text
dineyatra/
├── docker-compose.yml              # postgres, redis, backend, frontend
├── shared/
│   └── schemas.md                  # Agreed Hour-0 JSON & WS event contracts
├── frontend/                       # React + Vite + Tailwind + SVG + Recharts
│   ├── package.json                # Locked dependencies
│   └── src/
│       ├── routes/
│       │   ├── GuestPage.tsx       # QR menu, ETA, waiter call, WiFi, 1 game, rating
│       │   ├── HostPage.tsx        # SVG floor map, queue, 2+2 merge, no-show badge
│       │   ├── KdsPage.tsx         # New -> Cooking -> Ready board
│       │   ├── OwnerPage.tsx       # Load gauge, charts, alerts, Rush button
│       │   └── AdminPage.tsx       # V3 optional: Stall grid, FSSAI, delivery throttle
│       ├── components/             # FloorMapSVG, LoadGauge, EtaBadge, MiniGame
│       └── lib/                    # api.ts (REST), ws.ts (auto-reconnect WS client)
└── backend/                        # FastAPI + SQLAlchemy + OR-Tools + SimPy
    ├── requirements.txt            # Locked dependencies
    └── app/
        ├── main.py                 # FastAPI app, CORS, WS mount, lifespan
        ├── api/                    # REST routers (orders, tables, parties, feedback)
        ├── ws/                     # Connection manager + Redis Pub/Sub bridge
        ├── models/                 # SQLAlchemy ORM + Alembic migrations
        ├── schemas/                # Pydantic v2 contracts
        ├── services/               # order_svc, seating_svc, call_svc, reward_svc
        ├── engines/                # load_scorer.py, eta.py, cpsat_solver.py, noshow.py
        └── sim/                    # rush_sim.py (SimPy First-Fit vs CP-SAT)
```

---

## 12. 2-Person Hackathon Plan

Split cleanly into **Frontend & Demo UX** vs. **Backend, Realtime & Smarts** so both teammates work in parallel with zero Git merge conflicts.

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

### Ownership Matrix

| Area | **Person 1 — Frontend & Demo UX** | **Person 2 — Backend, Realtime & Smarts** |
|---|---|---|
| **Folders** | `frontend/src/*` | `backend/app/*`, `docker-compose.yml` |
| **Layers** | **L1** (Presentation) | **L2–L6** (API, WS, Services, Intelligence, DB, Redis, Docker) |
| **Must (Core Loop)** | `/host` (SVG floor map, 2+2 merge visual, queue, load gauge), `/kds` (`New -> Cooking -> Ready`), `/guest` (QR menu, order submit, live ETA), `lib/api.ts`, auto-reconnect `lib/ws.ts` | Docker Compose (`postgres`, `redis`, `backend`), seed data, FastAPI REST routers (`orders`, `tickets`, `tables`, `parties`), Redis Pub/Sub + WS hub, Kitchen Load Scorer, ETA calc, 2+2 merge rule |
| **Stretch (V2 Edge)** | `/owner` (Recharts Rush comparison, alert feed), waiter call, WiFi copy, 1 mini-game (pauses on `ticket.ready`), compliant rating screen | SimPy Rush endpoint (`First-Fit` vs `DineYatra`), OR-Tools CP-SAT upgrade, service call & capped reward APIs, compliant feedback API, Redis TTL no-show grace timer |
| **Deploy** | Vercel (SPA) | Render / Railway (FastAPI + PG + Redis) |

### 24-Hour Parallel Schedule

| Hours | Person 1 (Frontend) | Person 2 (Backend) |
|---|---|---|
| **0–2** | **Together:** lock `shared/schemas.md`, init monorepo, mock JSON | **Together:** lock `shared/schemas.md`, start Docker Compose (PG + Redis) |
| **2–8** | Build `/host`, `/kds`, `/guest` on **mock JSON** | Build DB models, seed script, `POST /orders`, `PATCH /tickets/{id}`, WS hub |
| **8–12** | Swap mocks for real REST + WS client (`api.ts`, `ws.ts`) | Build Kitchen Load Scorer, ETA calc, 2+2 merge logic + push events |
| **12–13** | **Sync Gate #1:** verify `QR -> KDS -> load -> 2+2 merge -> ETA` | **Sync Gate #1:** fix event payloads, race conditions, table locks |
| **13–18** | Build `/owner` chart, waiter call, WiFi copy, 1 mini-game | Build SimPy Rush (`POST /sim/rush`), optional CP-SAT upgrade, alerts |
| **18–20** | Polish mobile QR view, rating screen, connect Rush button | Add no-show grace logic, seed demo script, deploy backend |
| **20–24** | **Freeze:** deploy FE, phone test, backup video, rehearse | **Freeze:** load-test demo, lock deps, rehearse |

*(With **36 hours**, spend Hours 20–28 adding periodic CP-SAT re-planning every 30–60s, a LightGBM/scikit-learn model trained on simulated data, and polish before freezing at Hour 30.)*

### Cut Line (For 2 People)

- **Skip:** Stall editor (#12), FSSAI uploads (#13), delivery throttling (#15), payments/WhatsApp/forecasting/loyalty/auth (#16).
- **Order:** Rule-based 2+2 scoring **first**, then CP-SAT + SimPy Rush **after** Sync Gate #1 works end to end.

---

## 13. Pre-Presentation Checklist

- **Review gating:** Do **not** send only 4–5★ guests to Google (prohibited by Google's review policy). Show the Google link to **everyone**, and *also* alert managers on 1–3★.
- **ML data honesty:** State clearly that models run on **simulated data**.
- **Targets:** Keep the *"not measured results"* label and show what the SimPy simulator produces.
- **Typo:** Fix `"PRESENYTED BY"` on slide 1.
- **Layout:** Verify slide 9 headings and architecture labels on the presentation laptop to catch font-substitution overlap.

---

## 14. Security & Production Hardening

All security, privacy, reliability, and CI/CD controls currently implemented across `backend/`, `frontend/`, `hardening/`, `docker-compose.yml`, `render.yaml`, and `.github/`.

> [!NOTE]
> `AUTH_ENABLED` defaults to `false` for zero-friction local dev and `true` in staging/production (`render.yaml`, `hardening/env/.env.staging.example`).

### Defense-in-Depth Architecture

```mermaid
flowchart TB
    Client["Client (QR Phone / Host / KDS / Owner)"]
    Edge["Edge Layer (Vercel HSTS, X-Frame-Options, nosniff, Immutable Assets, No Sourcemaps)"]
    Guard["API Guard (TrustedHost, GZip, 256 KB Body Cap, Tight CORS, Proxy-Safe Rate Limit)"]
    Auth["Auth & WS Layer (X-API-Key RBAC, hmac.compare_digest, 30s Single-Use WS Tickets)"]
    Domain["Domain Layer (venue_id BOLA Checks, Idempotency-Key, Atomic Reward Lock, PII Deletion)"]
    Data["Data Layer (PostgreSQL RLS, SQLite WAL, Redis Auth via stdin, Reconnecting Pub/Sub)"]
    Ops["CI & Ops Layer (pytest, ruff, pip-audit, npm audit, gitleaks, pre-commit, Dependabot)"]

    Client --> Edge --> Guard --> Auth --> Domain --> Data
    Ops -.->|"Audits & Gates Every Push"| Guard
```

### Single-Use WebSocket Authentication Flow (No Keys in URLs)

```mermaid
sequenceDiagram
    actor Staff as Staff Tablet (/host, /kds, /owner)
    participant API as FastAPI (POST /ws/ticket)
    participant Store as Redis / KV (30s TTL)
    participant WS as WebSocket (/ws/{role})

    Staff->>API: POST /ws/ticket { role: "host" } (Header: X-API-Key)
    API->>API: Verify key via hmac.compare_digest + role check
    API->>Store: SET ws:ticket:{id} EX 30
    API-->>Staff: { ticket, expires_in_sec: 30 }

    Staff->>WS: Connect /ws/host?ticket={id}
    WS->>Store: Atomic GETDEL ws:ticket:{id}
    Store-->>WS: Valid & deleted (single-use)
    WS-->>Staff: Accepted (ping -> pong heartbeat)

    Staff--xWS: Replay same ?ticket={id} -> Rejected (1008)
    Staff--xWS: Raw ?token={api_key} -> Rejected (1008)
```

### Security Controls Matrix

| Layer | Control Implemented | Where | Status |
|---|---|---|---|
| **HTTP Headers** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `CSP`, prod `HSTS` | `backend/app/security.py`, `frontend/vercel.json` | ✅ Active |
| **Host & Payload Limits** | `TrustedHostMiddleware`, `BodySizeLimitMiddleware` (`413` > 256 KB), explicit CORS allow-list (`max_age=600`) | `backend/app/main.py`, `security.py` | ✅ Active |
| **RBAC & Timing Safety** | Role-scoped API keys (`host`, `kds`, `owner`, `admin`) checked via `hmac.compare_digest` | `backend/app/security.py` | ✅ Gated (`AUTH_ENABLED`) |
| **Client Secret Safety** | Removed build-time `VITE_API_KEY`; runtime-only `setSessionApiKey()` + `build.sourcemap: false` | `frontend/src/lib/api.ts`, `vite.config.ts` | ✅ Active |
| **WebSocket Hardening** | Removed `/ws/all` backdoor & bare `/ws/guest` cross-party leak; `guest:{party_id}` isolation; 30s single-use `?ticket=`; Origin check in prod; connection cap; `ping -> pong` | `backend/app/ws/hub.py`, `security.py`, `frontend/src/lib/ws.ts` | ✅ Active |
| **BOLA / IDOR Protection** | `venue_id` ownership verified on tickets, tables, service calls, rewards, and party deletion | `backend/app/services/*.py` | ✅ Active |
| **Row-Level Security (RLS)** | PostgreSQL RLS policies (`app.current_venue_id`) on tenant tables (`tables` joined via `zones`) | `migrations/..._postgres_rls_policies.py`, `hardening/rls/` | ✅ Ready (PG) |
| **Replay & Race Guards** | `Idempotency-Key` on `POST /orders`, per-party lock in `claim_reward`, worker leader locks (`lock:worker:*`) | `api/orders.py`, `guest_svc.py`, `automation.py` | ✅ Active |
| **Rate Limiting** | Proxy-aware sliding-window limiter (`X-Forwarded-For` only when `TRUST_PROXY_HEADERS=true`); Redis-backed when Redis active | `backend/app/observability.py` | ✅ Active |
| **SSRF & Webhook Safety** | `error_webhook_url` allows public `https://` only (blocks `http://`, `localhost`, loopback, link-local, RFC1918), no redirects, debounced, scrubbed | `backend/app/observability.py` | ✅ Active |
| **Error & Log Hygiene** | Global 500 JSON handler (no stack traces), `sanitize_text()` control-char stripping, log key redaction (`authorization`, `x-api-key`, `wifi_password`, `password`) | `main.py`, `security.py`, `observability.py` | ✅ Active |
| **Demo & WiFi Defaults** | `/demo/*` blocked (`403`) in production; `expose_wifi_password_public=False` default; no hardcoded `"yatra2026"` DB/seed default | `api/demo.py`, `config.py`, `entities.py`, `seed.py` | ✅ Active |
| **Privacy & Compliance** | Cookieless `POST /analytics/event`, `DELETE /parties/{id}/data` (anonymizes PII & deletes feedback/rewards/calls), `/privacy`, `/terms`, policy-compliant review routing | `api/venue.py`, `api/guest.py`, `frontend/src/routes/` | ✅ Active |
| **DB Resilience** | Render `postgres://` -> `postgresql+psycopg://` normalization, PG pooling (`pool_pre_ping`), SQLite `WAL` + `busy_timeout=5000`, Redis reconnect backoff | `config.py`, `database.py`, `ws/hub.py` | ✅ Active |
| **Container Hardening** | `python:3.14-slim`, non-root `appuser` (UID `10001`), `HEALTHCHECK`, `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges`, `127.0.0.1`-only DB/Redis ports, Redis `requirepass` via stdin + `REDISCLI_AUTH` | `backend/Dockerfile`, `docker-compose.yml` | ✅ Configured |
| **Probes, Errors & UX** | `GET /health`, `GET /readyz` (DB + Redis), `GET /metrics`, React `ErrorBoundary`, real `404` page, `robots.txt`, `sitemap.xml`, `llms.txt`, JSON-LD | `api/venue.py`, `frontend/` | ✅ Active |

### Automated CI Security Gates (`.github/workflows/backend-ci.yml`)

| Check / Tool | What It Catches | Trigger | Latest Result (`82e49c5`) |
|---|---|---|---|
| **`pytest`** (20 tests) | Regressions, RBAC 401/403/200, BOLA, WS leaks/tickets, SSRF, body cap, 500 JSON, reward race, data deletion | Push / PR | ✅ PASS (36s) |
| **`pip-audit`** | Known CVEs in locked Python dependencies (`requirements.txt`) | Push / PR | ✅ PASS (22s) |
| **`frontend-ci`** | Type errors, build breakage, high/critical npm CVEs (`npm audit --audit-level=high`) | Push / PR | ✅ PASS (12s) |
| **`ruff`** | Python lint bugs (`E`, `F`, `W` ignoring `E501`) | Push / PR | ✅ PASS (9s) |
| **`gitleaks`** | Committed secrets, tokens, private keys, and custom DineYatra key rules (`.gitleaks.toml`) | Push / PR | ✅ PASS (7s) |
| **Pre-commit** | Blocks secrets, private keys, and >500 KB files **before** `git push` | Local (`pre-commit install`) | ⚙️ Config ready |
| **Dependabot** | Weekly PRs for outdated/vulnerable `pip`, `npm`, and `github-actions` | Weekly | ✅ Active |

### Standalone `hardening/` Toolkit & Scripts

| File | Purpose |
|---|---|
| `hardening/README.md` | Security layer index & V4-deferred items |
| `hardening/SECURITY_AND_RUNBOOK.md` | Rollback, key rotation, uptime, spend caps, SSL, Slow-3G & accessibility checklists |
| `hardening/rls/postgres_rls_policies.sql` | Standalone idempotent PostgreSQL RLS SQL |
| `hardening/scripts/backup_restore_check.py` | SQLite backup + SHA-256 + restore check; Postgres `pg_dump` + `age` encryption templates |
| `hardening/scripts/eval_models.py` | CP-SAT, 5-seed SimPy, and `noshow_ml` ROC-AUC / Brier evals (`simulated: true`) |
| `hardening/scripts/smoke_test.py` | Live HTTP smoke test (`/health`, `/readyz`, `/venue/state`, `/menu`, headers, 404, `/metrics`) |
| `hardening/env/.env.staging.example` | Staging security env template |
| `hardening/ci/security-checklist.md` | OWASP & DineYatra threat/mitigation checklist |

### Manual Admin Steps (GitHub / Cloud Dashboard Only)

| Action | Where | Purpose |
|---|---|---|
| Enable branch protection on `main` | GitHub `Settings -> Branches` | Require PRs, all 5 CI checks, block force-pushes |
| Enable Secret Scanning & Push Protection | GitHub `Settings -> Code security and analysis` | Reject leaked credentials before commit hits remote |
| Install local pre-commit hook | Local dev: `pip install pre-commit && pre-commit install` | Catch secrets before `git push` |
| Configure backup encryption & offsite storage | Cloud / cron running `age` or `gpg` | Protect PII in restorable backups at rest |
| Scrub query strings in access logs | Render / Nginx / CDN settings | Ensure even 30s `?ticket=` values never hit logs |
| Set cloud spend caps & billing alerts | Render / Vercel / DB dashboards | Prevent surprise bills or abuse spikes |
