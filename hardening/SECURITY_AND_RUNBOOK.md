# DineYatra Security & Operations Runbook

Operational procedures for staging and production deployments of DineYatra.

## 1. Deployment Rollback Runbook

### Trigger Criteria
Initiate rollback immediately if any of the following persist for > 2 minutes post-deploy:
- `GET /readyz` returns HTTP `503` or times out.
- `hardening/scripts/smoke_test.py --base-url <url>` fails any check.
- Error rate (HTTP `5xx`) exceeds 2% or `ERROR_WEBHOOK_URL` fires sustained alerts.
- WebSocket disconnect storms or KDS ticket state desync reported by floor staff.

### Backend Rollback (Render)
1. Open the Render Dashboard -> DineYatra backend service -> **Events / Deploys**.
2. Locate the last known-good deploy SHA (recorded in CI release notes) and click **Rollback to this deploy**.
3. If a database migration was applied:
   - First verify whether the migration is backward-compatible (additive columns/policies).
   - For destructive schema issues, restore from the pre-deploy `pg_dump` snapshot (see [backup_restore_check.py](file:///d:/Projects/restraunt%20demo/hardening/scripts/backup_restore_check.py)) into a staging DB to confirm integrity before promoting.
   - To roll back an Alembic revision safely (only if reversible):
     ```powershell
     alembic downgrade -1
     ```
4. Re-run smoke tests:
   ```powershell
   .\backend\.venv\Scripts\python.exe .\hardening\scripts\smoke_test.py --base-url https://<your-api-domain>
   ```
5. Record incident timeline, root cause, and failing commit SHA in the team incident log.

### Frontend Rollback (Vercel)
1. Open Vercel Dashboard -> DineYatra frontend project -> **Deployments**.
2. Select the previous healthy production deployment -> **Promote to Production** (instant edge rollback).
3. Verify `/`, `/privacy`, `/terms`, and an unknown route (`/does-not-exist` renders `NotFoundPage`) plus static asset headers (`Cache-Control: immutable`).

### Docker Compose Rollback (Self-Hosted)
```powershell
# Revert to previous image tag and recreate backend only
$env:APP_IMAGE_TAG = "<previous-git-sha>"
docker compose up -d --no-deps backend
.\backend\.venv\Scripts\python.exe .\hardening\scripts\smoke_test.py --base-url http://localhost:8000
```

---

## 2. API Key Rotation Steps

DineYatra enforces role-scoped API keys (`HOST_API_KEY`, `KDS_API_KEY`, `OWNER_API_KEY`, `ADMIN_API_KEY`) compared using constant-time `hmac.compare_digest` when `AUTH_ENABLED=true`.

> [!IMPORTANT]
> Rotate keys immediately on suspected leakage, staff offboarding, or every **90 days** on a scheduled cadence. Never commit keys to git or paste them into chat/tickets.

### Generating Strong Keys
Generate a unique 32-byte (256-bit) URL-safe key per role and per environment:
```powershell
.\backend\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
```

### Zero-Surprise Rotation Sequence
1. **Notify operators** (host stand, KDS tablets, owner dashboard) of the brief refresh window.
2. **Generate new key(s)** for the affected role(s) (`staging` and `production` must never share keys).
3. **Update backend secrets** in Render Environment (or `.env` on self-hosted hosts) and trigger a rolling redeploy.
4. **Confirm old key is rejected (`401`) and new key succeeds (`200`)**:
   ```powershell
   curl.exe -s -o NUL -w "%{http_code}\n" -H "X-API-Key: <OLD_KEY>" https://<api-domain>/metrics
   curl.exe -s -o NUL -w "%{http_code}\n" -H "X-API-Key: <NEW_KEY>" https://<api-domain>/metrics
   ```
5. **Update client configs** (enter new key on staff tablets via runtime `setSessionApiKey()` — **NEVER** put privileged keys in Vercel `VITE_*` build env vars, because Vite inlines `VITE_*` into public JS bundles).
6. **Re-run smoke test** and confirm WebSocket clients obtain a fresh single-use 30s ticket via `POST /ws/ticket` and reconnect using `?ticket=<ticket>` (never `?token=<raw_key>`).
7. **Destroy old key copies** from password manager history (archive audit timestamp only, not value).

### GitHub & Deployment Leak-Prevention Checklist (Admin Settings)
- **Branch protection on `main`:** `Settings → Branches` → require PRs, require all 5 CI checks (`pytest`, `ruff`, `pip-audit`, `gitleaks`, `frontend-ci`), block force-pushes.
- **Secret Scanning & Push Protection:** enable in `Settings → Code security and analysis` so secrets are rejected before hitting the repo.
- **Local pre-commit guard:** run `pip install pre-commit && pre-commit install` to block secrets locally via `.pre-commit-config.yaml` and `.gitleaks.toml`.
- **Backup encryption:** encrypt `.dump`/`.db` backups with `age` or `gpg` before uploading to object storage; store decryption keys separately from backups.
- **Access logs:** ensure Render/Nginx/CDN logs omit or redact query strings so even short-lived `?ticket=` values are scrubbed.

---

## 3. UptimeRobot / BetterStack Monitoring Setup

Monitor both liveness and readiness separately so shallow process health never masks a broken DB or Redis dependency.

| Check Name | Endpoint | Method | Interval | Expected Status | Alert Threshold |
|---|---|---|---|---|---|
| API Liveness | `https://<api-domain>/health` | `GET` | 60 s | `200` with `"status":"ok"` | 2 consecutive failures |
| API Readiness | `https://<api-domain>/readyz` | `GET` | 60 s | `200` (alerts on `503`) | 2 consecutive failures |
| Frontend Root | `https://<app-domain>/` | `GET` | 5 min | `200` containing `DineYatra` | 2 consecutive failures |
| TLS Expiry | `https://<api-domain>` & `<app-domain>` | TLS | Daily | Valid cert, > 14 days remaining | Warning at 14 days, critical at 7 |

### Configuration Steps
1. Create two HTTP(s) monitors in **UptimeRobot** or **BetterStack**.
2. Enable keyword matching on `/health` (`"status":"ok"`).
3. Do **not** point public monitors at `/metrics` once `AUTH_ENABLED=true` (it requires a privileged API key).
4. Configure alerting channels: email + Slack/Discord webhook (and SMS/on-call for production `/readyz` outages).
5. Wire backend `ERROR_WEBHOOK_URL` (Slack/Discord incoming webhook) for debounced unhandled `500` error alerts.
6. Optional: set `SENTRY_DSN` for exception grouping and latency traces (ensure PII scrubbing stays enabled).

---

## 4. Spend-Cap & Billing Alert Setup

Protect against runaway traffic, DDoS amplification, or accidental background worker loops.

- [ ] **Render**: Enable billing email notifications; review instance sizing (disable accidental autoscaling beyond intended cap); set disk auto-resize limits where applicable.
- [ ] **Vercel**: Configure Spend Management / usage alerts at **50%**, **80%**, and **100%** of monthly Hobby/Pro budget; consider pausing edge traffic if anomalous spike occurs.
- [ ] **Managed Postgres / Redis**: Set storage and connection alerts at **75%** capacity; verify `pool_size=5, max_overflow=10` matches plan connection limit.
- [ ] **Rate Limiting**: Confirm `RATE_LIMIT_PER_MIN` is enabled and Redis-backed in multi-worker deployments so abusive IPs are throttled at the edge/app.
- [ ] **Body Cap**: Confirm `MAX_REQUEST_BYTES=262144` (256 KiB) to prevent memory exhaustion on large POST bodies.
- [ ] **Future Paid APIs (LLM / SMS / Email — V4)**: Enforce provider-side hard monthly spend caps before adding API keys to production.

---

## 5. Custom Domain & SSL/TLS Checklist

- [ ] DNS records configured with minimal TTL (300 s) during cutover; raise to 3600 s once stable.
- [ ] Apex (`example.com`) and `www` or subdomain (`api.example.com`) both resolve and redirect cleanly to canonical HTTPS host.
- [ ] TLS 1.2+ enforced (TLS 1.0/1.1 disabled); HTTP redirects permanently (`301`/`308`) to HTTPS.
- [ ] HSTS header present on HTTPS responses: `Strict-Transport-Security: max-age=31536000; includeSubDomains`.
- [ ] `TRUSTED_HOSTS` on backend includes the exact API domain(s) (never `*` in production).
- [ ] `CORS_ORIGINS` on backend includes only the exact frontend HTTPS origin(s) (no wildcards, no `http://localhost` in production).
- [ ] `TRUST_PROXY_HEADERS=true` configured **only** behind a trusted reverse proxy (Render/Vercel/Cloudflare) that overwrites `X-Forwarded-For`.
- [ ] `frontend/index.html` canonical URL, Open Graph URL, `robots.txt`, and `sitemap.xml` updated to the final custom domain.
- [ ] SSL certificate auto-renewal verified via platform dashboard and monitored by UptimeRobot/BetterStack.

---

## 6. Mobile & Slow-3G Testing Checklist

Validate guest QR ordering and host/KDS workflows under constrained restaurant Wi-Fi and cellular links.

- [ ] Open Chrome DevTools -> **Network** -> **Slow 3G** preset + **Mobile** viewport (`390x844` iPhone, `360x800` Android).
- [ ] Cold load `/` and guest QR menu: verify meaningful content paints cleanly without blank screen or layout shift (check `GZip` + immutable `/assets/*` caching).
- [ ] Submit QR order under Slow 3G and double-tap Submit: confirm `Idempotency-Key` prevents duplicate orders/tickets.
- [ ] Toggle offline -> online in DevTools: verify WebSocket reconnects cleanly to `/ws/guest:{party_id}` and responds to `ping -> pong` heartbeats.
- [ ] Verify touch targets (buttons, stepper +/- controls, service call, feedback stars) are at least `44x44px` with comfortable spacing.
- [ ] Verify no horizontal overflow at `320px`, `360px`, `390px`, and `768px` widths.
- [ ] Confirm `GET /menu` returns `Cache-Control: public, max-age=30` so repeat menu opens stay instant.
- [ ] Verify error states show user-friendly retry messages and never raw stack traces or blank screens (`ErrorBoundary`).

---

## 7. Accessibility (A11y) Checklist

- [ ] **`aria-live` announcements**: Dynamic updates (order placed, ticket ready, waiter called, overload alert, form errors, toast notifications) announce via `aria-live="polite"` (or `assertive` only for urgent errors).
- [ ] **Keyboard focus**: Every interactive control (nav links, table actions, KDS status buttons, modal close, feedback rating stars) is reachable via `Tab`/`Shift+Tab`, operable via `Enter`/`Space`, and displays a visible `:focus-visible` ring.
- [ ] **Reduced motion**: Respect `@media (prefers-reduced-motion: reduce)` — disable or minimize pulse animations, transitions, and mini-game motion effects when enabled.
- [ ] **Semantic structure**: Proper heading hierarchy (`h1` -> `h2` -> `h3`), `<main>`/`<nav>`/`<footer>` landmarks, `<button>` for actions (not clickable `<div>`), and explicit `<label>`/`aria-label` on form controls.
- [ ] **Color contrast**: Text and badges meet WCAG AA contrast (4.5:1 normal text, 3:1 large text); status is never conveyed by color alone (pair color with text/icons like `FREE`, `OCCUPIED`, `OVERLOAD`).
- [ ] **Images & SVG**: Decorative icons use `aria-hidden="true"`; informative graphics/favicon have descriptive titles/alt text.
- [ ] **Modal/Drawer handling**: Escape closes overlays; focus returns to triggering element after close.
