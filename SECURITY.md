# Security Policy

## Supported versions

Security fixes are provided for the current `main` branch and the latest production deployment. Older commits and pre-release artifacts are not supported.

| Version | Supported |
| ------- | --------- |
| `main` / latest release | :white_check_mark: |
| Older commits and pre-releases | :x: |

## Reporting a vulnerability

Please do not open a public issue for a security problem.

1. Use GitHub's private vulnerability reporting for this repository.
2. Include:
   - A clear description of the issue and its impact.
   - Steps to reproduce or a proof of concept.
   - Affected URL, endpoint, or file if known.
   - Your suggested fix or mitigation, if any.
3. Do not include real user data, credentials, tokens, or secrets in the report.

### What to expect

- Acknowledgement within 5 business days.
- A status update after the report is triaged.
- A fix or mitigation plan for confirmed issues.
- Credit in release notes if you want it, unless you ask to stay anonymous.

## Scope

In scope:
- Authentication, sessions, password reset, email verification, and Google sign-in.
- CSRF/origin and rate-limit protections.
- Authorization between public, runner, volunteer, race-director, and admin roles.
- Data exposure or injection in API routes and database access.
- Secrets or credentials in source, logs, backups, or client assets.
- Backup/restore handling and operational workflows.

Out of scope (report separately / low value unless chained):
- Purely theoretical issues without a realistic impact.
- Automated scanner noise without a reproducible exploit path.

## Safe harbor

We will not take legal action against researchers who follow this policy, report in good faith, avoid privacy violations, and do not disrupt the service.

---

## Security analysis (implemented in this repo)

This section documents the security controls that are actually present in the codebase, so they can be reviewed and reused in other projects.

### 1) Runtime / platform hardening

- **No stack traces to clients:** the final Express error handler returns JSON (`INVALID_JSON`, `PAYLOAD_TOO_LARGE`, or `INTERNAL_ERROR`) and logs only a truncated message server-side (`server/standalone.mjs`).
- **`x-powered-by` disabled:** `app.disable('x-powered-by')`.
- **Proxy trust is explicit:** `app.set('trust proxy', FIVEK_VERDE_TRUST_PROXY_HOPS)` defaults to `1` (Render/proxy) and must be `2` if Cloudflare is added in front of Render. Rate limiting depends on `req.ip`.
- **Body limits:** JSON parser limited to `256kb`; admin restore uses `express.raw(..., limit: '25mb')` only on the restore route (`server/standalone.mjs`).
- **Health/static behavior:** `/healthz` is public; static serving ignores dotfiles (`dotfiles: 'ignore'`); legacy `/5k-verde/*` paths redirect to root.
- **Prod config fail-fast:** production startup requires `MONGO_URI` (or 5K-specific URI), `APP_BASE_URL`, and `FIVEK_VERDE_JWT_SECRET` (`server/standalone.mjs`).
- **Minimum client version gate:** API rejects outdated clients with `426 CLIENT_UPDATE_REQUIRED` via `MIN_CLIENT_VERSION` (`server/app-version.mjs`) / `X-App-Version` (`server/index.mjs`). The Android app injects its real APK `versionName` into the bundled web pages and sends it on every API call (`X-App-Version`, `X-App-Platform`). Android WebView requests without a version header (old APK shells) are rejected.

### 2) HTTP security headers / CSP

Implemented in `server/middleware/security-headers.mjs` and applied globally:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`
- `Cross-Origin-Opener-Policy: same-origin-allow-popups` (needed for Google sign-in popup flow)
- `Content-Security-Policy` (built per request env):
  - `default-src 'self'`
  - `script-src 'self' https://challenges.cloudflare.com https://accounts.google.com` (no `unsafe-inline`)
  - `style-src-elem 'self' 'unsafe-inline' https://accounts.google.com` (`unsafe-inline` required for Google sign-in styling)
  - `style-src-attr 'unsafe-inline'` (dynamic inline styles)
  - `img-src 'self' data: blob: https://server.arcgisonline.com https://*.arcgisonline.com https://*.tile.openstreetmap.org`
  - `font-src 'self' data:`
  - `connect-src 'self' https://challenges.cloudflare.com https://accounts.google.com`
  - `frame-src https://challenges.cloudflare.com https://accounts.google.com`
  - `worker-src 'self' blob:`
  - `manifest-src 'self'`
  - `object-src 'none'`
  - `base-uri 'self'`
  - `form-action 'self'`
  - `frame-ancestors 'self'`
  - `upgrade-insecure-requests` in production only
- `Strict-Transport-Security: max-age=15552000` in production only.

**Known/accepted CSP tradeoff:** `style-src-elem`/`style-src-attr` allow `'unsafe-inline'` for Google sign-in and dynamic UI styles. Do not add inline script exceptions.

### 3) Authentication and sessions

Implemented in `server/services/auth.service.mjs`, `server/routes/auth.routes.mjs`, `server/middleware/field-auth.mjs`:

- **Password storage:** bcrypt hashes (`bcrypt.hash(..., 12)`), never stored/returned in plaintext.
- **Login identifiers:** email or legacy runnerId identifier; password checked with `bcrypt.compare`.
- **Session token:** custom HMAC-SHA256 signed token (payload + signature), includes `sub`, `runnerId`, `sessionVersion` (`sv`), and expiry (`exp`). Verified with timing-safe comparison.
- **Session invalidation:** `sessionVersion` is stored per user and checked on every authenticated request; password reset and password change increment it (invalidates other sessions).
- **Cookie:** `5kverde_session`, `httpOnly`, `sameSite: 'lax'`, `secure` in production, `path: '/'`, 30-day max age.
- **Email verification:** register creates a random verification token, stores only its SHA-256 hash + expiry (24h), emails verification link; `/auth/verify-email` validates hash+expiry and marks verified. Login blocks accounts with a pending verification token (`EMAIL_NOT_VERIFIED`). Legacy accounts without a pending token are treated as verified.
- **Password reset:** reset token is random (32 bytes), only SHA-256 hash stored with 1h expiry; reset requires valid unexpired token; on success password is re-hashed and reset fields cleared; session version incremented.
- **Anti-enumeration:** forgot-password always returns a generic `200 {ok:true}` response (even for invalid body/turnstile/missing account/send failure) and logs only safe codes.
- **Logout:** clears session cookie.
- **Auth responses not cached:** auth router sets `Cache-Control: no-store`.

### 4) Google sign-in

Implemented in `server/services/google-auth.service.mjs` and auth routes:

- Verifies Google ID token signature (RS256) against Google JWKS (`oauth2/v3/certs`), with key caching.
- Validates issuer, audience (configured client ID), expiry/nbf, `email_verified`, email shape, and `sub`.
- Client ID env is normalized defensively (strips stray quotes/semicolons).
- Account matching stores and prefers `googleSub`; if an existing account is already linked to a different Google subject, login is rejected (`GOOGLE_ACCOUNT_MISMATCH`).
- Per-account Google sign-in failures/mismatch are rate-limited (best effort, in-memory guard).

### 4b) Bot protection (Cloudflare Turnstile)

Implemented in `server/services/turnstile.service.mjs` (register, forgot/reset, contact):

- Server-side verification against Cloudflare `siteverify`, 5s timeout.
- **Fails closed in production:** if secret or site key is missing, production rejects with `TURNSTILE_NOT_CONFIGURED`.
- **Local bypass is development-only:** a localhost / loopback host or client IP skips Turnstile only when `NODE_ENV !== 'production'`. In production a spoofed `Host` or forwarded IP header cannot skip the check.
- Anti-enumeration flows (forgot password) still return a generic response regardless of verification outcome.

### 5) CSRF / origin protection

Implemented in `server/middleware/csrf-origin.mjs`, mounted in `server/standalone.mjs`:

- **Origin guard:** for non-GET/HEAD/OPTIONS requests, requires `Origin` to match `APP_BASE_URL` allowlist (comma-separated supported). In non-production with no allowlist, falls back to same-host origin check; in production with no allowlist, rejects.
- **Signed CSRF token:** `GET /api/auth/csrf` issues a signed, time-limited token (HMAC-SHA256, 2h TTL, random nonce). Token is validated with timing-safe comparison and expiry/clock-skew checks.
- **API guard:** `/api` routes require valid origin and, for mutating methods, a valid `x-csrf-token` header. Auth/session endpoints also rely on same-site cookie policy as defense in depth.
- **State-changing actions use POST/PUT/DELETE** (not GET).

### 6) Rate limiting / brute-force controls

Implemented in `server/middleware/rate-limit.mjs` and `server/middleware/rate-limit-store.mjs`:

- **IP rate limits** (sliding/reset window buckets):
  - auth endpoints: `20/min` (`5kv-auth`)
  - forgot/reset password: `10/15min` (`5kv-forgot`)
  - wallet: `60/min` (`5kv-wallet`)
  - sync: `30/min`
  - admin write: `60/min`
  - admin read: `240/min`
  - admin restore: `5/15min`
  - self endpoints: `120/min`
  - public endpoints also have dedicated limits (see route files)
- **Store:** shared Mongo-backed store when `FIVEK_VERDE_RATE_LIMIT_STORE=mongo` (`fivek_verde_rate_limits` collection, atomic upsert/update). Falls back to in-memory buckets if store unavailable.
- **Per-account guards:** password login (`10 failures / 15 min` per identifier) uses the shared Mongo store when configured, otherwise in-memory. The Google mismatch/failure guard is in-memory per instance, best effort; password reset also records per-identifier attempts before the generic response.
- **Response:** `429 RATE_LIMITED` with `Retry-After` header (generic response used where enumeration resistance is needed).

### 7) Authorization / RBAC

Implemented in `server/middleware/field-auth.mjs` and route-level checks:

- Roles: public, runner/user, volunteer, race director, admin.
- Session-backed role checks load the user from DB and validate token `sub` + `sessionVersion`.
- Guards: `requireAnyUser`, `requireFieldAuth` (volunteer/director/admin), `requireRaceDirectorFieldAuth` (director/admin), `requireAdminFieldAuth` (admin only).
- Sensitive admin actions are admin-only (access changes, backup/restore/prune/simulation/destructive ops per route rules). Directors have limited operational powers; volunteers submit for review where applicable.
- Audit log entries are written for important privileged actions (publish/sync/correct, volunteer request accept/decline, access grants/revokes, etc.).

### 8) Input validation / data safety

- **Schema validation:** Zod schemas for auth/profile/sync/course config/admin inputs (`server/schemas/`).
- **Route-level checks:** params (e.g. runnerId) validated; dates/course slugs checked; invalid bodies return `400 INVALID_BODY`/specific codes.
- **DB access:** Mongoose models/queries (parameterized by API), no raw SQL. User model constrains formats/lengths (runnerId regex, max lengths, enums).
- **Sensitive fields hidden by default:** `passwordHash`, reset/verification token hashes and expiries use `select: false` in schema.
- **Public DTOs:** `publicUser()` exposes only safe profile fields; public runner/profile endpoints return stats/public-safe data.
- **No HTML error pages for API:** unknown `/api` paths return JSON 404.

### 9) Logging / PII redaction

Implemented in `server/services/log.service.mjs`:

- Structured JSON operational logs (`[OPERATIONAL] ...`).
- Redacts sensitive keys by name (`token`, `secret`, `password`, `hash`, `cookie`, `authorization`, `email`, coordinates, etc.).
- Redacts patterns in strings (emails, JWT-like tokens, API key query params, lat/lon values).
- Truncates long strings and bounds depth/array/object size to reduce accidental leakage.

### 10) MongoDB security practices

Implemented in `server/db.mjs`, models, and env/config:

- **Dedicated DB name:** defaults to `5k-verde` in production, `5k-verde-dev` outside production unless explicitly configured (`FIVEK_VERDE_MONGO_DB`).
- **Dedicated connection:** uses a separate Mongoose connection (`createConnection`) for app data.
- **Secrets via env only:** Mongo URI comes from env (`MONGO_URI` / `FIVEK_VERDE_MONGO_URI` etc.); no credentials in code.
- **Schema constraints/indexes:** unique runner IDs, normalized runner IDs, indexed lookup fields, sparse indexes where appropriate.
- **Rate-limit collection:** shared Mongo store for IP buckets (`fivek_verde_rate_limits`).
- **Operational safety:** backup script refuses empty backup by default and provides diagnostics; restore validates collection names/content and supports dry-run.

**Atlas/infra recommendations (apply in deployment):** restrict Network Access/IP allowlist to Render's outbound IPs, use a least-privilege DB user (separate read-only backup user), enable TLS (Atlas default), enable backups/PITR as needed, separate prod/dev DBs and credentials. Console/account steps are tracked in `docs/security-hardening.md`.

- **Automatic audit retention:** in production the server prunes audit logs at startup and every 24h using `FIVEK_VERDE_AUDIT_RETENTION_DAYS` (disable with `FIVEK_VERDE_AUDIT_PRUNE_AUTO=false`).

### 11) Backups and restore

Implemented in `scripts/backup-mongo.mjs`, `scripts/restore-mongo.mjs`, `server/services/backup.service.mjs`, admin restore route:

- **Backup format:** EJSON (preserves Date/ObjectId) + gzip.
- **Full backup scope:** includes app collections needed for real restore (including password hashes); excludes ephemeral rate-limit keys.
- **Local backup file permissions:** writes backup files with mode `0600` (best effort chmod).
- **Empty-backup protection:** backup script fails on empty backup unless `--allow-empty`.
- **Restore safety:** validates backup structure (`app`, `format`, collections), allows only the known app collections (allowlist of `fivek_verde_*` names), enforces max restore size/doc count, rejects a backup with an empty users list or with user docs missing `passwordHash`, supports `--dry-run`; script requires `--yes` for real restore. The admin restore snapshots current collections in memory and rolls back if an insert fails mid-restore (best effort; `RESTORE_ROLLBACK_INCOMPLETE` if rollback itself fails).
- **Admin restore route:** requires admin session, the exact confirmation phrase, the admin's current password, and is rate-limited (`5/15min`).
- **Admin export safety:** admin backup export strips `passwordHash`, `resetPasswordTokenHash`, `resetPasswordExpiresAt`, `emailVerificationTokenHash`, and `emailVerificationExpiresAt`.
- **Full backup export note:** `/admin/backup/full` intentionally returns password hashes (needed for a complete restore). It is admin-only and `Cache-Control: no-store`; treat the file as sensitive.
- **Never commit backups:** backups contain personal data and credential hashes.
- **Local retention:** `scripts/backup-mongo.mjs` deletes local backup files older than `--keep-days` (default 30; `0` disables).
- **Encrypted off-GitHub copy:** optional workflow step copies only the encrypted file and checksum to S3-compatible storage when `BACKUP_S3_BUCKET` and credentials are set.
- **Restore verification:** `scripts/restore-mongo.mjs` checks restored document counts against the backup; the `mongo-backup.yml` workflow has a `verify-restore` job that decrypts and restores each backup into an empty temporary MongoDB.

### 12) GitHub Actions / CI/CD security

Present in `.github/workflows/`:

- **`test.yml` (CI):** runs on push/PR to `main`; minimal permissions `contents: read`; uses `npm ci`, syntax check (`node --check web/js/main.js`), and `npm test`.
- **`mongo-backup.yml` (scheduled/manual):** minimal permissions `contents: read`; requires `MONGO_URI` and `BACKUP_ENCRYPTION_KEY` secrets; exports DB, compresses, encrypts with `openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt`, uploads encrypted artifact + SHA256 checksum; artifact retention 90 days. Supports optional `FIVEK_VERDE_MONGO_DB` variable / manual input.
- **`android-test-apk.yml` (manual/tag):** minimal permissions `contents: read`; builds debug/test APK and uploads artifact only (no release publishing).
- **Dependabot:** `.github/dependabot.yml` enables weekly npm dependency update PRs (limit 5).
- **CodeQL:** GitHub CodeQL default setup is enabled for the repository (no in-repo workflow). `.github/codeql/codeql-config.yml` ignores `android/**` and is used when CodeQL is run. Do not add a custom CodeQL workflow while default setup is enabled: GitHub rejects advanced-configuration SARIF under default setup.

### 13) GitHub webhooks

- **No inbound GitHub webhook endpoint is implemented** in this application/server code.
- There is no HMAC webhook signature verification path for GitHub events because no webhook receiver exists.
- The `signature` strings found in code are for Apple Wallet pass signing / Google token cryptographic verification, not GitHub webhooks.

### 14) Dependency / supply-chain controls

- `npm ci` used in CI/workflows for reproducible installs.
- `package-lock.json` committed.
- `overrides` pins `tar` to a patched range.
- Dependabot configured for npm updates.
- Node version constrained (`engines`, `.node-version`, CI/setup-node versions).

### 14b) Android push notifications

Implemented in `server/services/push.service.mjs`, `server/routes/auth.routes.mjs`, `server/repositories/push-tokens.repo.mjs`, admin route, and the Capacitor client:

- **Token storage:** device tokens are kept in `fivek_verde_push_tokens`, keyed to the signed-in `normalizedRunnerId`.
- **Registration is authenticated:** `POST/DELETE /api/5k-verde/me/push-token` require a valid user session, CSRF token, and are rate-limited.
- **Admin broadcast:** `POST /api/5k-verde/admin/notify-push` is admin-only, rate-limited, schema-validated (`title`/`body`/`url`), and writes an audit log entry.
- **Automatic send with confirmation:** event status (`warning`/`cancelled`), course status, event approval/publish, and volunteer request accept/decline push are sent only after the admin confirms a dialog showing the device count; the API sends only when the request sets `notify: true`.
- **Milestones:** when publishing an event, users who reach a run or volunteer milestone get a targeted push (skipped for simulated events).
- **Web Push (browser):** subscriptions are stored per endpoint in `fivek_verde_web_push_subs`; sending uses VAPID keys from `FB_WEB_PNS_PUBLIC`/`FB_WEB_PNS_PRIVATE` (optional `FIVEK_VERDE_VAPID_SUBJECT`). `FB_SENDER_ID` is exposed as public client config.
- **Opt-out:** `PUT /api/5k-verde/me/notifications` toggles `pushNotificationsDisabled` for the signed-in user; disabled users are excluded from every push send path. The toggle is in Mi perfil → Seguridad.
- **Server credentials:** FCM uses a Google service account from env (`FIVEK_VERDE_FCM_SERVICE_ACCOUNT` or the email/key pair plus `FIVEK_VERDE_FCM_PROJECT_ID`); no secrets in code. Invalid tokens are removed automatically.
- **Not included in backups:** push tokens are not part of the backup collections list (device identifiers are treated as ephemeral).
- **Client:** the Android app requests the notification permission and registers the device token; it does not run in browsers.

### 15) Known limitations / follow-ups

- CSP still allows `'unsafe-inline'` in `style-src-elem` and `style-src-attr` (Google sign-in / dynamic styles).
- Google sign-in failure guard is in-memory (per instance). Password login account guard and IP limits use the shared Mongo store when `FIVEK_VERDE_RATE_LIMIT_STORE=mongo`.
- No inbound GitHub webhook handling exists; if added later, implement signature verification + replay protection.
- Database restore deletes and re-inserts per collection without a real transaction. It now snapshots and rolls back in memory on failure, but a rollback can still fail (`RESTORE_ROLLBACK_INCOMPLETE`); test on a non-production database first and keep a fresh backup.
- Backup artifacts use one stored encryption key. Keep the old key until older artifacts expire when rotating (see `.github/workflows/mongo-backup.yml`).
- Android push needs Firebase setup (`google-services.json` plus the FCM service account env). Without it, push endpoints return `PUSH_NOT_CONFIGURED`.
- CodeQL default setup and a custom workflow must not be enabled together. To use a custom workflow (with the config file), turn off default setup in repository settings first.
- Always review backup export contents before sharing externally; full backups contain sensitive data.

---

## Best practices to apply to another project

Use this as a reusable checklist.

### A. Secrets and config
- Keep secrets in env/secret manager; never hardcode or commit them.
- Commit `.env.example` with placeholders only; never commit real `.env`.
- Fail fast in production when critical secrets/config are missing.
- Use separate credentials/DBs for dev, test, and prod.
- Rotate secrets on leak; prefer least-privilege tokens.

### B. Authentication
- Hash passwords with a slow adaptive hash (bcrypt/argon2/scrypt), never plaintext or fast hashes.
- Use constant-time comparisons for signatures/tokens.
- Store reset/verification tokens hashed at rest, with expiry and single use.
- Invalidate sessions on password reset/change (session version / token revocation).
- Use `httpOnly`, `secure` (prod), appropriate `sameSite`, and scoped cookies.
- Add email verification and anti-enumeration responses for account recovery.
- For OAuth/OIDC, verify signature, issuer, audience, expiry, nonce/state as applicable, and bind provider subject (`sub`) safely.

### C. Authorization
- Enforce authorization server-side on every endpoint (never trust UI).
- Use explicit role/permission guards and deny by default.
- Separate read/write/admin capabilities and rate limits.
- Audit privileged actions with safe metadata (no secrets/PII).

### D. Browser/app protections
- Set a strict CSP; avoid `unsafe-inline` for scripts. Document any temporary exceptions.
- Add HSTS (prod), `X-Content-Type-Options`, frame protections, referrer policy, permissions policy.
- Disable `x-powered-by` and dotfile serving.
- Use CSRF protection for cookie-authenticated mutating endpoints (origin checks + CSRF token / same-site strategy).
- Return generic JSON errors; do not leak stack traces.

### E. Input/output and API safety
- Validate all inputs with schemas (type, length, format, enums).
- Set request body size limits; handle malformed JSON and oversized payloads cleanly.
- Use parameterized DB queries/ORM APIs; never build queries from untrusted strings.
- Use DTOs/allowlists for responses; never return password hashes or secret tokens.
- Apply pagination/rate limits to expensive endpoints.

### F. MongoDB security
- Use a dedicated DB user with least privilege (readWrite on app DB only).
- Restrict Atlas/network access to known IPs/services.
- Require TLS; keep drivers updated.
- Separate dev/prod databases and credentials.
- Validate document shapes and enforce indexes/uniqueness where needed.
- Avoid storing secrets in documents; hash tokens.
- Keep backups encrypted and test restores.

### G. Logging and monitoring
- Log security-relevant events (auth failures, rate limits, admin actions, restore/backup ops).
- Redact secrets, tokens, cookies, emails, and precise location data.
- Do not log request bodies blindly.
- Add alerting/monitoring for repeated auth failures and abnormal traffic.

### H. CI/CD and GitHub security
- Set workflow `permissions` to least privilege (`contents: read` by default).
- Pin/maintain action versions and review updates.
- Use `npm ci` in CI; keep lockfile committed.
- Enable Dependabot (or equivalent) for dependencies and actions.
- Enable CodeQL/SAST scanning and review alerts.
- Protect `main` with reviews and required checks.
- Store CI secrets in GitHub Secrets; use environment protection for prod secrets.
- Encrypt backup artifacts before upload; limit retention.

### I. GitHub webhooks (if you add them)
- Do not expose a webhook endpoint without signature verification.
- Verify `X-Hub-Signature-256` using HMAC SHA-256 and the raw request body.
- Use timing-safe comparison for signatures.
- Enforce replay protection (timestamp/tolerance or delivery ID dedupe).
- Restrict accepted event types/actions; return minimal responses.
- Rate limit and log verification failures safely (no secret logging).

### J. Backups / restore / incident readiness
- Back up regularly; encrypt backups in transit and at rest.
- Keep backup access separate from app runtime credentials.
- Test restore procedures (dry-run and real restore in non-prod).
- Validate backup integrity/format before restore; require explicit confirmation for destructive restores.
- Document incident response and secret-rotation steps.

### K. Verification checklist (for every security change)
- Run targeted tests and full test suite.
- Add/adjust tests for authZ/authN/CSRF/rate-limit/validation regressions.
- Verify CSP/headers in a real browser.
- Confirm no secrets in git diff, logs, or client bundles.
- Confirm error responses are generic and safe.
