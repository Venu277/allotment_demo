# DineYatra (`allotment_demo`)

> **Hero focus:** **Kitchen-aware table seating** with live load scoring, 2+2 table merging, real-time ETA updates, and a SimPy dinner-rush benchmark against first-fit seating.

Nothing is implemented yet — this repository currently contains the architecture blueprint, feature plan, and 2-person hackathon division.

## Documentation

- **[System Layers & Architecture](docs/ARCHITECTURE.md)** — 6-layer breakdown, component diagram, 3-minute hero loop sequence diagram, WebSocket/Redis event contract, state machines, ER schema, optimization/simulation pipeline, and deployment topology.
- **[2-Person Execution Plan](docs/TWO_PERSON_PLAN.md)** — Frontend vs. Backend ownership matrix (zero merge conflicts), 24-hour parallel schedule, 36-hour stretch notes, cut line, and pre-presentation fixes.

## Core Demo Loop (3 Minutes)

1. Scan QR → guest places an order (`/guest`)
2. Order appears on the kitchen board (`/kds`)
3. Kitchen load gauge rises live (`/host`, `/owner`)
4. A party of 4 arrives → adjacent 2+2 tables merge automatically (`/host`)
5. Guest ETA range updates in real time (`/guest`)
6. Click **Rush** → SimPy compares **DineYatra** against **First-Fit** seating (`/owner`)

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS, SVG floor map, Recharts (one SPA: `/guest`, `/host`, `/kds`, `/owner`)
- **Backend:** Python, FastAPI, WebSockets, Pydantic v2, SQLAlchemy 2.x
- **Data & Realtime:** PostgreSQL (permanent records) + Redis (live state & Pub/Sub event bus)
- **Optimization & ML:** Google OR-Tools CP-SAT, LightGBM / scikit-learn, SimPy
- **Deployment:** Docker Compose locally; Vercel (frontend) + Render or Railway (backend)

## Version Roadmap

| Version | Scope | Done When |
|---|---|---|
| **V0: Clickable mock** | Screens with fake data | Story can be clicked through |
| **V1: Core loop** | Features 1–6 | A QR order changes kitchen load and ETA live |
| **V2: Smart layer** | Features 7–11, 14, CP-SAT re-planning | You can compare DineYatra vs. first-fit seating |
| **V3: Venue admin** | Features 12, 13, 15 | An admin can place a stall and see its score |
| **V4: Production** | Feature 16, logins, multi-branch | A real venue can pilot it |
