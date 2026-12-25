# DineYatra Security & Hardening Toolkit

This directory is the self-contained operational, security, verification, and audit toolkit for the DineYatra production hardening pass.

> [!NOTE]
> All artifacts in `hardening/` are standalone and safe to run against local, staging, or CI environments without mutating production data.

## Toolkit Index

| Path | Purpose | Primary Layer(s) |
|---|---|---|
| [README.md](file:///d:/Projects/restraunt%20demo/hardening/README.md) | Index mapping every audit layer to repo controls and scripts | All |
| [SECURITY_AND_RUNBOOK.md](file:///d:/Projects/restraunt%20demo/hardening/SECURITY_AND_RUNBOOK.md) | Rollback runbook, key rotation, uptime monitoring, spend caps, SSL, Slow-3G & accessibility checklists | Ops, Reliability, Performance, A11y |
| [rls/postgres_rls_policies.sql](file:///d:/Projects/restraunt%20demo/hardening/rls/postgres_rls_policies.sql) | Idempotent PostgreSQL Row-Level Security policies for tenant tables | RLS, Multi-Tenancy |
| [scripts/backup_restore_check.py](file:///d:/Projects/restraunt%20demo/hardening/scripts/backup_restore_check.py) | SQLite backup/SHA-256/restore/row-count verifier + `pg_dump`/`pg_restore` command template | Backups, DR |
| [scripts/eval_models.py](file:///d:/Projects/restraunt%20demo/hardening/scripts/eval_models.py) | Evaluates OR-Tools CP-SAT, SimPy multi-seed stability (5 seeds), and `noshow_ml` ROC-AUC & Brier score | Evals, ML/OR Integrity |
| [scripts/smoke_test.py](file:///d:/Projects/restraunt%20demo/hardening/scripts/smoke_test.py) | Post-deploy HTTP smoke test (`/health`, `/readyz`, `/venue/state`, `/menu`, headers, 404, `/metrics`) | Edge Cases, Error Handling, CI/CD |
| [env/.env.staging.example](file:///d:/Projects/restraunt%20demo/hardening/env/.env.staging.example) | Hardened staging environment variable template | Security, Config |
| [ci/security-checklist.md](file:///d:/Projects/restraunt%20demo/hardening/ci/security-checklist.md) | OWASP & DineYatra-specific threat model and mitigation checklist | Security, Supply Chain, CI/CD |

## Production Audit Layer Matrix

| Audit Layer | Status | Primary Controls & Evidence |
|---|---|---|
| **Security** | Implemented | API key RBAC (`host`, `kds`, `owner`, `admin`) with `hmac.compare_digest`, security headers, CSP, body size cap (256 KiB), CORS tightening, TrustedHost, `sanitize_text`, production lock on `/demo/*` and docs. See [ci/security-checklist.md](file:///d:/Projects/restraunt%20demo/hardening/ci/security-checklist.md). |
| **Row-Level Security (RLS)** | Implemented | Idempotent PostgreSQL RLS SQL in [rls/postgres_rls_policies.sql](file:///d:/Projects/restraunt%20demo/hardening/rls/postgres_rls_policies.sql) plus PostgreSQL-guarded Alembic migration (`3a1b2c3d4e5f`). |
| **Performance** | Implemented | `GZipMiddleware` (min 1024 B), `Cache-Control: public, max-age=30` on `GET /menu`, immutable caching for `/assets/*`, SQLite WAL mode + `busy_timeout=5000`, Postgres connection pooling (`pool_pre_ping`, `pool_size=5`, `max_overflow=10`). |
| **Scalability** | Implemented | Redis pub/sub reconnect loop with exponential backoff, Redis-backed rate limiting, `flush_namespace` for multi-instance cache clearing, leader locks (`lock:worker:replan`, `lock:worker:grace`) on background workers, WS connection cap (`max_ws_connections`). |
| **Edge Cases** | Implemented | `Idempotency-Key` on QR `POST /orders`, per-party lock in `claim_reward` to prevent double-claim races, `postgres://` / `postgresql://` -> `postgresql+psycopg://` URL normalization, `ping -> pong` WS heartbeat, cross-venue BOLA checks. |
| **Error Handling** | Implemented | Global FastAPI exception handler returning JSON `500` with `request_id` (no tracebacks), React `ErrorBoundary` fallback UI with Reload button, real 404 route (`NotFoundPage`), `GET /readyz` returning `503` when DB/Redis unhealthy. |
| **SEO / AEO** | Implemented | `robots.txt`, `sitemap.xml`, `llms.txt`, lightweight `favicon.svg`, Open Graph + Twitter cards, canonical link placeholder, and `SoftwareApplication` JSON-LD in `frontend/index.html`. |
| **Privacy / Terms** | Implemented | `/privacy` (zero tracking cookies, localStorage-only, right-to-delete notice) and `/terms` routes, plus `DELETE /parties/{party_id}/data` anonymizing party name and deleting linked feedback, rewards, and service calls. |
| **Analytics** | Implemented | Cookieless funnel counter endpoint `POST /analytics/event` incrementing aggregate `metrics` without PII or third-party trackers. |
| **Logging & Alerting** | Implemented | Structured request logs with sensitive field/header redaction (`authorization`, `x-api-key`, `wifi_password`, `password`), proxy-safe client IP resolution, optional Sentry DSN hook, and debounced `ERROR_WEBHOOK_URL` alerts. |
| **Backups & DR** | Ready / Runnable | Automated integrity verification via [scripts/backup_restore_check.py](file:///d:/Projects/restraunt%20demo/hardening/scripts/backup_restore_check.py) plus `pg_dump`/`pg_restore` template for Postgres. |
| **Model & Engine Evals** | Ready / Runnable | Synthetic benchmarks & quality gates via [scripts/eval_models.py](file:///d:/Projects/restraunt%20demo/hardening/scripts/eval_models.py) covering CP-SAT, SimPy (5 seeds), and `noshow_ml` ROC-AUC/Brier score. |
| **CI/CD** | Implemented | GitHub Actions workflow running `pytest -v`, `ruff`, `pip-audit`, `gitleaks`, and frontend `typecheck` / `build` / `npm audit --audit-level=high`. Non-root Python 3.14 Docker image with `HEALTHCHECK`. |
| **V4-Deferred Items** | Tracked | See [V4-Deferred Items](#v4-deferred-items) below. |

## Quickstart Commands

Run from `d:\Projects\restraunt demo`:

```powershell
# 1. Verify backup & restore integrity (creates and cleans up temp SQLite DBs)
.\backend\.venv\Scripts\python.exe .\hardening\scripts\backup_restore_check.py

# 2. Evaluate OR-Tools CP-SAT, SimPy (5 seeds), and noshow_ml (marked simulated=true)
.\backend\.venv\Scripts\python.exe .\hardening\scripts\eval_models.py

# 3. Run post-deploy HTTP smoke tests against local or staging
.\backend\.venv\Scripts\python.exe .\hardening\scripts\smoke_test.py --base-url http://localhost:8000
```

> [!TIP]
> Pass `--db-path .\backend\dineyatra.db` to `backup_restore_check.py` only when performing a read-only backup verification against an existing SQLite file; the script never modifies the source database.

## V4-Deferred Items

The following items depend on future V4 features (email delivery, user accounts, LLM assistants, and paid cloud billing enforcement) and are intentionally tracked rather than implemented prematurely:

| Deferred Item | Trigger / Scope | Required Controls Before Launch |
|---|---|---|
| **Email SPF / DKIM / DMARC** | Outbound transactional emails (reservation confirmations, receipts, manager alerts) | Publish strict SPF (`~all` -> `-all`), 2048-bit DKIM selector rotation, and DMARC (`p=none` monitoring -> `p=quarantine` -> `p=reject` with `rua=` reporting). |
| **Password Reset & Account Recovery** | Multi-tenant staff/owner login replacing static API keys | Single-use cryptographically random reset tokens (SHA-256 hashed at rest, 15–30 min TTL), uniform responses (no email enumeration), per-IP & per-account rate limits, session revocation on reset. |
| **LLM Prompt Injection Defenses** | Any AI copilot, menu chat, or automated review-response feature | Separate system/data channels, treat guest comments & menu notes as untrusted input, strict output schema validation, zero tool-call execution from untrusted text, PII scrubbing before provider calls, and eval red-team suites. |
| **Cloud & API Spend Caps** | Production Render/Vercel/Postgres/Redis + third-party APIs | Hard platform billing caps (where supported), tiered budget alerts (50% / 80% / 100%), per-key quotas, automated alert webhook routing, and runbook kill-switches (see [SECURITY_AND_RUNBOOK.md](file:///d:/Projects/restraunt%20demo/hardening/SECURITY_AND_RUNBOOK.md#spend-cap--billing-alert-setup)). |
