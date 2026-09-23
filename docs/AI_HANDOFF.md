# AI handoff

Newest entry first. **Every AI that does meaningful work adds an entry.**

Be honest. A handoff that says "I got halfway and here is where it breaks" is
worth far more than one that claims success.

---

## 2026-09-23 — Claude Code — Review of `ai/quinn-school-search`: CHANGES REQUIRED

**AI:** Claude Code (technical lead, reviewer)
**Branch reviewed:** `origin/ai/quinn-school-search` @ `ea1b96f` (qwen.ai[bot])
**Verdict:** **CHANGES REQUIRED — must not merge.**

### Scope

4 files, +997 lines, all additions. No schema, migration, `package.json` or
config was touched — so criteria 1, 2 and 3 pass: there is no schema drift, no
competing `src/lib/db/schema.ts`, and no unrelated architecture was redefined
**on this branch**. See the separate warning about a second branch below.

### What is structurally right

- Canonical layout. Service in `src/server/services/`, routes under
  `src/app/api/v1/`. Both are real App Router handlers wrapped in
  `withErrorHandling`.
- Real Drizzle against real PostgreSQL. No mocks, no in-memory fixtures.
- Explicit `select({...})` projections throughout — no `select *`, and no
  `status`, `createdAt` or `updatedAt` leaked to clients.
- Anonymous browsing works, correctly.
- Integration tests target a real database.
- Detail route keys on `schools.slug`, which is globally unique.
- `getBySlug` correctly filters school, courses **and** accommodations to
  `published`.

### Blocking defects — verified by execution, not by reading

**B1. The three headline filters return zero results. Always.**
`school-search.service.ts:340`

```js
.reduce((acc, ids) => acc.filter((id) => ids.includes(id)), [] as string[])
```

The seed accumulator is `[]`, so `allSchoolIds` is always empty. The guard
above it then short-circuits to an empty page whenever any of those filters is
supplied.

Measured against the seeded catalogue (6 published schools, 18 published
courses):

| Query                        | Rows  |
| ---------------------------- | ----- |
| baseline                     | 6     |
| `courseType=general_english` | **0** |
| `maxPrice=100000`            | **0** |
| `minDuration=2`              | **0** |

Course type, price and duration are the feature. They do not work.

**B2. Published-only filtering is bypassable — draft data leaks.**
`school-search.service.ts:302`

The duration predicate has no parentheses, and `AND` binds tighter than `OR`:

```sql
where (status = $1 and max_weeks IS NULL OR max_weeks >= $2)
--    (status='published' AND max_weeks IS NULL) OR (max_weeks >= $2)
```

The second branch carries no status check. Proven live: inserting one `draft`
course with `max_weeks = 52` made it match a predicate that claims published
only. Currently masked by B1; it becomes a live data leak the moment B1 is
fixed. Criterion 9 fails.

**B3. Zod rejects nothing.** `school-search.service.ts:19`, `:601-611`

`z.object()` strips unknown keys rather than rejecting — `.strict()` is
missing. Every field is `z.string()` with no numeric validation, and
`parseInt(...) || default` swallows garbage.

| Input                   | Expected | Actual                                  |
| ----------------------- | -------- | --------------------------------------- |
| `page=abc`              | 422      | silently 1, returns 6 rows              |
| `pageSize=-5`           | 422      | accepted                                |
| `bogusParam=1`          | rejected | silently ignored                        |
| `maxPrice=abc`          | 422      | **500** (`NaN` reaches SQL)             |
| `courseType=not_a_type` | 422      | **500** (invalid enum reaches Postgres) |

Criterion 11 fails on both halves.

**B4. The error handler itself throws.** `school-search.service.ts:615`

`error.errors` does not exist in Zod 4 (project pins 4.6.5 — confirmed:
`.issues` is an array, `.errors` is not). The catch block raises a `TypeError`,
so a validation failure surfaces as a generic 500 rather than a 422.

**B5. Price filtering is not currency-aware.** `school-search.service.ts:260`

`currency` is optional while `minPrice`/`maxPrice` are honoured regardless.
`maxPrice=30000` with no currency compares 30000 pence against 30000 cents
across GBP, EUR, CAD and AUD. Criterion 8 fails. Either require `currency`
whenever a price bound is given, or reject the combination.

**B6. Pagination counts disagree with the page.**
`school-search.service.ts:363` vs `:391,414`

The count query hits `schools` alone; the data query `INNER JOIN`s published
courses and groups by `courses.priceCurrency`. Two consequences: a published
school with no published course inflates `totalItems` but never appears; and a
school with courses in two currencies yields two rows for the same school,
with `min(price)` computed per currency rather than overall.

**B7. Typecheck and lint both fail.** CI would reject this branch.

```
school-search.service.ts(615,32) TS2339  'errors' does not exist on ZodError
school-search.service.ts(615,44) TS7006  implicit any
school-search.test.ts(6,30)      TS2307  Cannot find module 'uuid'
school-search.test.ts(304,23)    TS2339  'status' does not exist on type
lint: school-search.service.ts:229  Unexpected any
lint: school-search.test.ts:5       'sql' unused
```

**B8. The tests cannot run.** `tests/integration/school-search.test.ts:6`

`uuid` is imported but is not a dependency and `package.json` was not changed.
All 21 tests fail at import. **Zero of them have ever executed** — consistent
with the commit message, "(untested)". Criteria 12 and 13 are unproven, not
failed: the intent is right, the tests are real, they simply do not run.

### Required, non-blocking

- **`search()` and `getBySlug()` take no `Actor`.** `:143`, `:459`. The
  canonical convention (D-0010, `CLAUDE.md`) is that every service takes an
  `Actor` first. Anonymous browsing is correct here, but it must be
  `anonymousActor` passed explicitly, not an absent parameter — otherwise the
  first service that _does_ need authorisation inherits the wrong shape.
- **`as any` at `:229`** defeats enum typing and converts a validation error
  into a 500.
- **`ilike` misuse.** `:195` uses `ilike` for what is an exact slug match — use
  `eq`. `:157` interpolates user input into a `%…%` pattern, so a caller's `%`
  or `_` acts as a wildcard. Not SQL injection (Drizzle parameterises
  correctly, and I found no injection anywhere on this branch), but it is
  pattern injection and should be escaped.
- **Tests have no cleanup.** `afterAll` exists at `:167` but the suite seeds
  countries `sa` and `gb`, which collide with the real catalogue seed.
- **Class-based service** is inconsistent with the existing functional style
  (`getHealth()`). Cosmetic; flagging for consistency only.

### Security review

No secrets, no unsafe environment handling (`process.env` untouched), no SQL
injection, no authorisation mistakes, and no over-exposure — projections are
explicit and internal columns stay internal. The only security-relevant defect
is **B2**, the published-filter bypass.

### Separate warning: a second Quinn branch is a competing architecture

`origin/project-bootstrap-setup-350c8` (`a989c6c`, qwen.ai[bot]) adds 3,898
lines that **overwrite `AGENTS.md`, `CLAUDE.md` and all of `docs/`** with a
parallel bootstrap. It documents Supabase and Clerk, references Prisma, and
contains **zero** references to D-0010, D-0011 or D-0012.

It is unaware of every canonical decision and directly contradicts them.
**Do not merge it.** It is outside this review's scope but is a live hazard.

### Recommendation

Return to Quinn with B1–B8. B1 and B2 are the substantive ones: the feature
does not function, and the fix for B1 exposes a data leak. B3, B4 and B7 are
mechanical.

The structure is sound and worth keeping — this is a fix, not a rewrite. I did
not modify Quinn's code.

---

## 2026-09-23 — Claude Code — Review of school search: NOT APPROVED (no code found)

**AI:** Claude Code (technical lead, reviewer)
**Verdict:** **Cannot approve.** There is nothing to review.

### What I was asked to review

Quinn's school-search implementation, before merge, against thirteen
structural criteria — with particular attention to Quinn's own admission that
assumptions were made about the database schema and that mocks were used.

### What I found

**No school-search implementation exists in this repository.** Not on a branch,
not in a pull request, not in the working tree, not in any unreachable object.

Evidence, gathered against the remote rather than from any summary:

| Check                                          | Result                                                                      |
| ---------------------------------------------- | --------------------------------------------------------------------------- |
| Remote branches                                | 2: `main`, `claude/bridge-knowledge-setup-gzkex6`                           |
| Branch matching `ai/quinn-*`                   | **none**                                                                    |
| Pull requests (all states)                     | 2 — both from the Claude branch                                             |
| Commits authored by Quinn                      | **0**                                                                       |
| Files matching `*school*` / `*search*`         | **none**                                                                    |
| `schoolSearch` / `searchSchools` in any commit | only in `docs/TASKS.md`, which is the task _assignment_                     |
| Services present                               | `health.service.ts` only                                                    |
| API routes present                             | `/api/v1/health` only                                                       |
| Working tree                                   | clean                                                                       |
| Stashes / worktrees / dangling commits         | none relevant — dangling blobs are old doc drafts and deleted scaffold SVGs |

`main` now carries the bootstrap and D-0010 (PR #1 merged). PR #2, the
authentication and residency decisions, is still open.

### What this means

**Quinn's summary exists. Quinn's code does not.** The instruction to inspect
the source rather than the summary was the right instruction, and it is exactly
what surfaced the gap: a report of completed work with no commit behind it.

Most likely the work was produced in a session and never committed or pushed.
Ephemeral agent containers are reclaimed, so unpushed work is simply gone.

**Nothing was approved, and no review criteria were marked satisfied.**
Approving unseen code would be worse than useless — it would put a reviewer's
signature on something that may not exist.

### On Quinn's self-reported caveats

Quinn's own flags — schema assumptions and mocks — are precisely the two things
that would have failed this review. They are worth stating now, because they
predict where the next attempt will break:

- **Mocked data.** Criterion 4 forbids fake in-memory data backing production
  behaviour, and criterion 11 requires real database tests. A service returning
  hand-written arrays is not an implementation of search; it is a fixture.
- **Assumed schema.** The schema is committed and knowable. There was no need
  to assume. Assumptions here produce code that compiles against nothing.

### Pre-merge acceptance criteria for the next attempt

Grounded in the actual committed schema, not a guess at it. The likely traps:

1. **`schools` has no price column.** Price lives on `courses`
   (`price_amount_minor`, `price_currency`, `price_unit`). A price filter that
   reads from `schools` cannot work.
2. **`schools` has no country column.** Country is reached through
   `cities.country_code`. Country filtering requires a join through `cities`.
3. **Duration is a range**, `courses.min_weeks` / `max_weeks` — not one field.
4. **Published-only means both levels.** `schools.status = 'published'` AND
   `courses.status = 'published'`. A published school may hold draft courses,
   and those must not leak.
5. **Cross-currency price filtering is meaningless without conversion.** Schools
   quote GBP, EUR, CAD and AUD. A `priceMax` that ignores `price_currency`
   compares 24000 fils to 24000 pence and is a real bug, not a rounding issue.
6. **Course slugs are unique per school**, not globally — `unique(school_id,
slug)`. The detail route must key on `schools.slug`, which is globally
   unique.
7. **`accreditations` is a text array of school-supplied claims.** It must not
   be surfaced as platform-verified.
8. **Pagination needs a hard server-side maximum**, enforced in the service, not
   merely defaulted in the route.
9. **Zod must reject unknown values**, not silently ignore them.
10. **`GET /api/v1/schools` and `/api/v1/schools/[slug]`** must exist and be
    reachable, with logic in `src/server/services/`, per D-0010. An Android
    client must be able to call them.

Integration tests must run against the seeded catalogue, and at least one must
prove a `draft` school or course is not returned to an anonymous caller.

### Recommended next action

Ask Quinn to push the branch. If the work no longer exists, it needs rebuilding
against the committed schema — and Quinn should read
`src/server/db/schema/catalog.ts` first rather than assuming its shape.

Re-review when there is a branch. Merging PR #2 would also give Quinn the
authentication decision as context.

---

## 2026-09-23 — Claude Code — Authentication provider and data residency

**AI:** Claude Code (technical lead)
**Branch:** `claude/bridge-knowledge-setup-gzkex6`

### Task

Choose the authentication provider and settle whether Saudi data residency is
required. Record the decisions. Do not implement.

### Decisions

**D-0011 — Better Auth, self-hosted on our own Postgres.** Supersedes D-0006.

**D-0012 — Host outside the Kingdom for the MVP, stay portable.** Partially
resolves D-0009.

### How the research was done

This turned on verifiable current facts, so I researched rather than answering
from memory. Findings and their limits:

- **PDPL scope** — Article 2(1) reaches any party outside the Kingdom
  processing a Saudi resident's data, with no targeting test and no meaningful
  de minimis. We are in scope from the first Saudi user, wherever we host.
- **No localisation mandate** — transfer is permitted with safeguards (August
  2024 Transfer Regulation; February 2025 Risk Assessment Guideline). No SDAIA
  adequacy list published, so SCCs are the practical route.
- **Passports and national IDs are _regular_ personal data**, not "sensitive
  data" under PDPL. That changes which legal bar applies; it does not reduce
  our duty of care.
- **Better Auth** — verified against the npm registry directly: `better-auth`
  v1.7.5, MIT, published 2026‑09‑14; `@better-auth/expo` v1.7.5.
- **AWS Saudi region** `me-central-2` — announced for December 2026, with
  contradictory reporting on whether it has already launched.

**Verification limits, stated honestly:** several primary legal sources
(kslaw.com, recordinglaw.com) and vendor docs (supabase.com, better-auth.com)
were blocked by this environment's egress proxy. The legal findings rest on
secondary legal commentary. D-0012 carries an explicit caveat that it is an
engineering assessment and needs Saudi-qualified counsel before real data.

### The reasoning that actually decided it

Not developer experience — Clerk wins that comfortably.

**Exit cost under uncertainty.** Identity migration is the most painful
migration in software, because password hashes generally cannot be exported
from a managed provider. Residency is not required today but plausibly becomes
required later, and no managed auth provider reviewed has a Saudi region.

Choosing a managed provider would convert a deferred, reversible decision into
an irreversible one. Better Auth keeps identity in our Postgres, so residency
becomes a hosting choice — and if Better Auth itself disappoints, we still own
the tables. It is the cheapest mistake to recover from in every direction.

The native-mobile constraint from D-0010 was the entry filter, not the
tiebreaker: `@better-auth/expo` plus the bearer plugin satisfies it, and so
would Clerk or Auth0.

### Files changed

Documentation only. No source file was modified — nothing was implemented.

| File                    | Change                                                                     |
| ----------------------- | -------------------------------------------------------------------------- |
| `docs/DECISIONS.md`     | **New D-0011** (auth) and **D-0012** (residency); D-0006 marked superseded |
| `docs/ARCHITECTURE.md`  | Authentication section rewritten; deployment gains a residency posture     |
| `docs/PROJECT_STATE.md` | Auth status corrected; residency question marked resolved                  |
| `docs/SECURITY.md`      | Self-hosting security consequences; auth row updated                       |
| `docs/TASKS.md`         | Auth unblocked and reassigned to Quinn, spike-first                        |
| `docs/AI_HANDOFF.md`    | This entry                                                                 |

### Remaining problems

1. **Nothing is validated in this repository.** No Better Auth code exists. The
   Drizzle adapter, bearer plugin and Expo integration are documented
   capabilities verified against npm and vendor docs — not proven here. This is
   why Task 1 starts with a spike.
2. **Better Auth is young** — first published September 2024. Real traction
   (~150k weekly downloads, 15k+ stars) but not Auth0's track record. Accepted
   because the exit cost is low, not because the risk is zero.
3. **We now own the abuse surface.** No provider absorbs credential stuffing
   for us. Rate limiting must ship with authentication.
4. **Email provider unchosen.** Verification and password reset need one, and
   it falls under the same transfer analysis as everything else.
5. **Legal review outstanding.** D-0012 is engineering judgement, not advice.

### Things the next AI should know

1. **`actorFromRequest()` will be the only code that parses a credential.** No
   route, no service, no component reads a header or a cookie. If you find
   yourself about to, you are doing it wrong.
2. **Sessions are database-backed and revocable on purpose.** Do not "optimise"
   to long-lived stateless JWTs. A platform holding minors' passport scans must
   be able to kill a session now. Short-lived JWTs plus JWKS are a legitimate
   later optimisation — as their own decision record.
3. **Do not add a password hash column to `users`.** Better Auth owns its
   tables; they join to ours on `auth_subject` and nothing else.
4. **Do not introduce a second authorisation model.** Better Auth answers "who
   is this?"; the existing `Actor` predicates answer "what may they do?".
5. **`admin` must never be publicly registerable** — see
   `PUBLIC_REGISTRATION_ROLES`.

### Recommended next action

Merge to `main` (still not done — Task 0). Then Quinn runs the authentication
spike before building, and school search proceeds in parallel since it needs no
auth.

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
