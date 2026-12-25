# DineYatra — Layers & System Architecture

> [!IMPORTANT]
> **Scope Lock:** **Kitchen-aware seating is the hero.** All architectural decisions optimize for the live closed loop:
> `QR Order -> Kitchen Load Rises -> Table Allotment / 2+2 Merge Adapts -> ETA Updates Live -> SimPy Rush Benchmark`.
> Venue admin features (stalls, FSSAI, delivery throttling) stay decoupled as optional V3 modules.

---

## 1. The 6 System Layers

| Layer | Name | Responsibilities | Tech Stack | Mapped Features |
|---|---|---|---|---|
| **L1** | **Presentation Layer** | Single SPA with role-based routes, live SVG floor map, KDS board, guest mobile QR ordering, game overlay, owner charts | React, Vite, Tailwind CSS, SVG, Recharts | #1, #2, #4, #5, #6, #7, #8, #9, #10, #11, #12–#15 |
| **L2** | **API & Realtime Layer** | REST endpoints, request/response validation, WebSocket connection manager, room-based broadcasting | FastAPI, WebSockets, Pydantic v2 | All REST actions + live push to routes |
| **L3** | **Domain Services Layer** | Order intake, table/party lifecycle, 2+2 merge validation, waiter calls, review routing (no gating), reward capping | Python services (modular monolith) | #3, #5, #6, #7, #8, #9, #10, #14 |
| **L4** | **Intelligence & Simulation Layer** | Kitchen load scoring, CP-SAT seating optimizer (30–60s re-plan), ETA calculator, no-show scoring (rules first, ML later), SimPy rush benchmark | OR-Tools CP-SAT, scikit-learn / LightGBM, SimPy | #2, #3, #4, #7, #11, #12 (V3) |
| **L5** | **Data & Event Bus Layer** | Permanent relational records, hot live state cache, Pub/Sub event bus decoupling writers from WS fan-out | PostgreSQL, SQLAlchemy 2.x, Redis | All persistence + realtime event fan-out |
| **L6** | **Infrastructure & Deployment** | Reproducible local stack and split cloud hosting | Docker Compose (local), Vercel (FE), Render / Railway (BE + DB + Redis) | All environments |

---

## 2. Layered Architecture Diagram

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

## 3. Core Hero Loop Sequence (3-Minute Demo Flow)

Traces every hop for: *"Scan QR -> order hits kitchen -> load rises -> party of 4 arrives -> 2+2 tables merge -> ETA updates -> Rush comparison."*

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

## 4. Realtime Event Bus & WebSocket Contract

Keep one unified event envelope so every frontend route and background worker shares the same schema:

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
| `events.tickets` | `ticket.created`, `ticket.status_changed`, `ticket.ready` | KDS / Order Service | Load Scorer, ETA Engine, Guest, KDS | Moves card across columns; pauses game on `ready` |
| `events.kitchen` | `load.updated` | Load Scorer | CP-SAT, Host, Owner, ETA Engine | Updates gauge & station bars |
| `events.floor` | `floor.updated`, `table.merged`, `table.split`, `party.seated` | Seating Service / CP-SAT | Host, Owner | Redraws SVG floor map live |
| `events.eta` | `eta.updated` | ETA Calculator | Guest, Host | Updates wait-time range badge |
| `events.alerts` | `waiter.called`, `review.low_rating`, `noshow.risk`, `overload.alert` | Guest / No-Show / Load | Host, Owner | Toast alert + alert feed entry |
| `events.sim` | `sim.progress`, `sim.completed` | SimPy Runner | Owner | Updates First-Fit vs CP-SAT comparison chart |

---

## 5. Core Domain State Machines

### Ticket Lifecycle (KDS — Feature #6)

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

### Table Lifecycle (Floor Map & 2+2 Merge — Features #1, #3)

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

### Party Lifecycle (Queue & No-Show — Features #3, #7)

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

## 6. Data Architecture (PostgreSQL + Redis)

> [!TIP]
> **Rule of thumb:** PostgreSQL stores facts you want to query later or audit; Redis stores ephemeral live state that changes every second.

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
| `lock:table:{table_id}` | String | 10s | Prevents double-assignment during concurrent clicks / CP-SAT writes |
| `throttle:delivery:{venue_id}` | String | Persistent | V3 flag to slow delivery intake above load threshold |

---

## 7. Intelligence, Optimization & Simulation Pipeline

> [!NOTE]
> **Presentation Honesty Check:** Because there is no historical venue data yet, the **SimPy simulator** generates synthetic dinner-rush traffic. Label ML/no-show predictions as **simulated data** and benchmark outputs as **simulation results**.

```mermaid
flowchart LR
    subgraph Inputs["Live Signals"]
        T["Open Tickets & Station Ages"]
        F["Floor Map, Adjacency & Prefs"]
        P["Waiting Parties & Grace Timers"]
    end

    subgraph Engine["Decision Engines (L4)"]
        Load["Kitchen Load Score (0-100, weighted by station bottleneck)"]
        Filter["Hard Filters (capacity, wheelchair, quiet, locked)"]
        Solver["OR-Tools CP-SAT (minimize wait + merge cost + overload penalty)"]
        ETA["ETA Calculator (queue wait + bottleneck prep time -> min..max)"]
    end

    subgraph SimLab["SimPy Rush Lab"]
        Gen["Synthetic Dinner Rush Generator (Poisson arrivals + group sizes)"]
        FF["Baseline: First-Fit Greedy"]
        DY["DineYatra: Load-Aware CP-SAT"]
        Cmp["Metrics Comparator (avg wait, P95, peak load, table utilization)"]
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

## 8. Deployment Topology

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

## 9. Monorepo Structure & Team Split

```text
dineyatra/
├── docker-compose.yml              # postgres, redis, backend, frontend
├── shared/
│   └── schemas.md                  # Agreed Day-0 JSON & WS event contracts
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

### 2-Person Split (Recommended: Zero Merge Conflicts)

| Owner | Stream | Primary Folders |
|---|---|---|
| **Person 1** | **Frontend & Demo UX** | `frontend/src/*` (`/guest`, `/host`, `/kds`, `/owner`, `FloorMapSVG`, `LoadGauge`, `MiniGame`) |
| **Person 2** | **Backend, Realtime & Smarts** | `backend/app/*`, `docker-compose.yml` (FastAPI, WS, PostgreSQL, Redis, Load/ETA, 2+2 rules / CP-SAT, SimPy Rush) |

### Original 4-Person Split (Plan B)

| Owner | Stream | Primary Folders |
|---|---|---|
| **Person 1** | Guest UX & Mini-Game | `frontend/src/routes/GuestPage.tsx`, `MiniGame`, QR flow |
| **Person 2** | Host, KDS & Owner Screens | `HostPage.tsx`, `KdsPage.tsx`, `OwnerPage.tsx`, `FloorMapSVG` |
| **Person 3** | API, WebSockets & Data | `backend/app/api`, `ws`, `models`, `services`, Docker Compose |
| **Person 4** | Optimization & Simulator | `backend/app/engines`, `backend/app/sim` |

---

## 10. Version Upgrade Overlay

| Version | Layers Active | New Components Turned On |
|---|---|---|
| **V0: Clickable mock** | L1 only | Static JSON mocks powering `/guest`, `/host`, `/kds` |
| **V1: Core loop** | L1–L5 (core) | PostgreSQL + Redis Pub/Sub + WS + Load Scorer + ETA + basic 2+2 rule merge |
| **V2: Smart layer** | L1–L5 (full) | CP-SAT periodic re-planner (30–60s), SimPy Rush benchmark, no-show rules/ML, preferences, game pause-on-ready, compliant review routing, Owner dashboard |
| **V3: Venue admin** | + `VenueSvc`, `/admin` | 2D stall editor, cuisine-diversity scorer, FSSAI uploads (object storage), delivery throttle flag |
| **V4: Production** | + Auth & external | JWT/RBAC, multi-branch tenant isolation, payments, WhatsApp notifications, real-data ML retraining |
