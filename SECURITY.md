# Security Policy

## Supported Versions

Security fixes are provided for the current `main` branch and the latest production deployment. Older commits and pre-release artifacts are not supported.

| Version | Supported |
| ------- | --------- |
| `main` / latest release | :white_check_mark: |
| Older commits and pre-releases | :x: |

## Reporting a Vulnerability

Please do not open a public issue for a security problem.

1. Use GitHub's private vulnerability reporting for this repository.
2. Include:
   - A clear description of the issue and its impact.
   - Steps to reproduce or a proof of concept.
   - Affected URL, endpoint, or file if known.
   - Your suggested fix or mitigation, if any.
3. Do not include real user data, credentials, tokens, or secrets in the report.

## What to Expect

- Acknowledgement within 5 business days.
- A status update after the report is triaged.
- A fix or mitigation plan for confirmed issues.
- Credit in release notes if you want it, unless you ask to stay anonymous.

## Security posture

Current controls (see `docs/security-audit.md` for details):
- Passwords stored as bcrypt hashes; reset tokens hashed with expiry and single use.
- Email verification required before login (legacy accounts without a pending token are treated as verified).
- Session cookie is `httpOnly`, `SameSite=Lax`, `Secure` in production, 30 days.
- CSRF/origin protection on `/api`; signed time-limited CSRF tokens.
- Rate limits: IP-based buckets (shared Mongo store) plus per-account guards on password login, Google sign-in, and password reset.
- Role-based authorization (public / runner / volunteer / director / admin).
- CSP: `script-src` and `style-src-elem` have no `unsafe-inline`; HSTS (prod), nosniff, frame-ancestors, and other security headers.
- Turnstile required in production for register, forgot-password, and volunteer forms.
- Minimum client version gate (rejects outdated clients with 426).
- Google sign-in stores and matches `googleSub`; mismatched accounts are rejected.
- Backups encrypted in CI; admin export strips password/reset hashes.

Known limitations (accepted):
- CSP allows `'unsafe-inline'` for inline `style=` attributes (`style-src-attr`) because 7 dynamic width/margin values cannot be static classes. Injected `<style>` tags are blocked.
- Per-account rate limits are in-memory (per instance); IP-based limits use the shared Mongo store.
- Google account linking is by email plus stored `googleSub`; email verification is required before login.

## Scope

In scope:
- Authentication and session handling.
- CSRF, origin, and rate-limit protections.
- Authorization between public, runner, and admin roles.
- Data exposure or injection in API routes and database access.
- Secrets or credentials in source, logs, or client assets.

## Safe Harbor

We will not take legal action against researchers who follow this policy, report in good faith, avoid privacy violations, and do not disrupt the service.
