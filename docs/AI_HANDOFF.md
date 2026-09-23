# AI handoff

Newest entry first. **Every AI that does meaningful work adds an entry.**

Be honest. A handoff that says "I got halfway and here is where it breaks" is
worth far more than one that claims success.

---

## 2026-09-23 — Claude Code — Multi-agent audit and canonical architecture

**AI:** Claude Code (technical lead)
**Branch:** `claude/bridge-knowledge-setup-gzkex6`

### Task

Audit the repository across all agents and branches, reconcile conflicting
architectures, and establish one canonical stack.

### The finding, stated plainly

**There were no conflicting architectures, because only one agent has ever
committed to this repository.**

Verified against the remote, not from memory or a previous summary: two
branches, zero pull requests ever, no tags or stashes, and every commit
authored by either Yazan (the initial commit) or Claude. Quinn: zero commits.
Gemini: zero commits.

Scans for each contested stack found nothing. Every `vite` match is the
substring inside "Vitest". Both `prisma` matches are in `DECISIONS.md`
describing it as the rejected alternative. `supabase`, `firebase`, `clerk`,
`next-auth`, `mongoose`, `sequelize`, `typeorm`, `knex`: zero.

I did not write a reconciliation of conflicts that do not exist. The useful
part of the request — one unambiguous architecture with per-agent rules — was
delivered instead, as pre-emptive rulings.

### The risk the audit actually surfaced

**`main` is an empty stub.** One README, one `.gitattributes`. Every working
file, including all documentation, sits on an unmerged branch.

An agent cloning this repository sees nothing on `main` and will reasonably
build a stack from scratch. That is the mechanism by which the conflicts this
audit went looking for would genuinely be created. The documentation cannot
prevent it, because the documentation is not on `main` either.

**Merging is the highest-value action available.** Not done here only because
the instruction was not to merge.

### What changed

Documentation only. No source file was modified, because the architecture did
not need changing — it needed stating unambiguously.

| File                    | Change                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `docs/DECISIONS.md`     | **New D-0010** — canonical architecture, rulings on every contested choice          |
| `AGENTS.md`             | New canonical table; new "Who does what" lanes for Quinn, Gemini and Claude         |
| `CLAUDE.md`             | Canonical pointer; Claude's lane; mobile-reachability added to the review checklist |
| `docs/ARCHITECTURE.md`  | Canonical-status header                                                             |
| `docs/PROJECT_STATE.md` | Full audit evidence and the `main`-is-empty risk                                    |
| `docs/TASKS.md`         | One assigned next task per agent                                                    |
| `docs/AI_HANDOFF.md`    | This entry                                                                          |

### Decisions made

Recorded in full in D-0010. The one worth repeating:

**Next.js over Vite + React.** The case for Vite is real — an SPA physically
cannot hide business logic in a server component, so the API boundary enforces
itself. It loses on a product requirement rather than a technical preference:
Bridge Knowledge is discovery-led, and school and city pages must be
indexable by a family searching from Riyadh. An SPA indexes poorly.

The cost is acknowledged rather than waved away. Next.js makes it easy to put
business logic where a native client cannot reach it. Lint catches the import
boundary; only review catches a business rule written into a page.

### Tests run

Documentation-only change, so the full gate was run to confirm nothing
regressed, not to validate new behaviour. Results in the summary below.

### Things the next AI should know

1. **Do not re-open D-0010's settled rulings** without superseding the record.
   Building an alternative alongside it is the specific failure mode all of
   this exists to prevent.
2. **The mobile test decides whether work is finished:** could an Android app
   call this? If a capability is only reachable by rendering a page or invoking
   a server action, it is not done.
3. **Gemini's AI Studio output is visual input only.** It may scaffold Vite, a
   different router, or its own data layer. Take the design, never the stack.
4. **Auth is still the bottleneck** (D-0006) and is now assigned to Claude.

### Recommended next action

Merge this branch into `main` first — see `docs/TASKS.md` Task 0. Then the
three assigned tasks can run in parallel: Claude closes the auth decision,
Quinn builds school search (needs no auth), Gemini designs the discovery
surface.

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
