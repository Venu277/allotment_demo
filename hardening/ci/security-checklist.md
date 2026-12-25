# DineYatra Security & OWASP Threat Mitigation Checklist

Maps concrete OWASP API / Web threats and DineYatra-specific attack surfaces to implemented mitigations and verification checks.

## Threat & Mitigation Matrix

| # | Threat / Finding | OWASP Category | DineYatra Risk | Mitigation Implemented | Status |
|---|---|---|---|---|---|
| 1 | **BOLA / IDOR (cross-venue mutation)** | API1:2023 Broken Object Level Auth | A caller in venue A mutates tickets, tables, service calls, or rewards belonging to venue B by guessing UUIDs. | Enforce `venue_id` ownership checks on `update_ticket_status`, `release_table`, `mark_table_clean`, `resolve_service_call`, and `claim_reward`; pair with PostgreSQL RLS ([postgres_rls_policies.sql](file:///d:/Projects/restraunt%20demo/hardening/rls/postgres_rls_policies.sql)). | Mitigated |
| 2 | **WebSocket `/ws/all` eavesdropping** | API2:2023 / API3:2023 | Hidden `role == "all"` fan-out allowed any client to subscribe to all venue, kitchen, and guest events. | Removed `all` backdoor in `hub._fanout`; `validate_ws_connection` allow-lists only `host`, `kds`, `owner`, or `guest:{party_id}`, plus `Origin` check in production and `?token=` check when `AUTH_ENABLED=true`. | Mitigated |
| 3 | **Bare `/ws/guest` cross-party leak** | API1:2023 / A01:2021 | Subscribing to bare `/ws/guest` leaked ticket/order/status events belonging to other dining parties. | Disallowed bare `guest` in `validate_ws_connection` and removed generic `"guest"` from `_target_roles`; party events route exclusively to `guest:{party_id}`. | Mitigated |
| 4 | **Reward double-claim race** | API6:2023 Unrestricted Business Flow | Concurrent `POST /rewards/claim` requests for the same party bypass `MAX_REWARD_PER_PARTY` cap. | Per-party lock inside `claim_reward` serializes concurrent claims per party before checking totals and inserting reward rows. | Mitigated |
| 5 | **QR order replay / double-submit** | API6:2023 / Network Reliability | Guests tapping Submit twice on Slow 3G (or replaying a captured request) create duplicate kitchen tickets. | Frontend attaches `Idempotency-Key: crypto.randomUUID()` on `createOrder`; backend checks idempotency key/deduplication window. | Mitigated |
| 6 | **Timing attack on API keys** | A02:2021 Cryptographic Failures | Naive `==` string comparisons on `X-API-Key` leak secret prefix bytes via response latency. | `require_role` validates `X-API-Key` using constant-time `hmac.compare_digest` against role keys (`host`, `kds`, `owner`, `admin`). | Mitigated |
| 7 | **Log & webhook injection** | A03:2021 Injection / A09:2021 Logging | Control characters (`\r`, `\n`, `\x00-\x1f`) in guest `name`, `comment`, or `reason` forge log entries or corrupt downstream dashboards. | `sanitize_text()` strips ASCII control characters (`\x00-\x1f`, `\x7f`); structured logger redacts `authorization`, `x-api-key`, `wifi_password`, and `password`. | Mitigated |
| 8 | **WiFi password disclosure** | API3:2023 Excessive Data Exposure | Public `GET /venue/state` returned `wifi_password` to unauthenticated internet visitors. | Controlled via `EXPOSE_WIFI_PASSWORD_PUBLIC=false` in staging & production (returns `null` publicly while allowing dev mode to keep local tests passing). | Mitigated |
| 9 | **Permissive CORS & missing host check** | A05:2021 Security Misconfiguration | `allow_methods=["*"]`, `allow_headers=["*"]`, or wildcard `Host` allows CSRF/origin abuse and host-header poisoning. | Explicit `CORSMiddleware` methods/headers + `max_age=600`, `TrustedHostMiddleware` when `TRUSTED_HOSTS != "*"`, strict security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, CSP, HSTS in prod), and `/docs` disabled in prod. | Mitigated |
| 10 | **Destructive demo routes exposed in prod** | A05:2021 / API4:2023 | Publicly calling `POST /demo/reset` or `POST /demo/seed-rush` wipes venue state or spikes CPU. | Both routes return `403` when `APP_ENV=production`; `flush_namespace()` cleanly scopes resets to `venue.code`. | Mitigated |
| 11 | **Request flooding & body DoS** | API4:2023 Unrestricted Resource Consumption | Oversized payloads, spoofed `X-Forwarded-For`, or unbounded WS sockets exhaust memory/CPU. | `BodySizeLimitMiddleware` enforces `262144` B (`413`), `max_ws_connections=200`, Redis-backed rate limiting with proxy-safe `get_client_ip`, and `GZipMiddleware`. | Mitigated |
| 12 | **Container runs as root / exposed DB ports** | A05:2021 Security Misconfiguration | Compromised app process gains root inside container; Compose binds Postgres/Redis to `0.0.0.0`. | Dockerfile runs Python 3.14-slim as non-root `appuser` (UID `10001`) with `HEALTHCHECK`; Compose binds DB/Redis to `127.0.0.1`, drops Linux caps (`cap_drop: [ALL]`), enables `no-new-privileges`, `read_only: true`, and requires Redis/Postgres passwords. | Mitigated |
| 13 | **Supply-chain & leaked secrets** | A06:2021 Vulnerable Components | Unpatched Python/JS CVEs or accidentally committed keys reach production. | CI gates run `ruff`, `pip-audit -r backend/requirements.txt`, `gitleaks/gitleaks-action@v2`, `npm audit --audit-level=high`, `npm run typecheck`, and `npm run build`. | Mitigated |
| 14 | **Stack trace & PII leaks on errors/privacy** | A04:2021 / Privacy Compliance | Unhandled errors leak internals; no self-service guest data erasure flow. | Global exception handler returns clean `500` JSON with `request_id`; React `ErrorBoundary` hides stack traces; `DELETE /parties/{id}/data` anonymizes name and removes linked feedback/rewards/service calls; `/privacy` documents zero tracking cookies. | Mitigated |

## Pre-Release Verification Gate

Before tagging a staging or production release, verify:

1. `backend/.venv/Scripts/pytest.exe -v` passes (including `test_security_hardening.py`).
2. `frontend`: `npm run typecheck`, `npm run build`, and `npm audit --audit-level=high` pass.
3. CI `ruff`, `pip-audit`, and `gitleaks` jobs are green.
4. `hardening/scripts/backup_restore_check.py` returns `"status": "ok"`.
5. `hardening/scripts/smoke_test.py --base-url <target>` returns `"status": "pass"`.
6. Production env confirms `APP_ENV=production`, `AUTH_ENABLED=true`, `EXPOSE_WIFI_PASSWORD_PUBLIC=false`, `ENABLE_DOCS=false`, and explicit `CORS_ORIGINS` / `TRUSTED_HOSTS`.
