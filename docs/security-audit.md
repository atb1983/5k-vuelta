# 5K Verde — Security audit (admin and user data)

Date: 2026-12-19

## Admin, director and field access

- Staff endpoints authenticate **only** through the logged-in `5kverde_session` cookie. PIN and legacy field tokens are not accepted.
- `requireAnyUser` protects attendance endpoints for any logged-in user.
- `requireFieldAuth` requires volunteer, director or admin; `requireRaceDirectorFieldAuth` requires director or admin; `requireAdminFieldAuth` requires admin.
- Role matrix: volunteers submit events for review; directors and admins publish directly (except simulated events); admin-only actions are news delete, team delete, roster delete, results-notify send, user access changes, backup, prune, simulation and destructive event actions.
- Simulated events stay `pending_review` and only an admin can approve them with `confirmSimulated: true`.
- Rate-limit buckets are separated: `5kv-admin-write` (60/min), `5kv-admin-read` (240/min) and `5kv-self` (120/min).
- Full volunteer emails are returned only to admin scope; race directors receive `emailMasked` only.
- Event, volunteer-request and access changes write audit entries (`event.publish_sync`, `event.correct`, `volunteer_request.accept/decline`, `access.volunteer_grant/revoke`, `access.race_director_grant/revoke`).
- Course updates validate `courseSlug` against `5k-verde/data/courses.json`.
- Backup export removes `passwordHash`, `resetPasswordTokenHash`, and `resetPasswordExpiresAt`.

## User data

- Passwords are stored as bcrypt hashes.
- Reset tokens are stored hashed with expiry and single use.
- `publicUser()` does not expose password hash, reset token hash, expiry, or session version.
- Public runner profile returns stats only.
- CSRF/origin protection is applied to `/api`.
- Logs redact sensitive keys.

## Remaining checks

- Run integration tests with a real MongoDB instance.
- Review backup export PII handling before sharing backups externally.
