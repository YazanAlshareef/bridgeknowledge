# Decisions

Architectural and product decisions, newest first. Each records what was
decided, why, when, and what it costs.

A decision recorded here is not permanent. If you supersede one, add a new
entry that says so rather than editing history.

---

## D-0010 — Canonical architecture, and rulings on contested choices

**Status:** Accepted
**Date:** 2026-09-23
**Supersedes:** nothing. Consolidates D-0001 through D-0009.

### Why this record exists

A multi-agent audit was requested on the assumption that Quinn, Claude and
Gemini had landed conflicting architectures. **The audit found no conflict,
because only one agent has ever committed to this repository.** Full evidence
in `docs/PROJECT_STATE.md`.

So this is not a reconciliation of past work. It is a set of **binding
rulings made in advance**, so that the next agent to open the repository finds
the answer already written instead of choosing for themselves. Every option
below was contested in the request; each is now settled.

### The rulings

| Question                | Ruling                                         | Status  |
| ----------------------- | ---------------------------------------------- | ------- |
| Web framework           | **Next.js (App Router)**                       | Settled |
| Frontend build          | Next's own toolchain. **Not Vite + React SPA** | Settled |
| Database                | **PostgreSQL 15+**                             | Settled |
| ORM                     | **Drizzle**. Not Prisma                        | Settled |
| Business logic location | **`src/server/` only**                         | Settled |
| API                     | **Versioned REST at `/api/v1/`**               | Settled |
| Authorisation           | **Application layer, `Actor`-based**           | Settled |
| RLS                     | Deferred as a second layer (D-0008)            | Open    |
| Auth provider           | **Not chosen** — constrained below             | Open    |
| Canonical branch        | `main`, once this branch merges                | Settled |

### Next.js over Vite + React — the actual reasoning

This deserves a real argument rather than "it is what exists".

**The case for Vite + React is genuine.** An SPA cannot render on the server,
so it is physically incapable of hiding business logic in a server component.
The API boundary enforces itself. It would also make the web client and a
future React Native client structurally identical — both are pure API
consumers. That is a real architectural benefit and it is the strongest
argument against the choice made here.

**It loses on a product requirement, not a technical preference.** Bridge
Knowledge is discovery-led. Destination, city, school and course pages are the
top of the funnel — a family in Riyadh searching for English schools in London
has to be able to find us. An SPA renders that content client-side and indexes
poorly. Server rendering of the discovery surface is a commercial requirement
for this product in a way it would not be for, say, an internal dashboard.

**The cost of this choice is acknowledged, not waved away.** Next.js makes it
easy to put business logic in a server component or server action, where a
native client can never reach it. That is the single most likely way this
architecture degrades. It is mitigated by two things and neither is optional:

1. The ESLint boundary that stops `src/server/**` importing `next` or `react`.
2. The rule that pages and routes call services — they never query the
   database directly and never hold business rules.

Lint enforces the first. Only review enforces the second. Treat a pull request
that puts a business rule in `src/app/` as a defect, however small it looks.

### Drizzle over Prisma

Settled in D-0001 and restated here because it was contested. Drizzle's schema
is plain TypeScript, its migrations are reviewable SQL, and it ships no
separate engine binary. The schema, one migration and eight integration tests
already depend on it. Prisma is a fine tool; switching now would cost the
entire data layer and buy nothing this product needs.

### Authentication — the one genuinely open choice

Deliberately still open (D-0006), with one binding constraint that removes most
of the argument:

> The credential must be usable by a native Android and iOS client, not only a
> browser cookie.

That single constraint rules out cookie-session-first web libraries as the
primary mechanism. Whatever is chosen must issue a bearer token the mobile apps
can hold and refresh, and the server must be able to derive a verified user
identity per request from it.

`users.auth_subject` is provider-neutral and there is no password hash column.
Do not add one without superseding this record.

### Mobile readiness — the test to apply

Before merging anything, ask: **could an Android app call this?**

If a capability is only reachable by rendering a page or invoking a server
action, the answer is no, and the work is not finished. Every user-facing
capability must be reachable through `/api/v1/`.

### Consequences

- The frontend choice is **reversible at moderate cost**; the service layer is
  framework-agnostic, so replacing Next.js later would not touch business
  logic. This is why the decision is safe to make now.
- The data layer choice is **expensive to reverse**. Treat it as fixed.
- Two architectures must never coexist. An agent who believes a ruling here is
  wrong should open a pull request that supersedes this record with reasoning —
  not build the alternative alongside it.

---

## D-0009 — Deployment target deferred

**Status:** Open
**Date:** 2026-09-23

**Decision.** No hosting platform, domain or production database has been
chosen. Nothing is deployed.

**Reason.** Deployment shape depends on the auth and storage decisions (D-0006,
D-0007) and on whether the platform ends up needing data residency inside Saudi
Arabia. Choosing now would likely be rework.

**Consequences.** The app builds as a standard Next.js application needing
Postgres 15+. `GET /api/v1/health` is ready to serve as a readiness probe.
Nothing in the codebase assumes a particular host.

**Open question for the owner:** does Bridge Knowledge need Saudi data
residency? This materially narrows the hosting options and should be settled
before the platform is chosen.

---

## D-0008 — Row-level security planned, not implemented

**Status:** Open
**Date:** 2026-09-23

**Decision.** Authorisation is currently enforced in the application layer
only. Postgres RLS is intended as a second layer but is not written.

**Reason.** RLS policies need a stable notion of "the current user" inside the
database session, which depends on the auth provider (D-0006). Writing policies
now would mean rewriting them.

**Consequences.** Today the database enforces _integrity_ and the application
enforces _access_. A bug in the application layer is currently not caught by a
second layer. Documentation must not claim this system has RLS.

---

## D-0007 — File storage provider deferred

**Status:** Open
**Date:** 2026-09-23

**Decision.** No object storage provider chosen. The `documents` table stores
metadata and an opaque `storage_key`; no upload path exists.

**Reason.** The security requirements are fixed regardless of provider
(private bucket, signed URLs, server-side authorisation, access logging), so
the provider choice can wait without blocking the data model. Choosing it
alongside auth is likely to be cheaper.

**Consequences.** Document upload is not buildable until this is settled. The
schema does not need to change when it is.

---

## D-0006 — Authentication provider deferred

**Status:** Open
**Date:** 2026-09-23

**Decision.** Authentication is not implemented and no provider is chosen. The
schema is provider-neutral: `users.auth_subject` holds an opaque subject
identifier and there is no password hash column.

**Reason.** This is the most consequential remaining choice and it has a hard
constraint the obvious options split on: the credential must work for a
**native mobile client**, not only a browser cookie. Cookie-centric web session
libraries make native clients awkward; token-issuing managed providers do not.

Implementing a placeholder auth system now would mean either migrating user
accounts later or building password handling we did not need to build — both
worse than waiting one decision.

**Consequences.** Nothing currently constructs an authenticated `Actor` from a
request. The `Actor` type, the authorisation predicates and their tests exist
and are ready to be wired up. Registration, login, sessions, dashboards and
applications are all blocked on this.

**This is the single highest-priority open decision.**

---

## D-0005 — Money as integer minor units

**Status:** Accepted
**Date:** 2026-09-23

**Decision.** Prices are stored as an `integer` in the currency's minor unit
plus an ISO 4217 `char(3)` code. Percentages are basis points (1000 = 10%).

**Reason.** Floating point loses money and cannot be compared or summed
reliably. Multi-currency is unavoidable here — schools quote in GBP, EUR, CAD
and AUD — so an amount without a currency is meaningless.

**Consequences.** Every price needs formatting at the presentation layer.
Currency conversion, when added, must be explicit and its rate recorded.
Check constraints enforce non-negative amounts and bound percentage discounts
at 100%.

---

## D-0004 — Constraints in the database, not only in TypeScript

**Status:** Accepted
**Date:** 2026-09-23

**Decision.** Real invariants are Postgres check constraints, unique indexes
and foreign keys, in addition to any TypeScript validation.

**Reason.** TypeScript is erased at runtime and only protects code paths that
go through it. Seeds, migrations, admin scripts and future services bypass it.
A constraint holds regardless of which code is wrong.

**Consequences.** Some rules are expressed twice. Violations surface as driver
errors that must be translated into user-facing messages.
`tests/integration/schema-constraints.test.ts` asserts each constraint actually
rejects bad data, by name, rather than merely that something threw.

---

## D-0003 — Domain vocabularies defined once

**Status:** Accepted
**Date:** 2026-09-23

**Decision.** Roles, statuses, course types and similar vocabularies are
declared as `as const` arrays in `src/server/domain/enums.ts`. Postgres enums
are generated from those arrays.

**Reason.** Keeping a TypeScript union and a Postgres enum in sync by hand
fails silently — the mismatch shows up as a runtime insert error in production.

**Consequences.** Adding a value is a schema change requiring a migration. This
is a feature: it forces the change to be deliberate.

---

## D-0002 — Business logic in a portable service layer, not Server Actions

**Status:** Accepted
**Date:** 2026-09-23

**Decision.** Business logic lives in `src/server/`, which may not import
`next`, `react`, or any UI module. It is exposed over a versioned HTTP API at
`/api/v1/`. Next.js Server Actions are not used for business logic.

**Reason.** The brief requires that future Android and iOS apps reuse the same
backend. Native clients cannot invoke a Server Action or render a Server
Component. Putting logic there would mean rewriting the backend to ship mobile
— the exact outcome the brief says to avoid.

**Consequences.** More indirection than idiomatic Next.js: a route handler and
a service rather than one Server Action. In exchange, the mobile apps need a
client, not a backend rewrite.

The rule is enforced by ESLint and fails CI, so it cannot erode quietly. This
is deliberate — an architectural boundary that is only documented is a boundary
that will be crossed.

---

## D-0001 — Next.js 16, TypeScript, Tailwind, PostgreSQL, Drizzle

**Status:** Accepted
**Date:** 2026-09-23

**Decision.** TypeScript (strict), Next.js 16 App Router, React 19, Tailwind
CSS v4, PostgreSQL 16, Drizzle ORM, Zod, Vitest, Playwright, pnpm.

**Reason.** The repository was empty, so this follows the brief's suggested
default stack. Specific choices within it:

- **Drizzle over Prisma** — its schema is plain TypeScript, migrations are
  reviewable SQL, and it has no separate engine binary, which keeps CI and
  serverless deployment simpler.
- **PostgreSQL** — relational integrity matters here (guardianships,
  applications, audit trails), and it keeps managed-host options open.
- **Tailwind v4 with CSS custom properties** — tokens live in one file, so the
  visual identity can change without touching components. Relevant because the
  design is a live collaboration.
- **No webfont** — the build must not depend on a network fetch, and the system
  stack includes Arabic fallbacks the GCC audience needs.

**Consequences.** Next.js 16 and Tailwind 4 are recent; some third-party
examples still target earlier versions. Drizzle has a smaller ecosystem than
Prisma.
