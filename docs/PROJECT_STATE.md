# Project state

**Updated:** 2026-09-23 by Claude Code
**Stage:** Foundation complete and audited. No user-facing features.
**Canonical architecture:** ratified in `docs/DECISIONS.md` D-0010.
**Authentication:** Better Auth, self-hosted (D-0011) — chosen, not implemented.
**Agent roles:** redistributed by verification capability (D-0013).
**Data residency:** host outside the Kingdom, stay portable (D-0012).
**Canonical branch:** `main` — but see the audit below, `main` is still empty.

Read this before starting work. It describes what is _actually_ true, not what
is planned.

---

## Multi-agent audit — 2026-09-23

A reconciliation was requested on the assumption that Quinn, Claude and Gemini
had landed conflicting architectures. **They had not.** The audit is recorded
here so it does not have to be repeated.

### Evidence

| Check                       | Result                                               |
| --------------------------- | ---------------------------------------------------- |
| Branches on the remote      | 2: `main`, `claude/bridge-knowledge-setup-gzkex6`    |
| Pull requests, ever         | 0                                                    |
| Tags / stashes / other refs | none                                                 |
| Commit authors              | Yazan Alshareef (initial commit), Claude (5 commits) |
| Commits by Quinn            | **0**                                                |
| Commits by Gemini           | **0**                                                |
| Contents of `main`          | `README.md`, `.gitattributes` only                   |

Scans for every contested stack found nothing. `vite` appears zero times as a
word — all 12 file matches are the substring inside "Vitest". `prisma` appears
twice, both in `DECISIONS.md` describing it as the _rejected_ alternative.
`supabase`, `firebase`, `clerk`, `next-auth`, `mongoose`, `sequelize`,
`typeorm` and `knex`: zero occurrences.

### Conclusion

**There were no architectural conflicts to reconcile.** One agent has written
code. The contested choices were ruled on pre-emptively in D-0010 instead, so
the answer exists before the conflict does.

### The real coordination risk this audit found

**`main` is an empty stub.** Every working file sits on an unmerged branch.

An agent that clones this repository and looks at `main` sees a one-line
README and nothing else. The rational response to that is to build a stack from
scratch — which is precisely how the Vite-versus-Next and Prisma-versus-Drizzle
conflicts this audit went looking for would actually get created.

The documentation is not the mitigation, because `main` does not contain the
documentation either.

**Merging this branch into `main` is the single highest-value action available
and it should happen before another agent starts work.** It is not done here
only because the instruction was not to merge.

---

## Agent roles — changed 2026-09-23 (D-0013)

Lanes are now assigned by **what an agent can verify**, not by what it can
write.

| Agent           | Lane                                                                                        | May merge?              |
| --------------- | ------------------------------------------------------------------------------------------- | ----------------------- |
| **Claude Code** | Builder and integrator — services, routes, schema, migrations, security, running the suites | **Yes**                 |
| **Gemini**      | Visual design only; presentational components receiving data as props                       | No                      |
| **Quinn**       | Bounded fix lists, isolated changes, added tests. Reviews as **findings only**              | No, and may not approve |

The build lane moved to Claude Code because Claude Code sessions have
repository access and a real PostgreSQL, and are therefore the only ones that
can take a change from written to verified in a single pass. Quinn's sandbox
has no Docker and no database; Gemini's has no notion of this backend at all.

Two supporting rules now apply (`AGENTS.md` sections 12 and 13): an agent that
cannot run the code it reviews reports findings rather than approvals, and no
change reaches `main` without a **fresh** Claude Code session reviewing the
pushed branch — a builder may not review its own work.

The full evidence is in `docs/DECISIONS.md` D-0013. Neither agent is being
demoted for incompetence; the lanes were wrong.

## School search and discovery UI — fixed, awaiting review

`claude/reconcile-price-shape`. Merges `claude/discovery-components` and
`ai/quinn-school-search` and fixes what the combination exposed. **Not merged**
— written by a Claude Code session, so it needs review by a different one
(`AGENTS.md` section 13).

Verified by execution against PostgreSQL 16:

- `pnpm verify` passes — format, lint, typecheck, 62 unit tests, build.
- `pnpm test:integration` passes **52/52** on a clean database and again on a
  seeded one, twice in a row.
- `SchoolCard` rendered and its markup asserted, not read.

Three defects were found only by running the merged tree, and each had passed
every check on its own branch:

- **One shape, two definitions.** `SchoolSearchResult` existed in both
  `school-search.types.ts` (`lowestPriceMinor`) and the service (`prices[]`).
  The UI imported one, the API returned the other, and every price would have
  rendered blank with a fully green build. There is now one definition.
  Unifying it also revealed that search never selected the cover image and the
  detail endpoint never fetched the gallery.
- **A publication-status bypass.** `minDuration` interpolated
  `maxWeeks IS NULL OR maxWeeks >= n` without parentheses. AND binds tighter
  than OR, so the second branch escaped the conjunction and dropped both the
  published check and the school match. A school whose only course was a draft
  was returned. Fixed, with a regression test confirmed to fail without the fix.
- **The integration suite could not run in CI.** Its fixture reused `gb/london`
  and `sa/riyadh`, which the seed already owns, and `onConflictDoNothing()`
  swallowed the collision. CI seeds before it tests, so 29 tests never ran
  there. Fixtures now use ISO user-assigned country codes and `bk-test-` slugs.

Quinn's service structure was kept throughout. This was a fix, not a rewrite.

Separately: **`project-bootstrap-setup-350c8` must not be merged.** It
overwrites `AGENTS.md`, `CLAUDE.md` and all of `docs/` with a parallel
bootstrap documenting Supabase and Clerk, with no reference to D-0010, D-0011
or D-0012.

---

## One-paragraph summary

The repository was empty. It now contains a verified development foundation: a
Next.js 16 + TypeScript app, a 22-table PostgreSQL schema with a migration that
applies cleanly, an authorisation model that is unit tested, an idempotent seed,
50 passing tests across three suites, and CI. There is **no authentication**, and
therefore no registration, login, search, applications, documents, messaging or
dashboards. The next decision — the auth provider — blocks nearly everything
else.

---

## What works (verified by running it)

**Toolchain**

- `pnpm dev`, `pnpm build`, `pnpm start` all work. Production build succeeds.
- `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all clean.
- ESLint boundary rules verified to actually fire by deliberately violating
  them — not assumed.

**Database**

- PostgreSQL schema: 22 tables, 16 enum types, 15 check constraints.
- `drizzle/0000_initial_schema.sql` applies cleanly to an empty database.
- `pnpm db:seed` loads 6 countries, 8 cities, 6 schools, 18 courses, 12
  accommodation options, 3 promotion codes. **Verified idempotent** — ran it
  twice, row counts identical.
- 8 integration tests confirm the database rejects bad data by named
  constraint.

**Application**

- Placeholder homepage renders and is covered by a browser test.
- `GET /api/v1/health` connects to Postgres and returns `{"data":{"status":"ok",...}}`.
  Returns 503 when the database is unreachable.

**Tests** — 50 total, all passing

- 39 unit (state machine, authorisation predicates, env validation)
- 8 integration (real Postgres)
- 3 end-to-end (real Chromium, production build)

**CI** — all four GitHub Actions jobs passed on their first real run
([run #1](https://github.com/YazanAlshareef/bridgeknowledge/actions/runs/35802062286)): static checks, migrations + schema-drift guard,
integration tests against a service-container Postgres, end-to-end in Chromium,
and the secret check.

**Documentation** — all files in `docs/` exist and describe reality.

---

## What does NOT work

Be precise about this section. Everything below is genuinely absent.

**Authentication — provider chosen, nothing built.**
Better Auth is now ratified (D-0011) but **no Better Auth code exists in this
repository**. No registration, no login, no sessions, no password handling, no
email verification. `users.auth_subject` exists but nothing populates it.

The Drizzle adapter, bearer plugin and Expo integration were verified against
the npm registry (`better-auth` v1.7.5, `@better-auth/expo` v1.7.5, MIT) and
vendor documentation — **not** yet proven in our codebase. The first
implementation task is a spike proving the token round-trip.

**Authorisation is designed but not reachable.**
The `Actor` type, the predicates and 39 unit tests exist. **Nothing constructs
an `Actor` from an HTTP request.** The model is correct and tested in
isolation; it is not yet protecting anything.

**No product features.**
No school search, filtering, comparison or shortlisting UI. No application
creation or status UI. No document upload — no storage provider chosen. No
messaging UI. No agent, school or admin dashboard. No promotion redemption
logic. No Arabic or RTL.

**Only one API route exists** (`/api/v1/health`). No services beyond
`health.service.ts`.

**Audit tables are empty by design.** `application_status_events` and
`document_access_log` exist; no code writes to them yet.

**Not deployed.** No hosting, domain or production database. Residency
posture is settled (D-0012: host outside the Kingdom under SCCs, stay
portable); the specific platform is still open (D-0009).

**(Resolved.)** CI was untested at the time of writing; it has since run and
all four jobs passed on the first execution — see [run #1](https://github.com/YazanAlshareef/bridgeknowledge/actions/runs/35802062286).

---

## Current architecture

TypeScript 5.9 · Next.js 16.3 (App Router) · React 19.2 · Tailwind CSS 4.3 ·
PostgreSQL 16 · Drizzle ORM 0.45 · Zod 4.6 · Vitest 5 · Playwright 1.63 ·
pnpm 10.33 · Node 22.

```
src/app/         Next.js routes and pages (thin)
src/components/  Presentational React
src/server/      Portable business logic — MAY NOT import next or react
  ├─ domain/     Enums, state machines (pure)
  ├─ db/         Drizzle schema + connection
  ├─ auth/       Actor type + authorisation predicates
  ├─ services/   Business operations (Actor is always the first argument)
  └─ http/       AppError -> HTTP status (the only status-code file)
```

The `src/server` boundary is enforced by ESLint and fails CI. It exists because
the brief requires future mobile apps to reuse this backend, which Server
Actions cannot support. See `docs/DECISIONS.md` D-0002.

Full detail: `docs/ARCHITECTURE.md`.

---

## Known bugs

None known. That reflects how little user-facing code exists, not unusual
quality.

Two environment notes that cost time and are worth knowing:

1. `tsc --noEmit` cannot use Next's generated `LayoutProps`/`PageProps` globals
   without a prior build. Type page and layout props explicitly.
2. Drizzle wraps driver errors — a Postgres constraint name is on the **cause
   chain**, not the top-level message.

---

## Security considerations

**Enforced now:** secrets excluded from git with a CI check; `process.env`
readable only in `src/lib/env.ts` (ESLint); env errors never echo values;
unexpected errors never leak internals to clients; database integrity
constraints; baseline security headers (verified as served) with
`X-Powered-By` disabled.

**Open risk — not built:** authentication, session management, rate limiting,
CSRF protection, file upload validation, row-level security,
Content-Security-Policy, request input validation, and anything writing to the audit tables.

There is no authenticated attack surface today because there is no
authentication. That stops being true the moment auth lands, and these gaps
must close with it.

Full detail: `docs/SECURITY.md`.

---

## Database state

Schema applied and seeded **locally only**. No shared or production database
exists. One migration: `0000_initial_schema`.

CI fails if the schema changes without a committed migration.

Full detail: `docs/DATABASE.md`.

---

## Deployment state

Nothing deployed. No platform chosen — `docs/DECISIONS.md` D-0009.

**Resolved (D-0012).** Saudi data residency is _not_ currently required. PDPL
binds us wherever we host — it has no targeting test and no meaningful de
minimis — but it does not mandate in-Kingdom storage. Transfer abroad is
permitted under Standard Contractual Clauses plus a documented risk
assessment, which is the practical route since SDAIA has published no adequacy
list.

So: host outside the Kingdom for the MVP, and keep every dependency portable so
the decision stays reversible. This is an engineering assessment, not legal
advice — see the limitations in D-0012.

---

## Current task

Complete. Foundation established, verified and documented.

## Recommended next task

**Implement authentication.** The provider decision is closed (D-0011: Better
Auth, self-hosted); what remains is building it.

This is the bottleneck. Applications, dashboards, documents, messaging and the
required end-to-end journey test all depend on it.

Suggested sequence:

0. **Spike first.** Prove the Better Auth + Drizzle + bearer-token round-trip
   before building on it. Nothing here is yet validated in this codebase.
1. Wire the provider; populate `users.auth_subject` on first sign-in.
2. Implement `actorFromRequest()` — the missing link between a request and the
   tested authorisation model.
3. Registration for the four public roles (`admin` excluded).
4. Login, logout, session refresh.
5. Rate limiting on auth endpoints before anything ships.
6. Then school search — it is the largest feature that does **not** need auth,
   so it can proceed in parallel if two agents are working.

See `docs/TASKS.md` for the full backlog.
