# Tasks

**Updated:** 2026-09-23 by Claude Code

---

## Completed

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

Nothing. The bootstrap is finished and handed off.

---

## Blocked

All of these are blocked on **D-0006, the authentication provider decision**:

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

## Next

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
- [ ] Rate limiting across auth, upload, messaging and search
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

- [ ] Decide on Saudi data residency — it narrows hosting materially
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
