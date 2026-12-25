# DineYatra Backend (Person 2)

FastAPI + SQLAlchemy 2.x + Alembic + WebSockets + Redis Pub/Sub (automatic in-memory fallback) + OR-Tools CP-SAT + scikit-learn no-show ML + SimPy multi-seed Rush Simulator.

> [!NOTE]
> Uses **SQLite (WAL mode)** and an **in-memory EventHub** automatically when `REDIS_URL` is empty — zero Docker required for local dev. In staging/production, set `DATABASE_URL` (normalizes `postgres://` / `postgresql://` -> `postgresql+psycopg://`), `REDIS_URL`, `AUTH_ENABLED=true`, and role API keys.

---

## 1. Backend Security & Request Pipeline

```mermaid
flowchart TB
    Req["HTTP / WebSocket Request"]
    Host["TrustedHostMiddleware (prod)"]
    Hdr["SecurityHeadersMiddleware (nosniff, DENY, CSP, prod HSTS)"]
    CORS["Tight CORS Allow-List (explicit methods/headers, max_age=600)"]
    Cap["BodySizeLimitMiddleware (413 > 256 KB)"]
    Log["RequestLogMiddleware (X-Request-ID, redacted JSON logs, metrics)"]
    Gz["GZipMiddleware (>= 1 KB)"]
    Auth["require_role (hmac.compare_digest) / validate_ws_connection (single-use ticket)"]
    Limit["Proxy-Safe Sliding-Window Rate Limiter (Redis / memory)"]
    Svc["Domain Services (venue_id BOLA checks, Idempotency-Key, atomic reward lock)"]
    Err["Global 500 JSON Handler (no stack trace + SSRF-safe HTTPS webhook)"]
    DB["PostgreSQL (+ RLS) / SQLite WAL"]
    Bus["Redis Pub/Sub (+ reconnect backoff) / In-Memory Bus"]

    Req --> Host --> Hdr --> CORS --> Cap --> Log --> Gz --> Auth --> Limit --> Svc
    Svc --> DB
    Svc --> Bus
    Log -.->|"Unhandled Exception"| Err
```

### Single-Use WebSocket Ticket Flow

```mermaid
sequenceDiagram
    actor C as Staff Client (/host, /kds, /owner)
    participant API as POST /ws/ticket
    participant KV as Redis / KV (30s TTL)
    participant WS as WS /ws/{role}

    C->>API: { role } + Header: X-API-Key
    API->>API: Constant-time role key check (hmac.compare_digest)
    API->>KV: SET ws:ticket:{id} EX 30
    API-->>C: { ticket, expires_in_sec: 30 }

    C->>WS: Connect /ws/{role}?ticket={id}
    WS->>KV: Atomic GETDEL ws:ticket:{id}
    KV-->>WS: Valid & deleted
    WS-->>C: Accepted (ping -> pong heartbeat)

    C--xWS: Replay ticket / raw ?token= -> Closed (1008)
```

---

## 2. Run Locally (No Docker Needed)

```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8080
```

- OpenAPI docs: `http://localhost:8080/docs` *(disabled when `APP_ENV=production` and `ENABLE_DOCS=false`)*
- Liveness: `http://localhost:8080/health`
- Readiness (DB + Redis): `http://localhost:8080/readyz`
- Metrics: `http://localhost:8080/metrics`
- WebSocket: `ws://localhost:8080/ws/{role}` — allowed roles: `host`, `kds`, `owner`, `guest:{party_id}` *(bare `guest` and `all` are rejected)*

*(If port `8080` is occupied, use `--port 8000`, `8001`, or `9000`.)*

---

## 3. REST API Endpoints

| Method | Path | Auth Role (`AUTH_ENABLED=true`) | Protections | Purpose |
|---|---|---|---|---|
| `GET` | `/health` | Public | — | Liveness check + active `db` / `bus` mode |
| `GET` | `/readyz` | Public | — | Readiness probe (`SELECT 1` + Redis ping; `503` if down) |
| `GET` | `/menu` | Public | `Cache-Control: max-age=30` | Menu items mapped to kitchen stations |
| `GET` | `/venue/state` | Public | Hides `wifi_password` by default | Venue snapshot (floor map, load, tickets, parties, alerts) |
| `GET` | `/metrics` | `owner`, `admin` | — | Counters, avg request & CP-SAT latency, WS client count |
| `POST` | `/ws/ticket` | Matches `role` | 30s TTL, single-use | Mints one-time WS ticket (no raw keys in URLs/logs) |
| `POST` | `/orders` | Public (QR) | Rate limit + `Idempotency-Key` | Creates order & splits into station tickets |
| `GET` | `/tickets` | `kds`, `host`, `owner`, `admin` | `venue_id` scoped | Lists kitchen tickets (optional `?status=`) |
| `PATCH` | `/tickets/{id}/status` | `kds`, `owner`, `admin` | BOLA check + transition guard | Moves ticket `NEW -> COOKING -> READY -> SERVED` |
| `GET` | `/parties` | `host`, `owner`, `admin` | `venue_id` scoped | Lists waiting & seated parties |
| `POST` | `/parties` | Public / Guest | Input sanitization | Adds party with preferences & synthetic no-show risk |
| `POST` | `/parties/{id}/seat` | `host`, `owner`, `admin` | Table lock + BOLA check | Seats party via `rule_2plus2` or `cpsat` |
| `DELETE` | `/parties/{id}/data` | Public / Guest | BOLA check | Anonymizes party PII & deletes linked feedback/rewards/calls |
| `POST` | `/tables/{id}/release` | `host`, `owner`, `admin` | BOLA check | Frees table(s) (`?require_cleaning=true` -> `CLEANING`) |
| `POST` | `/tables/{id}/mark-clean` | `host`, `owner`, `admin` | BOLA check | Transitions `CLEANING -> FREE` |
| `POST` | `/optimize/replan` | `host`, `owner`, `admin` | CP-SAT explainability | Jointly assigns all `WAITING` parties |
| `GET` / `POST` | `/optimize/auto` | `owner`, `admin` | Leader lock | Status / toggle periodic auto CP-SAT worker |
| `POST` | `/reservations/sweep` | `host`, `owner`, `admin` | Leader lock | Expires overdue reservations -> `NO_SHOW` |
| `GET` | `/service-calls` | `host`, `owner`, `admin` | `venue_id` scoped | Lists service calls (optional `?resolved=false`) |
| `POST` | `/service-calls` | Public (QR) | Rate limit + sanitization | Waiter call button -> emits `waiter.called` |
| `PATCH` | `/service-calls/{id}/resolve` | `host`, `owner`, `admin` | BOLA check | Marks service call resolved |
| `POST` | `/feedback` | Public (QR) | No review gating | Always returns `google_review_url`; alerts manager on 1–3★ |
| `POST` | `/rewards/claim` | Public (QR) | Per-party atomic lock | Capped mini-game reward (`MAX_REWARD_PER_PARTY`) |
| `POST` | `/analytics/event` | Public | Cookieless, no PII | Increments funnel counter into `/metrics` |
| `POST` | `/sim/rush` | Public / Owner | Labeled `simulated: true` | SimPy `First-Fit` vs `DineYatra` (`runs`: 1–20 seeds) |
| `GET` | `/ml/noshow/status` | Public | Labeled `simulated: true` | scikit-learn `LogisticRegression` metadata |
| `POST` | `/demo/reset` | `admin` | Blocked (`403`) in `production` | Wipes & re-seeds venue + `flush_namespace()` |
| `POST` | `/demo/seed-rush` | `admin` | Blocked (`403`) in `production` | Injects 4 busy orders + 3 waiting parties |

---

## 4. Backend Security Summary

| Control | Implementation | Verified By |
|---|---|---|
| **Headers & CSP** | `nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `CSP`, prod `HSTS` | `test_security_headers_and_hsts_and_docs_toggle` |
| **Body Size Cap** | Rejects payloads > `262144` bytes with `413` | `test_body_size_limit_413` |
| **Safe 500 Errors** | Clean JSON `{ detail, request_id }`, zero stack traces | `test_global_500_json_without_traceback` |
| **RBAC & WS Tickets** | `hmac.compare_digest` + single-use 30s `?ticket=` (raw `?token=` rejected) | `test_auth_enabled_rbac_matrix` |
| **WS Channel Isolation** | Rejects `/ws/all` & bare `/ws/guest`; scopes party events to `guest:{party_id}`; `ping -> pong` | `test_ws_all_and_bare_guest_rejected_and_party_isolation` |
| **BOLA / IDOR Checks** | `venue_id` ownership verified on tickets, tables, calls, rewards, deletion | `test_bola_cross_venue_rejection` |
| **PostgreSQL RLS** | Migration `3a1b2c3d4e5f` enables RLS on tenant tables (`tables` via `zones`) | Alembic head + PG SQL |
| **Race & Replay Safety** | `Idempotency-Key` on orders, per-party lock on rewards, worker leader locks | `test_reward_double_claim_race_is_capped` |
| **SSRF Webhook Guard** | Public `https://` only, blocks localhost/loopback/RFC1918, no redirects | `test_webhook_ssrf_guard` |
| **Log & Input Hygiene** | Control-char stripping (`sanitize_text`), redacts secrets/passwords in logs | `test_helpers_sanitize_redact_client_ip_and_flush_namespace` |
| **Supply Chain & Secrets** | `pip-audit`, `ruff`, `gitleaks` (`.gitleaks.toml`), `.pre-commit-config.yaml`, Dependabot | GitHub Actions CI (`5/5 PASS`) |

---

## 5. Key Environment Variables (`app/config.py`)

| Variable | Default | Purpose |
|---|---|---|
| `APP_ENV` | `dev` | `dev` / `staging` / `production` (enables HSTS, prod blocks `/demo/*`, hides docs) |
| `DATABASE_URL` | `sqlite:///./dineyatra.db` | Auto-normalizes `postgres://` & `postgresql://` -> `postgresql+psycopg://` |
| `REDIS_URL` | `""` | Optional; empty uses in-memory EventHub & locks |
| `AUTH_ENABLED` | `false` | Enables `X-API-Key` RBAC & single-use WS tickets |
| `HOST_API_KEY` / `KDS_API_KEY` / `OWNER_API_KEY` / `ADMIN_API_KEY` | `""` | Role secrets (32-byte URL-safe tokens in staging/prod) |
| `TRUSTED_HOSTS` | `*` | Comma-separated allow-list for `TrustedHostMiddleware` |
| `TRUST_PROXY_HEADERS` | `false` | Trust `X-Forwarded-For` first hop for rate limiting (set `true` on Render) |
| `EXPOSE_WIFI_PASSWORD_PUBLIC` | `false` | Controls whether `/venue/state` exposes `wifi_password` |
| `DEMO_WIFI_PASSWORD` | `demo-guest-only` (dev) / `""` (prod) | Seeded venue WiFi password (never hardcoded in prod) |
| `ENABLE_DOCS` | `true` | Force-toggles `/docs` & `/redoc` (auto-disabled in prod unless `true`) |
| `ERROR_WEBHOOK_URL` | `""` | Optional public `https://` alert webhook (debounced, scrubbed) |
| `MAX_REQUEST_BYTES` | `262144` | Max HTTP body size (bytes) |
| `MAX_WS_CONNECTIONS` | `200` | Server-wide WebSocket connection cap |
| `RATE_LIMIT_PER_MIN` | `60` | Per-IP sliding-window limit on `POST /orders` & `POST /service-calls` |
| `ENABLE_BACKGROUND_WORKERS` | `true` | Enables auto CP-SAT & reservation grace-sweep loops |

---

## 6. Docker, Migrations, Tests & Scripts

```powershell
# Run full test suite (20 tests: core loop + security/RLS/BOLA/WS/SSRF)
cd backend
.\.venv\Scripts\pytest.exe -v

# Apply Alembic migrations
.\.venv\Scripts\alembic.exe upgrade head

# Run model evals (CP-SAT, 5-seed SimPy, noshow_ml ROC-AUC / Brier; simulated data)
.\.venv\Scripts\python.exe ..\hardening\scripts\eval_models.py

# Verify backup + SHA-256 + restore (SQLite locally; pass --pg-url for Postgres + age templates)
.\.venv\Scripts\python.exe ..\hardening\scripts\backup_restore_check.py

# Live HTTP smoke test against a running server
.\.venv\Scripts\python.exe ..\hardening\scripts\smoke_test.py --base-url http://localhost:8080

# Docker Compose (PostgreSQL + Redis w/ stdin requirepass + hardened non-root backend)
cd ..
docker compose up --build
```
