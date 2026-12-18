# AGENTS.md — 5K La Vuelta Verde

Guidance for coding agents working in this repository. Keep changes small, verify them, and prefer the existing patterns over new abstractions.

## Project snapshot

- App: 5K La Vuelta Verde (community 5K event app).
- Stack: Node.js (ESM) + Express server, static web UI (`web/`) served by `server/standalone.mjs`, MongoDB/Mongoose, Zod schemas, Capacitor Android shell.
- Language/UI copy: Spanish (es). Keep user-facing text in Spanish and consistent with existing tone.
- No frontend build pipeline for `web/` (no Vite/Webpack). Edit `web/` files directly.
- Spec/reference: `5k-verde-spec.md` and `README.md`.

## Key paths

- `server/standalone.mjs` — local/prod entry point; serves web + mounts API.
- `server/index.mjs` / `server/routes/` — Express app and API routes (`/api/5k-verde/*`).
- `server/schemas/` — Zod schemas/validation.
- `server/services/` — auth, sync, wallet, email, logs/redaction, etc.
- `server/repositories/` / `server/models/` — Mongo data access/models.
- `server/middleware/` — auth, CSRF/origin, rate limits, etc.
- `web/` — static pages (`admin.html`, `index.html`, `results/` views, etc.).
- `web/js/main.js` — main client behavior (field/admin flows, rendering, sync, UI state). Large file; make targeted edits.
- `web/css/fivek-verde.css` — main styles.
- `web/sw.js` — service worker (cache/offline behavior). Bump cache version when changing cached shell behavior.
- `data/course-config.json` — course config/GeoJSON.
- `scripts/` — `smoke.mjs`, `build-apk.sh`, migration/backfill scripts.
- `tests` live next to code as `*.tests.mjs` (server + `web/js`).

## Commands

Run from repo root (`/Users/alex/Documents/5k-verde`).

- Install: `npm install`
- Dev server: `npm start` (node --watch `server/standalone.mjs`)
- Prod server: `npm run start:prod`
- Tests (all unit/node tests): `npm test`
- Single test file: `node --test server/routes/events.routes.tests.mjs` (use the exact file path)
- Integration (needs Mongo): `FIVEK_VERDE_TEST_MONGO_URI="$MONGO_URI" node --test server/integration.mongo.tests.mjs`
- Smoke: `npm run smoke` (or `FIVEK_VERDE_BASE_URL=https://... npm run smoke`)
- Android add/build: `npm run android:add` / `npm run apk` (`scripts/build-apk.sh`, needs JDK 17-23 + Android SDK)

Before finishing code changes, run the smallest relevant check(s), then `npm test` when practical.

## Working conventions

- **Read before editing.** Match existing naming, structure, and UI patterns.
- **Do not revert unrelated user changes.** The worktree may be dirty; inspect diffs and leave unrelated edits alone.
- **Prefer targeted fixes.** Avoid broad refactors in `web/js/main.js` unless required.
- **No new dependencies** unless clearly necessary; ask/justify implicitly by keeping scope minimal.
- **Keep routes/API stable.** Web base is `/5k-verde`; API base is `/api/5k-verde`.
- **Mobile-first UI.** Admin/field flows are used on phones. Test layout changes at small widths; avoid adding desktop-only assumptions.
- **Accessibility:** preserve labels, roles, focus behavior, and keyboard/ARIA semantics.
- **Service worker:** if you change offline/cached behavior or shell assets, update `web/sw.js` cache version (`CACHE_NAME`).
- **State/data shapes:** be careful with draft/localStorage/session payloads (e.g. volunteers, finishers). When changing a shape, support old data or migrate safely.

## Security & data handling

- **Never print or commit secrets.** `.env` contains real credentials; do not expose values.
- Treat auth, CSRF/origin, PIN, token, wallet, and email flows as sensitive; prefer existing helpers/middleware.
- CSRF/origin checks depend on `APP_BASE_URL` matching the actual origin (local dev commonly uses `http://localhost:3010` in this workspace).
- Do not weaken validation, rate limits, auth checks, or redaction/logging behavior without a clear reason.

## UI/feature notes (repo-specific)

- Admin/field page: `web/admin.html` + `web/js/main.js` + `web/css/fivek-verde.css`.
- Field flow includes setup, timer/crono, arrivals, volunteers, and publish/review steps; keep step/tab behavior consistent.
- Public results/event pages are under `web/` and API routes under `server/routes/events.routes.mjs`.
- QR format: `5KVERDE:<runnerId>`.
- Cookie/session names and technical slugs are part of existing behavior; don't rename casually.

## Verification checklist

- JS syntax: `node --check web/js/main.js` (or relevant server file) after edits.
- Tests: `npm test` (or targeted `node --test ...` first).
- For UI changes: sanity-check the affected page on mobile width and desktop width.
- For server/API changes: consider `npm run smoke` against local server when appropriate.
- If you change service worker behavior: confirm stale-cache implications and bump cache version.

## When unsure

- Inspect the closest existing implementation and follow it.
- Prefer a small, explicit fix over a clever one.
- If a change touches auth, data migration, or production config, call out risk and verification steps.