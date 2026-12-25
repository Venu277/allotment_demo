# DineYatra Frontend Schema Reference (Mirrors `shared/schemas.md`)

Aligned with Person 2's FastAPI + WebSocket contract on `origin/feat/backend-core`.

- **Base URL:** `VITE_API_URL` (default `http://localhost:8000`)
- **WebSocket:** `VITE_WS_URL` (default `ws://localhost:8000/ws/{role}`)
- **Roles:** `host`, `kds`, `owner`, `guest:{party_id}`, `guest`

## Core REST Endpoints
- `GET /health`
- `GET /venue/state`
- `GET /menu`
- `POST /orders`
- `GET /tickets`
- `PATCH /tickets/{ticket_id}/status`
- `GET /parties`
- `POST /parties`
- `POST /parties/{party_id}/seat`
- `POST /tables/{table_id}/release`
- `POST /optimize/replan`
- `POST /sim/rush`
- `POST /service-calls`
- `POST /feedback` *(always shows Google review link — policy compliant)*
- `POST /rewards/claim` *(capped per party)*

## Unified Event Envelope
```json
{
  "event": "load.updated",
  "version": "1",
  "ts": "2026-12-26T19:30:00Z",
  "venue_id": "v_demo",
  "payload": {}
}
```
