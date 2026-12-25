# DineYatra Backend (Person 2)

FastAPI + SQLAlchemy 2.x + Alembic + WebSockets + Redis Pub/Sub (in-memory fallback) + OR-Tools CP-SAT + scikit-learn no-show ML + SimPy multi-seed Rush Simulator.

## Run Locally (No Docker Needed)

Uses SQLite (`dineyatra.db`) and an in-memory WebSocket event bus automatically when `REDIS_URL` is empty.

```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8080
```

- OpenAPI docs: `http://localhost:8080/docs`
- Health check: `http://localhost:8080/health`
- Metrics: `http://localhost:8080/metrics`
- WebSocket: `ws://localhost:8080/ws/{role}` (`host`, `kds`, `owner`, `guest`, `guest:{party_id}`)

## Key Endpoints Added in v0.2

- **Demo helpers:** `POST /demo/reset`, `POST /demo/seed-rush`
- **Autonomous workers:** `GET /optimize/auto`, `POST /optimize/auto`, `POST /reservations/sweep`
- **Cleaning state machine:** `POST /tables/{id}/release?require_cleaning=true`, `POST /tables/{id}/mark-clean`
- **Service calls:** `GET /service-calls?resolved=false`, `POST /service-calls`, `PATCH /service-calls/{id}/resolve`
- **ML & Simulation:** `GET /ml/noshow/status`, `POST /sim/rush` (`runs` up to `20` for multi-seed averages)
- **Production hardening:** `Idempotency-Key` header on `POST /orders`, per-IP sliding-window rate limits, `X-Request-ID` JSON logs, `GET /metrics`, Alembic (`migrations/`), `render.yaml`, `.github/workflows/backend-ci.yml`

## Run With Docker Compose (PostgreSQL + Redis)

```bash
docker compose up --build
```

## Database Migrations (Alembic)

```powershell
cd backend
.\.venv\Scripts\alembic.exe upgrade head
```

## Run Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```
