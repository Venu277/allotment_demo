# DineYatra Shared API & WebSocket Contract (Person 1 <-> Person 2)

Base URL (local): `http://localhost:8000`
WebSocket URL (local): `ws://localhost:8000/ws/{role}` where `role` is one of:
- `host`
- `kds`
- `owner`
- `guest:{party_id}` (or `guest` for all guest updates)

## REST Endpoints

### Core Loop (Must — Sync Gate #1)
| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Health status + active `db` and `bus` backends (`memory` / `redis`) |
| `GET` | `/venue/state` | Full initial snapshot: venue, tables, merges, stations, load, active tickets, parties, alerts |
| `GET` | `/menu` | Menu items with station mapping & prep time |
| `POST` | `/orders` | Guest places QR order -> splits into station tickets (`NEW`) -> emits `ticket.created`, `load.updated`, `eta.updated` |
| `GET` | `/tickets` | List tickets (optional `?status=NEW\|COOKING\|READY\|SERVED`) |
| `PATCH` | `/tickets/{ticket_id}/status` | Move ticket `NEW -> COOKING -> READY -> SERVED` (or `CANCELLED`) -> emits `ticket.status_changed` (and `ticket.ready`) + recalcs load/ETA |
| `GET` | `/parties` | List parties |
| `POST` | `/parties` | Add waiting party (`name`, `size`, `needs_wheelchair`, `prefers_quiet`, `is_reservation`) |
| `POST` | `/parties/{party_id}/seat` | Assign best table or adjacent 2+2 pair -> emits `floor.updated`, `table.merged` (if merged), `party.seated`, `eta.updated` |
| `POST` | `/tables/{table_id}/release` | Release occupied/merged table(s) back to `FREE` (splits merge group) -> emits `floor.updated` |

### V2 Smart Layer (Included in Backend)
| Method | Path | Purpose |
|---|---|---|
| `POST` | `/optimize/replan` | Runs OR-Tools CP-SAT across all `WAITING` parties jointly |
| `POST` | `/sim/rush` | Runs SimPy dinner rush comparing `First-Fit` vs `DineYatra` (tagged `"simulated": true`) |
| `POST` | `/service-calls` | Waiter call button -> emits `waiter.called` |
| `POST` | `/feedback` | Saves 1–5★ rating; **always** returns `google_review_url` (no review gating); alerts manager on 1–3★ |
| `POST` | `/rewards/claim` | Capped mini-game reward per party (`MAX_REWARD_PER_PARTY`) |

## Unified WebSocket Event Envelope

```json
{
  "event": "load.updated",
  "version": "1",
  "ts": "2026-12-26T19:30:00Z",
  "venue_id": "v_demo",
  "payload": {}
}
```

### Event Types
- `order.created`
- `ticket.created`
- `ticket.status_changed`
- `ticket.ready` *(frontend pauses guest mini-game)*
- `load.updated`
- `eta.updated`
- `floor.updated`
- `table.merged`
- `table.split`
- `party.seated`
- `waiter.called`
- `review.low_rating`
- `overload.alert`
- `sim.completed`
