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

## Scope

In scope:
- Authentication and session handling.
- CSRF, origin, and rate-limit protections.
- Authorization between public, runner, and admin roles.
- Data exposure or injection in API routes and database access.
- Secrets or credentials in source, logs, or client assets.

Out of scope:
- Issues in third-party services or dependencies without a project-side fix.
- Denial of service by traffic volume.
- Social engineering or phishing against users or maintainers.
- Reports from automated scanners without a demonstrated impact.

## Safe Harbor

We will not take legal action against researchers who follow this policy, report in good faith, avoid privacy violations, and do not disrupt the service.
