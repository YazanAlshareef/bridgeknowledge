# Security

Last reviewed: 2026-09-28

This document separates **what is implemented** from **what is required but
not yet built**. Treat the "not built" sections as open risk, not as
description.

## Current security posture — honest summary

| Area                           | State                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| Secret handling                | Implemented and enforced                                                                       |
| Environment validation         | Implemented                                                                                    |
| Authentication                 | Implemented, first-party (D-0017)                                                              |
| Session management             | Implemented: hashed tokens in Postgres, revocable, 30-day expiry                               |
| Authorisation                  | Implemented on every route, against the `Actor`                                                |
| Database integrity constraints | Implemented                                                                                    |
| Error leakage protection       | Implemented; malformed input is a 4xx, never a 500                                             |
| Input validation               | Zod in every service                                                                           |
| Rate limiting                  | Sign-in, registration and messaging, shared in Postgres (D-0021). Public reads are not limited |
| Email verification             | **Not built.** Accounts are `active` on registration                                           |
| School account verification    | Administrator approval of each claim (D-0022)                                                  |
| File upload handling           | **Not built** (no uploads exist)                                                               |
| Row-level security             | **Not built** (D-0008)                                                                         |
| Audit logging                  | Status changes recorded in `application_status_events`; `document_access_log` unused           |
| CSRF                           | `SameSite=Lax` session cookie; Origin check on the one sessionless form route                  |
| Security headers               | Partial: CSP and HSTS still missing                                                            |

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

**Implemented, first-party** (`docs/DECISIONS.md` **D-0017**, which
supersedes the Better Auth choice in D-0011).

- Passwords hashed with scrypt from `node:crypto`, cost parameters stored
  with each hash (`src/server/auth/password.ts`), in `user_credentials`,
  never in `users`.
- Sessions are opaque random tokens. Only a SHA-256 hash is stored, so a
  database leak does not yield usable sessions. Each session can be revoked
  (`signOut`, `signOutEverywhere`) and expires after 30 days.
- The cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- `AuthService.actorFromTokens()` is the only place a request becomes an
  `Actor` (the cookie is tried first, then the bearer token, D-0029; it calls
  `actorFromToken` for each).
- `admin` cannot be registered publicly.
- A native app gets the same session token from `POST /api/v1/auth/token`
  (sent with `Cache-Control: no-store`) and sends it as
  `Authorization: Bearer` (D-0024). When both are present the cookie is
  tried first and the bearer token second, so a stale cookie cannot hide a
  valid token; logout revokes both (D-0029). Browsers never attach that
  header on their own, so it adds no CSRF exposure. `/auth/register` never
  echoes a token.
- `POST /api/v1/auth/logout-all` revokes every session on the account, for
  a lost phone.
- Rate limiting covers sign-in (per email), registration (per client
  address) and messaging (per sender), counted in Postgres so it holds
  across instances (D-0021).

Known and accepted:

- **Registration says whether an email has an account** (a 409 for a
  taken email), as most sign-up forms do. It is rate-limited per client
  address. The link-request endpoints add nothing to it: they answer the
  same either way, and the sender sees a link only once the student has
  accepted it (D-0027).

Open, and each is a launch blocker:

- **No email verification.** Accounts are `active` immediately. Needs the
  transactional email provider (`docs/TASKS.md`).
- **No password reset.** Same dependency.

## Authorisation

**Implemented and enforced on every route**, in the service layer.

Principles:

1. **The frontend is never the security boundary.** Hiding a button is
   presentation. Every service re-checks.
2. **Authorisation questions are answered in one place**
   (`src/server/auth/`), so a new surface cannot invent a looser rule.
   `canAccessApplication` is the one rule for applications, and messaging
   uses it too. A private copy of it in `ApplicationService` had drifted and
   let a school act as the applicant; it was removed (2026-09-28).
3. **Services take an `Actor` explicitly.** There is no ambient current user,
   which makes it impossible to write a service that forgot to consider who is
   calling it.
4. **Least privilege.** `admin` is internal only and is excluded from public
   registration roles.
5. **"Not found", not "forbidden", to a stranger.** Someone who may not read
   an application is told it does not exist, so a guessed id cannot confirm
   that one does.

Rules encoded and tested (unit and integration):

- A parent is **not** authorised merely by being a parent, nor by being
  recorded on an application. Access requires an `active` guardianship,
  which only the student can grant, checked on every request (D-0023,
  D-0027). A parent who applied as themselves is that application's
  student.
- A declined or ended link cannot be asked for again for 7 days, so an
  adult cannot press a student with repeated requests (D-0027).
- An agent sees only applications assigned to them, not their colleagues'.
  An assigned agent may also update and move the application, as the state
  machine's agent rows allow, and only an account with the `agent` role gets
  that access through the assignment. An agent is assigned only by starting
  an application for a student who accepted its link (D-0026), and never
  sees the student's other applications. Revoking the link removes the
  agent from all of that student's applications in the same transaction.
- A school sees applications sent to _its own_ schools once they are
  submitted (never before submission, even if the draft is later
  cancelled; in a read, a list or a message thread), can move them
  through review and offer, and can never edit the applicant's details or
  mark the applicant's own journey steps.
- Application status transitions are constrained by both state and role: a
  student cannot issue their own offer; a school cannot accept one on the
  applicant's behalf.
- A message thread is readable and writable by exactly those who may read
  the application (D-0020).

School accounts claim a listing and wait: a claim grants nothing until an
administrator approves it (D-0022). How well the administrator checks is a
human process; the code enforces only that someone did.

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

- Every service validates its input with a strict Zod schema; unknown
  fields are refused, not ignored.
- Request bodies are read with `readJsonBody`: malformed JSON is a 422.
- Redirect targets from the query string go through `safeReturnPath`, which
  resolves them with the WHATWG URL parser and refuses any other origin.
- The one route that acts on a sessionless form post (the language switch)
  checks `Origin` (`isSameOriginRequest`).
- The search endpoint caps page size at 50.

Required, not built:

- Rate limiting on public reads (search), best done at the edge.
- **Content-Security-Policy.** Not set. Next.js needs a per-request nonce for
  inline scripts, so a correct CSP belongs in middleware. It was left out
  rather than added as a broken directive that gives false assurance.
- `Strict-Transport-Security` — belongs at the edge/host, once deployed.
- Pagination on the applicant and school application lists, and on the
  shortlist. They return every row for their owner today.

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

### AI agent activity (D-0036)

- The control room is admin-only; non-admins get a 404 page and a 403 from the
  API. Reports come only from a `system` actor that no route can construct.
- Sensitive agent actions require a person's approval, enforced server-side by
  a single conditional UPDATE that spends the approval before the action runs.
  An agent cannot approve its own request.
- Event and summary text is redacted before it is stored (bearer tokens, JWTs,
  provider keys, URL credentials, card numbers, emails masked, phone numbers).
  This is pattern-based and best effort: agents must still avoid sending
  personal data.
- Untrusted text an agent handles (task descriptions, tool output) is rendered
  as text only, isolated with `<bdi>`, never as markup.
- The Sales Advisor (D-0037) is public like the catalogue it reads, rate
  limited per client address (20 per 10 minutes), validates its input with
  Zod (strict), never stores or forwards the free-text goals, and discards a
  model's wording unless it adds nothing (unknown school, new number or a
  promise). Only structured fields and catalogue facts reach a model; school
  descriptions and accreditations (school-written text) are not sent.
- Public agent endpoints (`/api/v1/advisor`, `/api/v1/support/answer`) are limited per
  client address (a real IP only) **and** for the whole endpoint, so a missing or
  rotated address cannot lift the limit; redaction normalises Unicode digits before
  matching and never returns more than its cap; a model's wording is checked after
  invisible characters, diacritics and other scripts' digits are folded away, and is
  rejected if it carries a link, an address, a phone number or a promise.
- Support (D-0038): the support agent never stores a question's text; a support
  case is created only by its author, masks secrets and card numbers, attaches an
  application only if the author can already open it (a missing and a foreign
  application are indistinguishable), and is readable by its author and
  administrators only. Customers see only verified, public knowledge articles.
- Complaints (D-0039): filed only by the signed-in person about themselves, rate
  limited, secrets and card numbers masked, an attached application must be one the
  person can open. The agent's draft and severity are staff-only and are not in the
  author's projection; the author sees status and the staff-written reply, and loses
  the reply if they lose access to the attached application. The agent has no send
  or refund tool.
- Admissions (D-0040): administrators only, in the service and on every route. The
  agent has no send tool and there is no email integration, so the platform sends no
  message to a college. A draft is built from the application and the published
  catalogue, holds no student name, date of birth or contact (placeholders staff must
  replace), and states no requirement or outcome. The Control Room records only the
  application reference. The approved text is frozen by a trigger; approval names a
  person and the time.
- `GEMINI_API_KEY` is read only in `src/lib/env.ts`, sent in a request header
  (never a URL) and never echoed: provider errors carry a kind, not a body.
- Not built: machine authentication for out-of-process agents, retention and
  purge job for events, rate limiting on the admin agent routes.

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
