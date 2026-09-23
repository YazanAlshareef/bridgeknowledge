# AI handoff

Newest entry first. **Every AI that does meaningful work adds an entry.**

Be honest. A handoff that says "I got halfway and here is where it breaks" is
worth far more than one that claims success.

---

## 2026-09-23 — Claude Code — Project bootstrap

**AI:** Claude Code (technical lead)
**Branch:** `claude/bridge-knowledge-setup-gzkex6`

### Task

Establish a reproducible, secure development environment and the multi-AI
collaboration system. Explicitly _not_ to build the product.

### What I found

The repository contained one commit: a one-line `README.md` and a
`.gitattributes`. No application, no configuration, no documentation. Both
existing files were preserved (`README.md` was rewritten with real content).

### What I built

**Stack** — TypeScript 5.9, Next.js 16.3 (App Router), React 19.2, Tailwind 4.3,
PostgreSQL 16, Drizzle ORM 0.45, Zod 4.6, Vitest 5, Playwright 1.63, pnpm 10.33,
Node 22.

**Database** — 22 tables, 16 enums, 15 check constraints, one migration.
Identity (with explicit guardianships), catalogue, applications with an
append-only audit trail, journey steps, documents with an access log,
messaging, promotions.

**Application layer** — `Actor`-based authorisation model, application status
state machine, error taxonomy with HTTP mapping, validated environment
handling, health service, placeholder homepage, design token scaffold,
idempotent seed.

**Hardening** — baseline security headers (`X-Content-Type-Options`,
`Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`) with
`X-Powered-By` disabled, verified by inspecting a live response rather than
assumed from config. CSP was deliberately left out: Next.js needs a
per-request nonce, and a broken directive gives false assurance.

**Verification** — 50 tests (39 unit, 8 integration, 3 e2e), lint, format,
typecheck, production build, CI, `docker-compose.yml`.

**Documentation** — `AGENTS.md`, `CLAUDE.md`, `README.md`, and all nine
documents in `docs/`.

### Files changed

Everything; the repository was empty. Notable:

| Path                                      | Why it matters                                       |
| ----------------------------------------- | ---------------------------------------------------- |
| `eslint.config.mjs`                       | Enforces the portability boundary and env discipline |
| `src/server/domain/enums.ts`              | Single source of truth for every vocabulary          |
| `src/server/domain/application-status.ts` | The state machine                                    |
| `src/server/auth/context.ts`              | `Actor` and access predicates                        |
| `src/server/auth/application-access.ts`   | Per-application access rules                         |
| `src/server/db/schema/*`                  | 22 tables                                            |
| `src/server/http/responses.ts`            | The only file that knows status codes                |
| `src/lib/env.ts`                          | The only file that may read `process.env`            |
| `drizzle/0000_initial_schema.sql`         | Generated, reviewed, applied                         |
| `.github/workflows/ci.yml`                | Four jobs incl. schema-drift and secret checks       |

### Important implementation decisions

Full rationale in `docs/DECISIONS.md`. The three that most constrain future work:

**D-0002 — business logic is NOT in Server Actions.** The brief requires future
mobile apps to reuse this backend. Native clients cannot invoke a Server Action
or render a Server Component, so building the idiomatic Next.js way would mean
rewriting the backend to ship mobile. Logic lives in `src/server/`, exposed over
`/api/v1/`.

I made this **enforced by ESLint rather than documented**, because an
architectural boundary that is only written down is a boundary that will be
crossed. `src/server/**` cannot import `next`, `react`, or any UI module. I
verified the rule fires by deliberately violating it.

**D-0004 — invariants live in the database.** TypeScript is erased at runtime
and only protects code paths that go through it. Seeds, admin scripts and
future services bypass it. So the percentage-discount bound, the
one-promotion-per-application rule, the "nobody is their own guardian" rule and
others are Postgres constraints, and integration tests assert each one rejects
bad data **by constraint name**.

**D-0006 — I deliberately did NOT implement authentication.** This is the most
consequential remaining choice and it has a hard constraint the obvious options
split on: the credential must work for a native mobile client, not only a
browser cookie. Building a placeholder would mean either migrating accounts
later or writing password handling we may not need. The schema is
provider-neutral (`users.auth_subject`, no password hash column).

### Tests run and results

Everything below was **executed**, not estimated.

| Check             | Command                        | Result                                    |
| ----------------- | ------------------------------ | ----------------------------------------- |
| Unit              | `pnpm test`                    | 39 passed                                 |
| Integration       | `pnpm test:integration`        | 8 passed, real Postgres 16                |
| End-to-end        | `pnpm test:e2e`                | 3 passed, real Chromium, production build |
| Typecheck         | `pnpm typecheck`               | clean                                     |
| Lint              | `pnpm lint`                    | clean                                     |
| Format            | `pnpm format:check`            | clean                                     |
| Build             | `pnpm build`                   | succeeds                                  |
| Migration         | `pnpm db:migrate`              | applies to an empty database              |
| Seed idempotency  | `pnpm db:seed` ×2              | identical row counts                      |
| Boundary rules    | deliberate violation           | both rules fired as intended              |
| Security headers  | `curl -I` against `pnpm start` | all four served, `X-Powered-By` absent    |
| Clean-slate setup | wipe DB, migrate, seed, test   | the README quick start works from empty   |

### Remaining problems

**CI has run and passed.** All four jobs succeeded on the first execution
([run #1](https://github.com/YazanAlshareef/bridgeknowledge/actions/runs/35802062286)) — static checks, migrations plus the schema-drift guard,
integration tests against a service-container Postgres, end-to-end with a
freshly installed Chromium, and the secret check. Nothing needed fixing.

**The authorisation model is tested but not reachable.** Nothing constructs an
`Actor` from a request. The predicates are correct in isolation; they are not
yet protecting anything. `actorFromRequest()` is the missing link.

**Audit tables are empty by design.** `application_status_events` and
`document_access_log` exist but nothing writes to them.

**No RLS.** Do not describe this system as having row-level security. The
database enforces integrity; the application enforces access. The second layer
is planned (D-0008), not built.

**`docker compose up -d` was never actually executed.** The sandbox I worked in
had no Docker daemon, so I verified the database against a local Postgres 16
install instead. `docker compose config` resolves cleanly and its credentials
match `.env.example`, but the container has not been launched. If it fails on a
real machine, that is why — and any Postgres 15+ works as a substitute.

**No product features.** No search, applications, documents, messaging,
dashboards, Arabic or RTL.

### Things the next AI should know

1. **`pnpm verify`** runs format, lint, typecheck, unit tests and build in one
   command. Run it before every commit. Integration and e2e need a database:
   `docker compose up -d && pnpm db:migrate`.

2. **Do not put business logic in `src/app/`.** ESLint will not catch that
   direction — it is a judgement call, and it is how the mobile-reuse
   requirement quietly dies. Logic goes in `src/server/services/`, and
   `src/app/` stays a thin adapter.

3. **Three environment traps that cost me time:**
   - `tsc --noEmit` cannot use Next's generated `LayoutProps`/`PageProps`
     globals without a prior build. Type page and layout props explicitly.
   - Drizzle wraps driver errors; a Postgres constraint name is on the **cause
     chain**, not the top-level message. See the helper in
     `tests/integration/schema-constraints.test.ts`.
   - `nullsNotDistinct()` exists on `unique()` but **not** on `uniqueIndex()`.

4. **`promotions.ts` and `applications.ts` import each other.** This is safe
   only because Drizzle's `references(() => ...)` is lazy. Do not convert those
   to direct references.

5. **Schema changes need a migration.** Edit the schema, run `pnpm db:generate`,
   commit the SQL. CI fails otherwise — that check exists because it is the most
   likely database mistake.

6. **Seeded schools and prices are invented.** Not real businesses, not real
   quotes. Do not present them as real anywhere user-facing.

7. **Two product rules are compliance requirements, not copy preferences:**
   Bridge Knowledge is never a government authority and never grants visas; and
   school accreditations are _claims_ until verified. There is an e2e test
   asserting the first one, deliberately.

8. **Postgres 15+ is required**, not just recommended — the shortlist
   constraint uses `NULLS NOT DISTINCT`.

### Recommended next action

**Decide the authentication provider (D-0006), then implement `actorFromRequest()`,
registration and login.**

This is the bottleneck: applications, dashboards, documents, messaging and the
required end-to-end journey test all depend on it.

If two agents are working in parallel, **school search** is the largest feature
that does not need authentication and can proceed independently.

One question for the human developer that should be answered before deployment
is chosen: **does Bridge Knowledge need Saudi data residency?** It materially
narrows the hosting and managed-service options, including the auth decision.
