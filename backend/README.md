# DineYatra Backend (Person 2)

FastAPI + SQLAlchemy 2.x + WebSockets + Redis Pub/Sub (with automatic in-memory fallback) + OR-Tools CP-SAT + SimPy Rush Simulator.

## Run Locally (No Docker Needed)

Uses SQLite (`dineyatra.db`) and an in-memory WebSocket event bus automatically when `REDIS_URL` is empty.

```powershell
cd backend
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

- OpenAPI docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`
- WebSocket: `ws://localhost:8000/ws/{role}` (`host`, `kds`, `owner`, `guest`, `guest:{party_id}`)

## Run With Docker Compose (PostgreSQL + Redis)

From the repo root:

```bash
docker compose up --build
```

> Note: add `psycopg[binary]` to `requirements.txt` before building the Docker PostgreSQL image if needed by your base image.

## Run Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```
