# Security

Last reviewed: 2026-09-23

This document separates **what is implemented** from **what is required but
not yet built**. Treat the "not built" sections as open risk, not as
description.

## Current security posture — honest summary

| Area                           | State                                               |
| ------------------------------ | --------------------------------------------------- |
| Secret handling                | Implemented and enforced                            |
| Environment validation         | Implemented                                         |
| Authorisation model            | Designed, unit tested, **not wired to any request** |
| Database integrity constraints | Implemented                                         |
| Error leakage protection       | Implemented                                         |
| Authentication                 | Provider chosen (D-0011); **not built**             |
| Session management             | **Not built**                                       |
| Rate limiting                  | **Not built**                                       |
| File upload handling           | **Not built**                                       |
| Row-level security             | **Not built**                                       |
| Audit logging                  | Tables exist; **nothing writes to them yet**        |
| CSRF protection                | **Not built** (no state-changing endpoints yet)     |
| Security headers               | Partial — CSP still missing                         |

There is currently no authentication, so there is also no authenticated attack
surface. That changes the moment auth lands, and these gaps must close with it.

## Secrets

**Implemented.**

- `.env.example` contains placeholders only.
- `.gitignore` excludes `.env` and `.env.*` while explicitly allowing
  `.env.example`.
- CI has a `secrets` job that fails the build if any `.env` file becomes
  tracked in git.
- `process.env` may be read **only** in `src/lib/env.ts`. ESLint enforces this
  across `src/**`, so a secret cannot be pulled into a component by accident.
- Environment parsing failures report the offending variable **names** only.
  Values are never echoed into logs — covered by a unit test.

Rules for everyone:

- Never commit a real credential, even temporarily, even in a branch. Git
  history is not a secret store. If one is committed, rotate it — removing the
  commit is not sufficient.
- Never place a secret behind `NEXT_PUBLIC_`. That prefix compiles the value
  into the browser bundle.
- Service-role and admin keys stay server-side. They never reach a client
  component.

## Authentication

**Provider chosen, not built.** `docs/DECISIONS.md` **D-0011** — Better Auth,
self-hosted on our own Postgres.

Security consequences of self-hosting, stated plainly: no managed provider is
absorbing credential-stuffing traffic on our behalf, and we own rate limiting,
brute-force protection, secret rotation and deployment hardening. **Rate
limiting on sign-in, registration and password reset must ship _with_
authentication, not after it.**

Sessions are database-backed and revocable by design. We deliberately do not
start with long-lived stateless JWTs: a platform holding minors' passport scans
must be able to terminate a session immediately, and a stateless token cannot
be revoked before it expires.

Requirements for whatever is chosen:

- Credentials are never stored in `users`. The table holds only
  `auth_subject`, an opaque provider identifier. No password hash column
  exists; do not add one without an explicit decision.
- Sessions must be revocable server-side.
- Session cookies: `HttpOnly`, `Secure`, `SameSite=Lax` minimum.
- Email verification before an account reaches `active`.
- The credential format must work for a native mobile client, not only a
  browser cookie.
- Brute-force protection on sign-in, with lockout or progressive delay.

## Authorisation

**Designed and unit tested. Not yet reachable from a request.**

Principles:

1. **The frontend is never the security boundary.** Hiding a button is
   presentation. Every service re-checks.
2. **Authorisation questions are answered in one place**
   (`src/server/auth/`), so a new surface cannot invent a looser rule.
3. **Services take an `Actor` explicitly.** There is no ambient current user,
   which makes it impossible to write a service that forgot to consider who is
   calling it.
4. **Least privilege.** `admin` is internal only and is excluded from public
   registration roles.

Rules already encoded and tested:

- A parent is **not** authorised merely by being a parent. Access requires an
  `active` guardianship or being named on the application.
- An agent sees only applications assigned to them, not their colleagues'.
- A school sees applications sent to _its own_ schools, and can never edit the
  applicant's own profile data.
- Application status transitions are constrained by both state and role: a
  student cannot issue their own offer; a school cannot accept one on the
  applicant's behalf.

## Sensitive documents

**Not built.** Storage provider decision open — `docs/DECISIONS.md` D-0007.

Passports, national IDs, visas and financial proof are among the most sensitive
data this platform will hold. Non-negotiable requirements:

- **Private bucket.** Never public-read. Never a predictable public URL.
- `storage_key` alone must grant nothing. Possession of the key is not
  authorisation.
- Access only via a short-lived signed URL, issued **after** a server-side
  authorisation check.
- Every issue and download written to `document_access_log`.
- Uploads validated on the server: allowlist of MIME types (PDF, JPEG, PNG),
  maximum size, and content sniffing — never trust the client-supplied
  `Content-Type` or file extension.
- Original filenames are display-only. Never interpolate one into a filesystem
  path or a storage key.
- Documents are deletable on request, subject to lawful retention.

## API security

Implemented:

- Baseline response headers (`next.config.ts`), verified as actually served:
  `X-Content-Type-Options: nosniff`, `Referrer-Policy:
strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and a
  `Permissions-Policy` denying camera, microphone and geolocation.
- `X-Powered-By` is disabled, so the framework and version are not advertised.
- Unexpected errors are logged server-side and returned as a generic 500.
  Stack traces, SQL and table names never reach a client
  (`withErrorHandling` in `src/server/http/responses.ts`).
- Error codes map to status codes in exactly one file.

Required, not built:

- Input validation with Zod on every route that accepts a body or parameters.
  (Zod is installed and used for env; no request schemas exist yet.)
- Rate limiting — sign-in, registration, password reset, document upload,
  messaging and search all need it.
- CSRF protection for cookie-authenticated state-changing requests.
- **Content-Security-Policy.** Not set. Next.js needs a per-request nonce for
  inline scripts, so a correct CSP belongs in middleware. It was left out
  rather than added as a broken directive that gives false assurance.
- `Strict-Transport-Security` — belongs at the edge/host, once deployed.
- Pagination limits on every list endpoint, so a client cannot request the
  entire table.

## Database security

Implemented:

- Integrity constraints that hold even if application code is wrong —
  see `docs/DATABASE.md`.
- Parameterised queries throughout (Drizzle). No string-concatenated SQL.
- One promotion per application enforced by a unique index, so a concurrent
  double-submit cannot stack discounts.

Required, not built:

- Row-level security as a second layer (D-0008).
- A least-privilege application database role. Local development currently uses
  an owner role; production must not.
- Connection over TLS in production.
- Backups with a tested restore. An untested backup is not a backup.

## Logging and auditability

Implemented:

- Postgres notices are suppressed in the driver, since they can echo statement
  text.
- Audit tables exist: `application_status_events`, `document_access_log`.

Required, not built:

- Something must actually write to those tables. They are currently empty by
  design, not by accident.
- Structured logging with a redaction policy. Never log: passwords, tokens,
  session identifiers, full document contents, passport numbers, or full IP
  addresses.
- Admin actions affecting other users' data must be attributable.

## Privacy

The audience is largely in the GCC, so **Saudi Arabia's Personal Data
Protection Law (PDPL)** is directly relevant, and minors are in scope because
parents arrange English education for their children.

Principles applied in the design:

- **Minimisation.** Sign-up collects as little as possible. Date of birth and
  nationality live in `student_profiles` and are collected when a course or
  visa step actually requires them, not at registration.
- **Purpose limitation.** Data collected for an application is not repurposed.
- **Explicit relationships.** A parent's access to a child's data is a
  verified, revocable database row, not an inference.
- **Data subject rights.** `owner_user_id` on documents identifies the data
  subject, distinct from whoever uploaded the file.
- **Sensitive data in URLs.** Never put personal data or document identifiers
  in a query string that will be logged by proxies and analytics.

Required, not built: a privacy notice, consent capture, a documented retention
schedule, and a working data export and erasure path.

## Deployment security

Nothing is deployed. Before anything is:

- HTTPS only, HSTS enabled.
- Secrets in the platform's secret manager, never in the repository or in build
  logs.
- Separate databases for development, staging and production. Never develop
  against production data.
- Production database not publicly reachable.
- Dependency and vulnerability scanning in CI.

## Product-integrity rules

These are compliance requirements, not style preferences:

- Bridge Knowledge must **never** represent itself as a government authority.
- It must **never** claim to grant visas, residence permits or government
  approvals. It provides support and guidance for those processes.
- School accreditations stored in `schools.accreditations` are **claims**. The
  UI must not present them as platform-verified unless the platform has
  actually verified them.

## Reporting a vulnerability

Do not open a public issue. Contact the repository owner directly.
