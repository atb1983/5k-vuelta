# 5K Verde — Deployment and operations runbook

5K Verde is served directly by `server/standalone.mjs` (Node 22.12.0):

- Pages: `/`
- API: `/api/5k-verde`
- Database: `5k-verde` in production, `5k-verde-dev` in local/dev (separate from Trip Dialed; override with `FIVEK_VERDE_MONGO_DB`)
- Collections: `fivek_verde_users`, `fivek_verde_events`, `fivek_verde_audit_logs`, `fivek_verde_rate_limits` (only with shared limiter store)
- Course content: `5k-verde/data/course-config.json`
- Spec: `docs/-spec.md`

## 1. Required environment

Set these in the Render service environment (never commit real values):

```env
FIVEK_VERDE_JWT_SECRET=<long random secret>
FIVEK_VERDE_VOLUNTEER_EMAIL=<volunteer form recipient>
FIVEK_VERDE_GOOGLE_CLIENT_ID=<Google sign-in client ID> (or GOOGLE_AUTH_CLIENT_ID)
TURNSTILE_SECRET_KEY=<Cloudflare Turnstile secret>
TURNSTILE_SITE_KEY=<Cloudflare Turnstile site key>
EMAIL_PROVIDER=resend
EMAIL_API_KEY=<email provider key>
EMAIL_FROM="5K Verde <no-reply@example.com>"
NODE_ENV=production
APP_BASE_URL=https://la-vuelta-verde.onrender.com

# Optional: 5K Verde database name. Defaults to 5k-verde (separate from Trip Dialed).
# FIVEK_VERDE_MONGO_DB=5k-verde

# Optional: Apple Wallet pass (.pkpass). Requires openssl on the server.
FIVEK_VERDE_APPLE_PASS_TYPE_ID=pass.com.example.5kverde
FIVEK_VERDE_APPLE_TEAM_ID=XXXXXXXXXX
FIVEK_VERDE_APPLE_PASS_CERT=<PEM or base64; or use FIVEK_VERDE_APPLE_PASS_CERT_PATH>
FIVEK_VERDE_APPLE_PASS_KEY=<PEM or base64; or use FIVEK_VERDE_APPLE_PASS_KEY_PATH>
FIVEK_VERDE_APPLE_PASS_KEY_PASSWORD=<optional>
FIVEK_VERDE_APPLE_WWDR_CERT=<Apple WWDR PEM or base64; or use FIVEK_VERDE_APPLE_WWDR_CERT_PATH>

# Optional: Google Wallet Generic pass save link.
FIVEK_VERDE_GOOGLE_WALLET_ISSUER_ID=<Google Wallet issuer ID>
FIVEK_VERDE_GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL=<service account email>
FIVEK_VERDE_GOOGLE_WALLET_PRIVATE_KEY=<service account private key PEM or base64>
FIVEK_VERDE_GOOGLE_WALLET_CLASS_ID=<issuerId>.5kverde_runner

# Optional: shared multi-instance rate limits (Mongo TTL collection).
FIVEK_VERDE_RATE_LIMIT_STORE=mongo

# Optional: audit retention in days (default 180, used by the prune route).
FIVEK_VERDE_AUDIT_RETENTION_DAYS=180
```

Notes:
- 5K Verde uses its own MongoDB database (`5k-verde` by default). By default it connects using the main app Mongo URI; set `FIVEK_VERDE_MONGO_URI` to use a dedicated Mongo deployment for 5K Verde. It does not read or write Trip Dialed collections. `FIVEK_VERDE_MONGO_DB` overrides the database name.
- `FIVEK_VERDE_ADMIN_EMAIL` is not read; use `FIVEK_VERDE_VOLUNTEER_EMAIL` (fallback: `ADMIN_EMAIL`).
- Field/admin access uses a normal logged-in 5K Verde account with the appropriate role (volunteer, director, or admin). There is no PIN-based field login.
- If `TURNSTILE_SECRET_KEY` or `TURNSTILE_SITE_KEY` is missing in production, register/forgot-password/volunteer fail closed. In local development, if the secret is set but `TURNSTILE_SITE_KEY` is missing, `/api/5k-verde/config` exposes Cloudflare's test site key (`1x00000000000000000000AA`) so the widget renders, and server verification is skipped for that half-configured development mode. Production requires both real keys.
- `NODE_ENV=production` enables `secure` cookies.
- Wallet passes are optional. If Apple or Google credentials are missing, the matching button is hidden; `/me` still shows the QR and PNG download. The Google Generic pass class named by `FIVEK_VERDE_GOOGLE_WALLET_CLASS_ID` must exist in Google Wallet Console. Apple signing uses the `openssl` CLI to create the PKCS#7 detached signature.
- Rate limits use memory per instance by default. Set `FIVEK_VERDE_RATE_LIMIT_STORE=mongo` for a shared Mongo store (`fivek_verde_rate_limits`, TTL on `resetAt`). If Mongo is not connected, the limiter falls back to memory.
- Audit logs are pruned automatically in production once at startup and every 24 hours using `FIVEK_VERDE_AUDIT_RETENTION_DAYS` (default 180, set in `render.yaml`). Set `FIVEK_VERDE_AUDIT_PRUNE_AUTO=false` to disable, or the value to `0` to keep logs forever. The manual `POST /api/5k-verde/admin/audit-logs/prune` endpoint remains available; `createdAt` is indexed for pruning.
- Operational logs use `[OPERATIONAL]` with events `5kverde.*`. They never include runner IDs, emails, tokens, passwords or coordinates. Password reset and volunteer emails are built by `5k-verde/server/services/email.service.mjs` with escaped HTML.
- Rotate secrets with the process in `docs/runbooks/secret-rotation.md`; existing user sessions become invalid only when a user changes/resets their password (`sessionVersion`).

## 2. Deploy and smoke check

Run the reusable smoke check after deploy (or against a local server):

```bash
FIVEK_VERDE_BASE_URL=https://la-vuelta-verde.onrender.com npm run smoke
```

1. Deploy the app normally (Render build + release).
2. Check API health:
   - `GET /api/5k-verde/config` returns `ok: true` and only `turnstileSiteKey` + `eventName`.
   - `GET /api/5k-verde/course` returns the Ciudad Real - Playa Park config and GeoJSON track.
   - `GET /api/5k-verde/summary` returns `ok: true`.
3. Open `/` and check:
   - Header/footer render, legal links resolve, sponsor area is reserved.
   - `/course` shows the satellite map (Esri/Leaflet), route, km markers, direction arrows and start/finish markers.
   - `/results/` loads history or the empty state.
   - Content shows: Saturdays at 9:00, dirt paths (not a park), car warning, dogs allowed, timed event, and QR print/mobile reminder.
4. Auth check: register or log in, open `/me`, confirm the QR image and PNG download work. If wallet credentials are configured, confirm the Apple Wallet / Google Wallet buttons appear and test the pass on a real device.
5. Field check: open `/admin` while logged in as a volunteer, director or admin; confirm the login card disappears and the session bar shows the role, confirm the runner cache status appears, select the event/course in the draft, add a manual arrival, test stopwatch reset and logout, sync a test draft on a non-production edition, then delete/mark the test event per your data policy.
6. Password reset check: request a reset from `/forgot-password` using runner ID or email, open the emailed link, set a new password, and confirm the old session is invalidated. In local development without `APP_BASE_URL`, the link uses the request host.

## 3. Common operations

### Move existing 5K data to the dedicated database

5K Verde now uses its own `5k-verde` database. To copy existing `fivek_verde_*` collections from the old Trip Dialed database (for example `trip-planner` or `trip-planner-dev`), run the idempotent migration script once before or after deploy:

```bash
# Preview counts first
node 5k-verde/scripts/migrate-to-own-db.mjs --mongo "$MONGO_URI" --source-db trip-planner --dry-run
# Copy documents (upserts by _id; safe to rerun)
node 5k-verde/scripts/migrate-to-own-db.mjs --mongo "$MONGO_URI" --source-db trip-planner
```

The target defaults to `5k-verde` (or `FIVEK_VERDE_MONGO_DB`). The script refuses to copy when source and target are the same database.

### Render deploy and MongoDB Atlas checks

- Render must use branch `main`, Auto-Deploy **Yes**, Start Command `npm run start:prod` and Node `22.12.0` (`.node-version`, `render.yaml`). Check Deploys/Events to confirm new commits arrive.
- MongoDB Atlas M0 has no cloud backups. Use `npm run backup` / `scripts/restore-mongo.mjs` and the daily GitHub workflow `.github/workflows/mongo-backup.yml` (see README "Copias de seguridad"). The workflow also restores each backup into an empty temporary MongoDB to verify it. Local backups prune files older than 30 days by default (`--keep-days`).
- Atlas `tlsv1 alert internal error` (alert 80) usually means Render's IP is not in Atlas Network Access. Allow Render's static outbound IPs instead of `0.0.0.0/0` when possible (see `docs/security-hardening.md`).
- Proxy, firewall, database access, 2FA and monitoring steps are in `docs/security-hardening.md`. If Cloudflare is placed in front of Render, set `FIVEK_VERDE_TRUST_PROXY_HOPS=2`.
- The Android APK serves its bundled web shell locally and calls `/api/...` on Render, so the UI still renders during a Render cold start.

### Correct a published event

Use `PUT /api/5k-verde/admin/events/:editionNumber` with an admin field token and CSRF (`GET /api/auth/csrf`). The route:
- replaces finishers using the shared normalizer,
- sets `status: 'corrected'`,
- runs `recalcAllStats()` for all events/users in chronological order,
- writes `event.correct` to `fivek_verde_audit_logs`.

Check the response `recalc` counts and verify the event page. If audit write fails, the event still saves; check server logs and add a manual audit record if your policy requires it.

### Sync a field draft

`POST /api/5k-verde/field/events/sync` with a logged-in volunteer/director/admin session cookie, CSRF token, and the draft payload:
- `draftId` is the idempotency key.
- Re-sending the same `draftId` and same payload returns the canonical event (`idempotent: true`, 200).
- Same `draftId` with different content returns `409 DRAFT_CONFLICT`.
- A different draft for an existing edition returns `409 EDITION_CONFLICT` for volunteers. A director/admin session can overwrite an existing edition from the draft; admin corrections are marked `corrected` and audited as `event.correct`, while new/direct publications are audited as `event.publish_sync` (volunteer submissions audit `event.submit_review`).
- Simulated events never publish directly; only an admin can approve them with `confirmSimulated: true`.
- Sync runs the same deterministic recalc as admin corrections.

### Update the course or GPX

Selectable events/courses for the field draft live in `5k-verde/data/courses.json` (served by `GET /api/5k-verde/courses`). Add entries there to offer more courses in the **Evento / recorrido** selector; each entry needs `id`, `name`, `locationName` and `distanceKm`.

1. Convert or simplify the GPX track to GeoJSON (`[lng, lat]` coordinate pairs).
2. Update `5k-verde/data/course-config.json` (`map.osm.track.data`, center, start/finish, description, safety).
3. Keep `format: 'geojson'`; the client also supports `gpx` and `encoded_polyline` track data, but GeoJSON is the canonical stored format.
4. Run `node --test 5k-verde/server/schemas/course-config.schemas.tests.mjs`.
5. Redeploy; no Vite build is needed for `5k-verde/`, but run the repo build if you also changed Trip Dialed sources.

### Run tests

```bash
node --test 5k-verde/server/*.tests.mjs 5k-verde/server/routes/*.tests.mjs 5k-verde/server/services/*.tests.mjs 5k-verde/server/schemas/*.tests.mjs 5k-verde/server/middleware/*.tests.mjs 5k-verde/server/repositories/*.tests.mjs 5k-verde/web/js/*.tests.mjs
# Optional real MongoDB integration tests (uses a temporary database and clears its documents):
FIVEK_VERDE_TEST_MONGO_URI="$MONGO_URI" node --test 5k-verde/server/integration.mongo.tests.mjs
npx playwright test e2e/fivek-verde.spec.mjs --project=chromium-desktop
node scripts/smoke-5k-verde.mjs http://localhost:3000
npx eslint 5k-verde/server 5k-verde/web/js/main.js 5k-verde/web/js/event-table.js 5k-verde/web/js/qr.js 5k-verde/web/js/course-track.js
```

### Health and monitoring

`GET /api/5k-verde/health` returns `{ "ok": true, "service": "5k-verde", "db": "connected|disconnected|..." }` without secrets. Configure the external uptime monitor (Render or your provider) to alert when this endpoint is non-200 or when `db` is not `connected`; external alert delivery itself is provider configuration.

### Review recent audit logs (admin)

Sign in to `/admin` as an admin (session cookie, admin role). The **Auditoría reciente** section shows the latest audit entries from `GET /api/5k-verde/admin/audit-logs?limit=20`. The endpoint requires admin scope and caps `limit` at 100.

### Prune old audit logs (admin)

Use `POST /api/5k-verde/admin/audit-logs/prune` with an admin field token and CSRF token. Send `{ "olderThanDays": 30 }` to override the configured retention window. It returns `{ "ok": true, "olderThanDays": 30, "deleted": N }` and records the safe `5kverde.admin.audit_pruned` operational event. Run it via a Render cron job or manually after reviewing the audit page.

### Simulate a completed event (admin)

1. Open `/admin` and sign in as an admin (session cookie). The login card is hidden after success and the session bar shows the role; use **Cerrar sesión de campo** to end the field session.
   - Simulated events stay `pending_review` until an admin approves them with confirmation; race directors cannot publish them.
2. Open the **Admin** tab, click **Simular evento completado** and confirm the action in the dialog. The server seeds or updates 8 simulated runner profiles (`SIM01`–`SIM08`) through `POST /api/5k-verde/admin/simulate-runners` with names, gender, birth year, club, prior runs and base PB so the published event shows category, age grade, PB/First Timer and milestone data.
3. The draft gets 8 fictional finishers (`SIM01`–`SIM08`) with times from 18:30 to 29:00, a new `draftId`, and a note saying it is simulated. The page returns to the **Modo campo** tab.
4. Review or change the event/course, edition number and date in the draft, then click **Subir / Volcar resultados**. If an edition already exists, the admin sync overwrites it as a correction after confirmation of the event data.
5. Synthetic IDs do not match real accounts, so real runner stats and PBs are not changed. The event still becomes published in the results list, so use a test edition and correct or remove it if needed.

### Field offline/sync checklist (manual)

Run on a phone against a test event before relying on the field UI:

1. Open `/admin` while logged in as a volunteer, director or admin, and confirm the login card hides, the session bar shows the role, and the **Datos del evento** card shows course, edition, date and volunteers. Accept the event to collapse it and enter field mode; use **Editar evento** to reopen it. Field tools stay hidden until login and event acceptance; admin-only tools are in the **Admin** tab. Directors see **Modo director** (not Modo admin) and only publish/news/status/roster tabs.
2. In field mode use the **Cronómetro**, **Llegadas** and **Escáner QR** tabs. Start the stopwatch and press **Vuelta / Llegada** at each arrival. The stopwatch shows `Llegada #N`, total time and split (parcial), and the draft shows a pending row.
3. In **Llegadas**, edit table cells directly: position (reorders rows), time (`mm:ss` or seconds; splits recalculate), runner ID, and token. Use **Asignar / añadir llegada** to link a pending arrival or add a new one.
4. Scan a runner QR or enter a runner ID: it links the earliest pending arrival to that runner and keeps its time. With no pending arrival, it adds a new arrival at the current time.
5. Turn on airplane mode, record an arrival and confirm the draft shows `pendingSync`.
6. Reload the page while offline and confirm the event summary and draft are still present.
7. Turn off airplane mode. Confirm the pending sync retries and the event appears in `/results`.
8. Replay the same draft or tap sync again and confirm the event is idempotent (no duplicate edition).
9. Confirm a volunteer phone cannot overwrite the same edition with a different draft (`EDITION_CONFLICT` / `DRAFT_CONFLICT`); a director or admin sync overwrites it directly (admin corrections mark it `corrected`).
10. Confirm destructive actions (borrar borrador, simular evento) ask for confirmation in the dialog, and errors (for example failed sync) appear in a dialog too.

## 4. Incident response

- **Suspected user session leak:** ask the user to change their password (or use reset); `sessionVersion` invalidates old cookies. Rotating `FIVEK_VERDE_JWT_SECRET` invalidates all user sessions.
- **Suspected staff session leak:** ask the user to change their password (or reset); `sessionVersion` invalidates old cookies, and rotating `FIVEK_VERDE_JWT_SECRET` invalidates all user sessions. Staff access relies only on the logged-in session cookie; there are no field tokens or PINs.
- **Accidental simulated event:** admin simulation publishes an event with fictional runners `SIM01`–`SIM08`. Use an admin correction to fix its data, or remove it with the normal maintenance procedure for test events.
- **Abuse / rate limiting:** by default buckets are in memory per instance and restarting clears them. Set `FIVEK_VERDE_RATE_LIMIT_STORE=mongo` for multi-instance deployments; the store falls back to memory if Mongo is not connected.
- **Turnstile outage:** registration/forgot-password/volunteer return generic errors/fail closed; users can still log in and view results.
- **Bad event data:** use the admin correction route; avoid direct collection edits unless you also run the recalc logic.

## 5. Known limitations (tracked in PR-5KV-14)

- Age-grade table in `5k-verde/data/ageGradeStandards.json` is approximate; replace with licensed standards before launch.
- Repositories (`users.repo`, `events.repo`) have contract tests plus opt-in real MongoDB integration tests (`FIVEK_VERDE_TEST_MONGO_URI=... node --test 5k-verde/server/integration.mongo.tests.mjs`).
- Shared rate-limit store needs `FIVEK_VERDE_RATE_LIMIT_STORE=mongo`. Rate-limit blocks are logged as `5kverde.rate_limit.blocked`. Audit retention is implemented (`POST /api/5k-verde/admin/audit-logs/prune`); external alert delivery still needs provider configuration using `GET /api/5k-verde/health`.
- Course content fields (facilities, coffee, transport, contact email) still need real values. First sponsor is loaded: Cirineos Running Club (`https://cirineosrunningclub.es/`, local logo `5k-verde/web/assets/logo-cirineos.png`).
- E2E covers results, registration, course, field offline/sync and the admin event simulation (`e2e/fivek-verde.spec.mjs`). Render smoke was run on 2026-12-16 against `https://trip-dialed-app.onrender.com`: 11/13 passed; `/api/5k-verde/health` and `/api/5k-verde/courses` returned 404 because the current deployment predates them. Rerun it after deploying this commit.
- Apple/Google Wallet passes are tested with unit tests only; real Apple certificates and a Google Wallet service account are required for device testing.
