# Security

Last reviewed: 2026-10-10

This document separates **what is implemented** from **what is required but
not yet built**. Treat the "not built" sections as open risk, not as
description.

## Current security posture — honest summary

| Area                           | State                                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Secret handling                | Implemented and enforced                                                                                                              |
| Environment validation         | Implemented                                                                                                                           |
| Authentication                 | Implemented, first-party (D-0017)                                                                                                     |
| Session management             | Implemented: hashed tokens in Postgres, revocable, 30-day expiry (administrators: 8 hours, 30 minutes idle, second step, D-0052)      |
| Authorisation                  | Implemented on every route, against the `Actor`                                                                                       |
| Database integrity constraints | Implemented                                                                                                                           |
| Error leakage protection       | Implemented; malformed input is a 4xx, never a 500                                                                                    |
| Input validation               | Zod in every service                                                                                                                  |
| Rate limiting                  | Sign-in (per email and address), registration, messaging, privacy requests, shared in Postgres (D-0021). Public reads are not limited |
| Bot protection                 | Rate limits plus a hidden honeypot field on registration. No CAPTCHA (no third-party script)                                          |
| Email verification             | **Not built.** Accounts are `active` on registration                                                                                  |
| School account verification    | Administrator approval of each claim (D-0022)                                                                                         |
| File upload handling           | **Not built** (no uploads exist)                                                                                                      |
| Row-level security             | **Deferred on purpose** (D-0041); least-privilege runtime role script instead                                                         |
| Audit logging                  | Status changes in `application_status_events`; security events in a redacted log; `document_access_log` unused                        |
| CSRF                           | `SameSite=Lax` session cookie plus an Origin / `Sec-Fetch-Site` check on every API write (D-0042)                                     |
| Security headers               | CSP with a per-request nonce, HSTS, nosniff, frame denial, referrer and permissions policy                                            |
| Dependency scanning            | `pnpm audit --prod --audit-level=high` in CI                                                                                          |
| Privacy notice, terms, cookies | Built (`/privacy`, `/terms`, `/cookies`); needs a legal read and the business details                                                 |
| Data requests (PDPL)           | Copy and deletion requests recorded and tracked; fulfilment is by an administrator, by hand                                           |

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
  (`signOut`, `signOutEverywhere`) and expires after 30 days (8 hours for an
  administrator, see below).
- The cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- `AuthService.actorFromCarriers()` is the only place a request becomes an
  `Actor` (the cookie is tried first, then the bearer token, D-0029; it calls
  `actorFromToken` for each, naming the carrier, and an administrator's session
  is accepted from the cookie only, D-0061).
- `admin` cannot be registered publicly, and **cannot sign in at the public form
  or get a bearer token** (D-0052): an administrator's account is answered at
  `/api/v1/auth/login` and `/api/v1/auth/token` exactly like a wrong password (same
  401, throttle and timing), so the public form is no way to test an administrator's
  password; the form carries a static pointer to `/admin/login`.
  `AuthService.issueSession` refuses the role, and a static test lists every writer
  of the `sessions` table.
- **Administrator sign-in (D-0052)** is its own flow at `/admin/login`: password,
  then an authenticator code (TOTP, RFC 6238, `node:crypto`) or a one-time recovery
  code. The password step makes a 5-minute single-use challenge (hash stored,
  at most 5 wrong codes, a database CHECK) and no session; enrolment is forced
  before the first session, and setup needs the one-time enrolment code that
  `pnpm admin:promote` / `admin:reset-2fa` print once (hashed, 24 hours; it is spent
  when enrolment COMPLETES, so an interrupted setup retries with the same code).
  Secrets are AES-256-GCM under a key HKDF-derived from `ADMIN_2FA_KEY` and bound
  to the user id; recovery codes are HMAC-SHA-256 under a second derived key, single use;
  the last accepted TOTP step is stored (no replay). **With `ADMIN_2FA_KEY`
  missing or malformed administrator sign-in refuses; it never skips the second
  step.** Limits, counted on failures: 5 password attempts per email and address per 15
  minutes, 20 per address per hour, an email-wide ceiling of 30 an hour that does not
  refuse the right password; 5 wrong codes per account and address per 10 minutes
  (reserved atomically before the code is looked at, so a parallel burst cannot
  exceed it), and **an account-wide cap of 20 wrong authenticator codes a day across
  all addresses**: past it the authenticator path refuses even a correct code until
  the window ends, while a one-time recovery code still signs in and
  `admin:reset-2fa` remains the last resort; the first refusal is audited. Sessions: 8 hours absolute, 30 minutes
  idle, cookie only, and they must carry `sessions.two_factor_at` (a role changed
  in the database by hand does not make a password session an administrator's).
  `POST /api/v1/admin/auth/password` needs the current password and a current
  code and ends every session. `admin_audit_events` is append-only (trigger, and
  `REVOKE` in `scripts/sql/app-role.sql`) and holds no address, email, password
  or code. `user_id` is ON DELETE SET NULL, so the `REVOKE UPDATE, DELETE` in
  `scripts/sql/app-role.sql` is mandatory in production. Known limits: a wide
  password-holder can, with 20 wrong guesses, shut the authenticator path for the owner
  for up to a day and make them spend a recovery code (a deliberate trade, audited;
  the alternative is unlimited guessing); a sustained guesser still has about 2% a
  year of landing a valid code, which is why the password and the audit matter;
  no email means no password reset; the audit table has no viewer yet; with
  `SECURITY_LOG_KEY` unset, audit fingerprints do not correlate across restarts.
- **Trusted proxy (owner/deploy item).** `clientIp()` reads `x-real-ip` and
  `x-forwarded-for`, trustworthy only behind a proxy that overwrites them (Vercel
  does). Anywhere else a client can forge them and rotate its rate-limit keys,
  including the administrator limits above.
- The first administrator can be made from `/admin/bootstrap` while
  `ADMIN_BOOTSTRAP_TOKEN` is set and no administrator exists (advisory lock,
  constant-time token compare, 5 FAILED tries per address per hour and 20 in all per
  hour for failures that had the right token; both are reserved atomically before
  anything is checked and given back when the details are right, so re-entering an
  interrupted setup never locks the person out; otherwise a plain 404). **The token is
  single-use:** a keyed fingerprint and a key-independent digest of it are written
  to the audit trail, and the same token is refused afterwards, even if every
  administrator is erased or `ADMIN_2FA_KEY` is rotated. An interrupted setup can be
  resumed with the same token and the account's password for 24 hours, until
  enrolment completes; an enrolment code issued after the bootstrap
  (`admin:reset-2fa`, `admin:promote`) closes that path, so the code is then the
  only door. Remove the token after first use anyway; or with `pnpm admin:promote <email>`. If both the
  authenticator and the recovery codes are lost: `pnpm admin:reset-2fa <email>`
  (database access; on production only with the owner's explicit approval).
- A native app gets the same session token from `POST /api/v1/auth/token`
  (sent with `Cache-Control: no-store`) and sends it as
  `Authorization: Bearer` (D-0024). When both are present the cookie is
  tried first and the bearer token second, so a stale cookie cannot hide a
  valid token; logout revokes both (D-0029). Browsers never attach that
  header on their own, so it adds no CSRF exposure. `/auth/register` never
  echoes a token.
- `POST /api/v1/auth/logout-all` revokes every session on the account, for
  a lost phone.
- Rate limiting covers sign-in, registration (per client address),
  messaging (per sender) and privacy requests (per person), counted in
  Postgres so it holds across instances (D-0021). Sign-in is limited per
  email **and** client address together, so a stranger who knows an email
  cannot lock its owner out. There is no limit per email across all
  addresses, because any such limit is a lock-out tool for a stranger (found in
  review). A guesser who rotates addresses is slowed by the cost of each scrypt
  check; the next step, telling the owner about failed attempts, needs email.
- Registration carries a honeypot field a person never sees. A request that
  fills it is refused and logged. There is deliberately no CAPTCHA: it would
  mean a third-party script on the sign-up page.
- A person agrees to the terms and privacy notice with a checkbox at
  registration; the time and the version (`LEGAL_VERSION`) are stored on the
  account. The field is optional in the API so a native client with its own
  consent screen can send it.

Known and accepted:

- **Registration says whether an email has an account** (a 409 for a
  taken email), as most sign-up forms do. It is rate-limited per client
  address. The link-request endpoints add nothing to it: they answer the
  same either way, and the sender sees a link only once the student has
  accepted it (D-0027).

Open, and each is a launch blocker:

- **No email verification.** Accounts are `active` immediately. Needs the
  transactional email provider (`docs/TASKS.md`).
- **No password reset.** Same dependency. When it is built it must: store
  only a hash of the reset token; make it single-use and valid for an hour or
  less; answer identically whether or not the email has an account; rate limit
  requests per email and per address; and call `signOutEverywhere` when the
  password changes. The same applies to a "change password" form, which does
  not exist yet.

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

Also implemented (2026-10-10, D-0042):

- **Content-Security-Policy with a per-request nonce** from `src/proxy.ts`:
  no inline or eval scripts, `frame-ancestors 'none'`, `object-src 'none'`.
  Verified in a real browser on the key pages with no violations.
- **Cross-site writes to `/api/*` are refused** (Origin / `Sec-Fetch-Site`),
  unconditionally (no request header can skip it). Native apps send neither
  header and are unaffected; a token-only request (no cookie) is let through
  whatever its Origin, for app wrappers.
- `Strict-Transport-Security`, two years, `includeSubDomains`, no `preload`.
- Request bodies (JSON, and the language form) are capped at 64 KiB (413).
- `/api/v1/health` returns only status words in public, no counts or latency.
- No CORS headers are set, so browsers refuse cross-origin reads. The native
  apps do not use CORS.

Required, not built:

- Rate limiting on public reads (search), best done at the edge.
- Pagination on the applicant and school application lists, and on the
  shortlist. They return every row for their owner today.

## Database security

Implemented:

- Integrity constraints that hold even if application code is wrong —
  see `docs/DATABASE.md`.
- Parameterised queries throughout (Drizzle). No string-concatenated SQL.
- One promotion per application enforced by a unique index, so a concurrent
  double-submit cannot stack discounts.

Implemented:

- A least-privilege runtime role: `scripts/sql/app-role.sql`, set up as in
  `docs/DATABASE.md`. These history tables are append-only for it, by a
  revoked privilege and not only by a trigger: `application_status_events`,
  `document_access_log`, `ai_agent_events`, `complaint_events`,
  `admissions_events`, `knowledge_article_versions`,
  `ai_integration_checks`, `price_change_events`, `care_task_events` and
  `marketing_draft_events`. A trigger can be switched off from inside the
  session that runs it (the agent event log has a purge switch for the test
  suite); a revoked privilege cannot. Still open: `ai_agent_approvals`,
  `ai_agent_executions` and `data_requests` can be deleted from by the role
  (their rows are changed in normal use, so they are guarded by triggers and
  constraints only). The script was run against a migrated database as that
  role and refused DELETE, TRUNCATE, DROP and CREATE. The integration suite
  was last run as that role before the agent tables existed; the cleanup
  helpers there use the purge switch and would need the owner's connection.
  **Applying it to production is the owner's step** and has not been done by
  the code.

Deferred on purpose:

- Row-level security (D-0041). The access rule stays in the application layer.

Required, not built:

- Connection over TLS in production.
- Backups with a tested restore. An untested backup is not a backup.

## Logging and auditability

Implemented:

- Postgres notices are suppressed in the driver, since they can echo statement
  text.
- Audit tables exist: `application_status_events`, `document_access_log`,
  `admin_audit_events` (administrator sign-in, append-only, D-0052).

- `src/server/security/security-log.ts` writes one JSON line per security
  event (failed and rate-limited sign-in, rate-limited registration, a bot
  caught by the honeypot, failed and rate-limited administrator sign-in, the
  bootstrap being used, sign-out everywhere, a school claim decision, a
  privacy request). Users and addresses appear only as 12-character keyed
  digests (HMAC-SHA-256, key `SECURITY_LOG_KEY` or a random per-process key),
  so a digest cannot be reversed by trying every IPv4 address; there is no
  free-form field for an email or token to slip into. Unexpected database
  errors are logged without their SQL and parameters (`describeForLog`), which
  contain what people typed.
- The rate-limit counters in Postgres are keyed on the raw email and address
  for a short time, and the privacy notice says so. They are not in the log.
  Admin claim decisions are attributable by digest here and by
  `decided_by_user_id` in the database.

Required, not built:

- Something must actually write to `document_access_log`. It is empty by
  design until documents exist.
- Log shipping and alerting: the lines go to standard output only.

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

Built (2026-10-10): the privacy notice, terms of use and cookie notice
(`/privacy`, `/terms`, `/cookies`, English and Arabic); consent at
registration (checkbox, time and version stored); the Privacy requests page
and API (`/account/privacy`, `/api/v1/account/data-requests`), with a
one-open-request-per-kind database constraint; administrators list and answer
requests at `/api/v1/admin/data-requests`. The answer is shown to the person.

Required, not built: a documented retention schedule; a fulfilment tool (an
administrator erases or exports by hand today, and must weigh what a school has
already received); the controller's identity, address, contact email and
governing law on the notices; a legal review of the notice and terms. The
notices state only what the code does, and must be changed in the same pull
request as any change to what is collected.

## Deployment security

Nothing is deployed. Before anything is:

- HTTPS only, HSTS enabled.
- Secrets in the platform's secret manager, never in the repository or in build
  logs.
- Separate databases for development, staging and production. Never develop
  against production data.
- Production database not publicly reachable.
- Dependency and vulnerability scanning in CI (done: `pnpm audit --prod
--audit-level=high`; `pnpm.overrides` carry patches for transitive packages).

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

## The 2026-10-10 security checklist, answered for this product

A long generic checklist was applied to this site. Each item is one of:

- **Done before.** Authorisation on the server against the `Actor`; record
  scoping (`canAccessApplication`); scrypt password hashing; Drizzle
  parameterised queries; strict Zod validation; HttpOnly, SameSite, Secure
  session cookie with hashed, revocable tokens; sign-in without an
  enumeration oracle; prices computed and stored server side; escaped output
  (no `dangerouslySetInnerHTML`); secrets kept server side (`NEXT_PUBLIC_`
  rule, ESLint, CI job); alt text enforced by a database constraint.
- **Built now.** Dependency patches and CI audit; HSTS; CSP with nonce; Origin
  check on API writes; body-size cap; sign-in keyed on email and address;
  honeypot; security event log; trimmed health response; least-privilege role
  script; terms checkbox; legal pages; privacy requests; robots, sitemap,
  noindex on private pages, canonical and preview image.
- **Not applicable (nothing to protect).** Vendor API keys or a public database
  key (own Postgres, no vendor keys); a leaked Git secret (history checked:
  only `.env.example` was ever committed); payment webhooks, refunds and
  payment-time prices (no payments are taken); prompt injection and AI usage
  caps (no AI feature); upload restrictions (no uploads; the rules are written
  above for when they exist); directory listing (platform); a default admin
  route (the one admin page is role gated, `/dev` is not served in
  production); email unsubscribe (no email is sent); a cookie banner (essential
  cookies only); column encryption (no documents or high-risk fields stored).
- **Deferred or waiting.** Row-level security (D-0041). Password reset, email
  verification and any email (needs a provider). Change-password (does not
  exist; requirement recorded above). The business details and legal review.
  Applying the database role to production.
