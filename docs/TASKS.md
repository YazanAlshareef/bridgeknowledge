# Tasks

**Updated:** 2026-09-23 by Claude Code

---

## Completed

- [x] **School search and discovery UI** — service, `GET /api/v1/schools`,
      `GET /api/v1/schools/[slug]`, ten presentational components, school
      images with required alt text, per-currency prices. 52 integration tests
      against real PostgreSQL, clean and seeded.

**Project bootstrap** (Claude Code, 2026-09-23)

- [x] Inspected the repository; preserved the existing `README.md` and `.gitattributes`
- [x] Chose and documented the stack (D-0001)
- [x] Next.js 16 + TypeScript + Tailwind 4 scaffold
- [x] Portable service-layer architecture (D-0002), **enforced by ESLint**
- [x] Domain vocabularies as a single source of truth (D-0003)
- [x] PostgreSQL schema: 22 tables, 16 enums, 15 check constraints
- [x] Initial migration generated and verified against a real database
- [x] Application status state machine with role rules
- [x] Authorisation model: `Actor`, access predicates
- [x] Error taxonomy and HTTP mapping
- [x] Validated environment handling; `process.env` locked to one file
- [x] Health service + `GET /api/v1/health`, verified against live Postgres
- [x] Design token scaffold and two UI primitives
- [x] Placeholder homepage
- [x] Baseline security headers, verified as served
- [x] Idempotent catalogue seed, **verified by running it twice**
- [x] 39 unit tests, 8 integration tests, 3 end-to-end tests — all passing
- [x] Lint, format, typecheck, production build all clean
- [x] `docker-compose.yml` for local Postgres
- [x] GitHub Actions CI: static checks, migrations + schema-drift guard,
      integration, e2e, secret hygiene
- [x] All documentation in `docs/`, plus `AGENTS.md` and `CLAUDE.md`

---

## In progress

Nothing. School search and the discovery UI are merged; authentication is the
next piece of work and it is a decision already made (D-0011), not a blocked
one.

---

## Blocked

**D-0006 is closed** — the provider is chosen (D-0011: Better Auth,
self-hosted). These now depend on authentication being _implemented_, not
decided:

- [ ] Registration for the four public roles
- [ ] Login, logout, session refresh
- [ ] `actorFromRequest()` — the missing link between an HTTP request and the
      already-tested authorisation model
- [ ] Student and parent profile management
- [ ] Guardianship request and verification flow
- [ ] Application creation and status management
- [ ] Agent, school and admin dashboards
- [ ] The required end-to-end journey test
      (register → login → browse → apply → view status)

Blocked on **D-0007, the file storage decision**:

- [ ] Document upload, download and review

Blocked on **D-0009, the deployment decision**:

- [ ] Staging environment
- [ ] Production deployment

---

## Next — assigned

Ordered by what unblocks the most. One task each; do not pick up another
agent's lane.

### Task 0 — human developer (blocks everything)

**Merge `claude/bridge-knowledge-setup-gzkex6` into `main`.**

`main` is currently an empty stub. Any agent that clones this repository sees
nothing and will reasonably build a stack from scratch. That is how conflicting
architectures get created. Nothing below is safe to start until `main` carries
the canonical architecture.

The residency question is now answered (D-0012) and needs no input from you
to proceed. Two things do need you, before real users exist:

- **Saudi-qualified legal review.** D-0012 is an engineering assessment, not
  legal advice. Confirm the transfer mechanism, the SCC template and the rules
  covering minors.
- **A transactional email provider**, needed for verification and password
  reset. It will process personal data, so it falls under the same transfer
  analysis.

### Task 1 — Quinn: authentication, starting with a spike

The provider is decided (**D-0011**: Better Auth, self-hosted). Build it.

**Step 0 — spike before you build.** Nothing about Better Auth is yet proven in
this repository. Prove, in a throwaway branch:

1. The Drizzle adapter generates its tables into a migration cleanly.
2. Email/password sign-up and sign-in work.
3. **The bearer-token round-trip works** — sign in, receive the token in a
   response header, call a protected `/api/v1/` route with
   `Authorization: Bearer …`, get a verified subject back.

If (3) does not work, stop and report. It is the constraint the whole decision
rests on, and it is better to find that out in a spike than after the build.

**Then build, in order:**

1. `actorFromRequest()` in `src/server/auth/` — **the only code in the system
   that parses a credential.** Bearer header or cookie → verified subject →
   `users` row by `auth_subject` → load `schoolIds` and `guardedStudentIds`
   (**active guardianships only**) → `Actor`. Any failure returns the anonymous
   actor, never a partial one.
2. Registration for the four public roles. **`admin` must not be publicly
   registerable** — see `PUBLIC_REGISTRATION_ROLES`.
3. Login, logout, session revocation.
4. **Rate limiting on sign-in, registration and password reset. Not optional,
   and not a follow-up task.** Self-hosting means no provider absorbs
   credential stuffing for us.
5. Tests: the refusal cases, not just the happy path. An expired session, a
   revoked session, a bearer token for a deleted user, a `pending_verification`
   account attempting a protected action.

**Do not** add a password hash column to `users`. Better Auth owns its own
tables; they join to ours on `auth_subject` and nothing else.

**Do not** introduce a second authorisation model. Better Auth answers "who is
this?"; the existing `Actor` predicates keep answering "what may they do?".

### Task 2 — Quinn: school search, end to end

Chosen because it is **the largest feature that needs no authentication**, so
it can proceed in parallel with the auth decision.

Deliverable:

1. `src/server/services/school-search.service.ts` — takes an `Actor`
   (anonymous is valid here), filters by country, city, course type, price
   range and duration. Paginated, with a hard maximum page size.
2. `GET /api/v1/schools` and `GET /api/v1/schools/[slug]` — thin route
   handlers over that service.
3. Zod schemas validating every query parameter. Reject unknown values rather
   than ignoring them.
4. Unit tests for the filter logic; integration tests against the seeded
   catalogue.

Rules: published schools and courses only — never return `draft` or `archived`
to an anonymous caller. Prices stay integer minor units; do not convert
currencies. No UI — that is Gemini's.

### Task 3 — Gemini: design the discovery surface

Deliverable, as designs plus components in `src/components/ui/`:

1. School search results — card or row, price, city, course types,
   accreditation claims.
2. Filter panel — country, city, course type, price, duration. Must work on a
   phone.
3. School detail page layout — courses, accommodation, about.
4. Empty, loading and error states. These are part of the design, not
   afterthoughts.

Rules:

- Token values in `globals.css`. No hard-coded colours in components.
- Use logical CSS properties (`ms-*`, `me-*`, `ps-*`, `pe-*`) now. Arabic and
  RTL are a core requirement and retrofitting them is painful.
- Accreditations are **claims supplied by schools**. Do not design a UI that
  presents them as platform-verified.
- Seeded schools and prices are invented. Do not present them as real.
- **Do not import an AI Studio scaffold.** Visual ideas only — its stack
  choices are exactly what D-0010 forbids.

---

## Next — backlog order after the above

Ordered. The first item unblocks the most.

1. **Decide the auth provider** (D-0006). One hard constraint: the credential
   must work for a native mobile client, not only a browser cookie.
2. **Implement `actorFromRequest()`** and wire it into the API layer.
3. **Registration and login** for student, parent, school, agent. `admin` must
   not be publicly registerable.
4. **Rate limiting** on authentication endpoints — before any of it ships.
5. **School search** — country, city, price, course type, duration filters.
   This is the largest feature that does **not** need auth, so it can run in
   parallel if two agents are working.
6. **School and course detail pages.**
7. **The end-to-end journey test.** Treat this as the acceptance criterion for
   the phase, not an afterthought.

---

## Future

**Product**

- [ ] Shortlisting and side-by-side comparison
- [ ] Application submission with a deliberately short first step
- [ ] Journey stage tracking UI
- [ ] Messaging
- [ ] Promotion code redemption (schema exists; no logic yet)
- [ ] Family discount evaluation
- [ ] Accommodation selection
- [ ] School self-service course management
- [ ] Admin moderation of school listings

**Internationalisation** — not cosmetic; a core audience requirement

- [ ] Arabic translations
- [ ] RTL layout, dynamic `<html dir>`
- [ ] Locale-aware number, date and currency formatting
- [ ] Use logical CSS properties in new components **now**, to avoid a painful
      retrofit later

**Security hardening** — must land with authentication, not after it

- [ ] Zod request validation on every route
- [ ] Rate limiting across upload, messaging and search
      (auth rate limiting ships **with** Task 1, not here)
- [ ] CSRF protection
- [ ] Content-Security-Policy via middleware (needs a per-request nonce)
- [ ] HSTS at the edge, once deployed
      (other baseline headers are done — see `next.config.ts`)
- [ ] Row-level security (D-0008)
- [ ] Least-privilege application database role
- [ ] Write to the audit tables — they exist and are empty
- [ ] Structured logging with a redaction policy
- [ ] Privacy notice, consent capture, retention schedule
- [ ] Data export and erasure path (PDPL)

**Quality**

- [ ] Security test suite (privilege escalation, direct object reference)
- [ ] Pagination limits on every list endpoint
- [ ] Accessibility audit
- [ ] Performance budgets

**Platform**

- [x] Decide on Saudi data residency — settled in D-0012
- [ ] Choose the hosting platform (D-0009), consistent with D-0012
- [ ] Choose a transactional email provider (needed by Task 1)
- [ ] Staging environment
- [ ] Backups with a **tested** restore
- [ ] Error tracking and uptime monitoring
- [ ] Mobile API review before native work begins

---

## Explicitly out of scope for v1

Real airline APIs · government visa integrations · payment infrastructure ·
large-scale messaging infrastructure · recommendation AI · advanced analytics ·
native mobile apps.

Use realistic simulated data where an external system does not exist yet.
