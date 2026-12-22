# Security hardening checklist (console and account steps)

Some protections live in external dashboards and cannot be changed by code.
Do these steps once, then review them after any team or provider change.
The repo-side controls (CSP, CSRF, rate limits, fail-fast env, encrypted
backups, automatic audit prune) are already in place.

## 1. Put Cloudflare in front of Render (recommended)

This adds a web firewall, DDoS protection, bot filtering and hides the Render
origin behind Cloudflare.

1. Create a Cloudflare account and add your domain.
2. Create a proxied (orange cloud) DNS record that points to the Render service
   hostname (or to the Render custom domain target shown in Render).
3. In Cloudflare SSL/TLS, set the mode to **Full (strict)** so Cloudflare
   validates the Render certificate.
4. In Render, keep `APP_BASE_URL` as the public HTTPS URL (for example
   `https://5k.example.org`). CSRF origin checks depend on this exact value.
5. In Render, set `FIVEK_VERDE_TRUST_PROXY_HOPS=2` (one hop for Render, one for
   Cloudflare). Without this, rate limits see the proxy IP instead of the client.
6. In Cloudflare Security, enable managed WAF rules and rate limiting for
   `/api/5k-verde/auth/*`. Enable Bot Fight Mode if it does not block the
   Android app or Google sign-in.
7. Keep the Cloudflare Turnstile keys in Render; Turnstile is separate from the
   proxy.
8. Optional: use a Cloudflare cache rule to bypass cache for `/api/*` and
   `/admin` so private data is never cached at the edge.

Test after the change: login, register, field sync, push/email admin actions,
`GET /api/5k-verde/health`, and rate limiting (429 after repeated attempts).

## 2. Restrict MongoDB Atlas access

The app server connects directly to Atlas with TLS. The browser never connects
to the database.

1. In Atlas **Network Access**, remove `0.0.0.0/0` if it is present.
2. Add Render's outbound IPs instead. Render shows the static outbound IPs in
   the service settings when the feature is available. If your Render plan has
   no static outbound IPs, consider a paid plan, a private connection, or a
   proxy with fixed IPs. If you must keep `0.0.0.0/0`, keep a long unique
   password, TLS only, and monitor Atlas alerts closely.
3. In Atlas **Database Access**, create separate users:
   - App user: `readWrite` on the `5k-verde` database only.
   - Backup user: `read` on the `5k-verde` database only (use this in the
     GitHub `MONGO_URI` secret).
   - Remove unused users and do not use an Atlas admin account for the app.
4. Keep production and development on separate databases and separate users.
   Local development defaults to `5k-verde-dev`.
5. Enable Atlas alerts (connections spike, storage near capacity, unusual
   authentication failures). M0 has no cloud backups; the GitHub workflow is
   the backup path.

## 3. Account security (2FA and least privilege)

Enable two-factor authentication and strong unique passwords on:

- Render (anyone with dashboard access can read production env vars)
- GitHub (repository admins can read Actions secrets and backup artifacts)
- MongoDB Atlas (database access and network rules)
- Cloudflare (proxy and WAF rules)
- The email provider (Resend) and Google Cloud project (sign-in keys)

Remove former collaborators promptly. Review organization members quarterly.

## 4. Uptime and monitoring

- Monitor `GET /api/5k-verde/health` (or `GET /healthz`). The API health route
  returns `{ ok, service, db }`; alert when it is non-200 or `db` is not
  `connected`.
- Send alerts to a channel that is checked outside this app (for example email
  or a chat webhook).
- Check Render logs for `[5K] Mongo connection failed` and `[5K] audit prune`.

## 5. Audit log retention

In production, `server/standalone.mjs` now prunes audit logs once at startup and
every 24 hours using `FIVEK_VERDE_AUDIT_RETENTION_DAYS` (default 180, set in
`render.yaml`). To disable automatic pruning, set
`FIVEK_VERDE_AUDIT_PRUNE_AUTO=false`. Set the retention value to `0` to keep
logs forever. The manual admin prune endpoint remains available.

## 6. Backups

- The daily GitHub workflow makes a **full** encrypted backup (not incremental)
  and keeps artifacts for 90 days.
- Each run also restores the backup into an empty temporary MongoDB
  (`verify-restore` job) and checks that every collection has the expected
  document count. This verifies decrypt and restore without touching production.
- Local runs of `npm run backup` prune files older than 30 days by default in
  the output folder (`FIVEK_VERDE_BACKUP_KEEP_DAYS` or `--keep-days`; `0`
  disables pruning).
- For a second copy outside GitHub, create an S3-compatible bucket (for example
  Cloudflare R2) and set repository secrets `BACKUP_S3_BUCKET`,
  `BACKUP_S3_ENDPOINT`, `BACKUP_S3_ACCESS_KEY_ID`,
  `BACKUP_S3_SECRET_ACCESS_KEY` and optional variable `BACKUP_S3_REGION`.
  Add a bucket lifecycle rule for your retention window. The workflow copies
  only the encrypted file and checksum, so the bucket never holds plaintext data.
- Keep `BACKUP_ENCRYPTION_KEY` separate from app runtime credentials and store
  a copy in a password manager. Rotate by keeping the old key until old
  artifacts expire.
- Run a manual restore drill to a non-production database with
  `node scripts/restore-mongo.mjs --file <backup>.json.gz --dry-run` and then
  with `--yes` on a test database.

## 7. Secret rotation

Rotate `FIVEK_VERDE_JWT_SECRET` if a session leak is suspected (this signs out
all users). Rotate the Atlas app password and the backup user password if a
backup or env leak is suspected. Update Render env vars and GitHub secrets
together. Rotating the JWT secret does not affect the database password; the
two are independent.

## Remaining known tradeoffs

- CSP allows `'unsafe-inline'` for styles only, for Google sign-in and dynamic
  UI styles. Scripts do not allow inline code.
- Google sign-in failure guard is in memory per instance; IP limits and password
  login account guards use the shared Mongo rate-limit store in production
  (`FIVEK_VERDE_RATE_LIMIT_STORE=mongo`).
- Database restore still replaces collections without a real transaction; it
  restores into memory snapshots for rollback on failure. Test restores on a
  non-production database first.
