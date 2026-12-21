# 5K Verde — Security audit (admin and user data)

Date: 2026-12-21

## Admin, director and field access

- Staff endpoints authenticate **only** through the logged-in `5kverde_session` cookie. PIN and legacy field tokens are not accepted.
- `requireAnyUser` protects attendance endpoints for any logged-in user.
- `requireFieldAuth` requires volunteer, director or admin; `requireRaceDirectorFieldAuth` requires director or admin; `requireAdminFieldAuth` requires admin.
- Role matrix: volunteers submit events for review; directors and admins publish directly (except simulated events); admin-only actions are news delete, team delete, roster delete, results-notify send, user access changes, backup, prune, simulation and destructive event actions.
- Simulated events stay `pending_review` and only an admin can approve them with `confirmSimulated: true`.
- Rate-limit buckets are separated: `5kv-admin-write` (60/min), `5kv-admin-read` (240/min) and `5kv-self` (120/min).
- Full volunteer emails are returned only to admin scope; race directors receive `emailMasked` only.
- Event, volunteer-request and access changes write audit entries (`event.publish_sync`, `event.correct`, `volunteer_request.accept/decline`, `access.volunteer_grant/revoke`, `access.race_director_grant/revoke`).
- Course updates validate `courseSlug` against `data/courses.json`.
- Backup export removes `passwordHash`, `resetPasswordTokenHash`, and `resetPasswordExpiresAt`.

## User data

- Passwords are stored as bcrypt hashes.
- Reset tokens are stored hashed with expiry and single use.
- `publicUser()` does not expose password hash, reset token hash, expiry, or session version.
- Public runner profile returns stats only.
- CSRF/origin protection is applied to `/api`.
- Logs redact sensitive keys.
- Session cookie is `httpOnly`, `SameSite=Lax`, `Secure` in production, path `/`, 30 days.
- Auth/account/field/admin API responses send `Cache-Control: no-store`; public GET responses have explicit short TTLs and an in-memory cache cleared on writes.
- Login, register, reset and field/admin routes have per-IP rate limits; Turnstile is required in production for register, forgot-password and volunteer forms.
- JSON body limit is 256 KB; malformed JSON returns `400 INVALID_JSON`; errors return JSON without stack traces.

## Transport and browser headers

- `server/middleware/security-headers.mjs` sets on every response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, a Content-Security-Policy, and HSTS in production (`max-age=15552000`).
- CSP: `script-src` is `'self'` plus Cloudflare Turnstile and Google (no `unsafe-inline`); `style-src-elem` allows `'unsafe-inline'` (needed for Google sign-in) plus Google; `style-src-attr 'unsafe-inline'` remains for dynamic inline styles. Also sets `worker-src 'self' blob:`, `manifest-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`, `form-action 'self'`; production adds `upgrade-insecure-requests`.
- Static file serving ignores dotfiles; `X-Powered-By` is disabled.
- The Android APK serves the bundled shell locally (same remote origin) so the UI still renders during a cold start; API calls and cookies still go to the deployed server.

## Backups

- Full backups include password hashes to allow complete restores; files are written with mode `600`. The GitHub Actions workflow encrypts them with `openssl enc -aes-256-cbc -pbkdf2 -iter 200000` using the `BACKUP_ENCRYPTION_KEY` secret, then uploads the encrypted file as a workflow artifact (kept 90 days, visible to repository collaborators). The admin backup export removes `passwordHash`, `resetPasswordTokenHash` and `resetPasswordExpiresAt`. HEADS UP: never commit backup files or share them unencrypted.

## Recent hardening (2026-12-21)

- Google sign-in now stores and matches `googleSub` first; mismatched subjects are rejected (409).
- Password login has a per-account brute-force guard (10 failures / 15 min).
- Google client ID is cleaned of stray quotes/semicolons; CSP allows Google styles.
- JWT secret is required in production startup.

## Remaining checks

- Run integration tests with a real MongoDB instance.
- Review backup export PII handling before sharing backups externally.
- Verify the CSP in a real browser/device after each new external integration (Turnstile, tiles, wallet links).
- Email verification tokens are generated and emailed on registration; `/api/5k-verde/auth/verify-email` verifies them. Login is blocked until verified for accounts with a pending token (legacy accounts treated as verified).
- Per-account rate limits are active for password login, Google sign-in, and password reset.
- CSP `script-src` no longer allows `'unsafe-inline'`; inline theme/init and print scripts were externalized.
- CSP: `style-src-elem` allows `'unsafe-inline'` (needed for Google sign-in button); `style-src-attr 'unsafe-inline'` remains for dynamic inline styles.
