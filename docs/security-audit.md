# 5K Verde — Security audit (admin and user data)

Date: 2026-12-19

## Admin access

- Admin endpoints use `requireAdminFieldAuth` or `requireRaceDirectorFieldAuth`.
- Auth accepts a signed field token or a logged-in site user with the matching role.
- Field tokens now require a valid `exp`; tokens without expiry are rejected.
- Sensitive admin actions require admin scope and use `adminLimit`.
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
