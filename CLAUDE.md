# CLAUDE.md — Claude Code working notes

Read `AGENTS.md` first. Everything there applies. This file adds the parts
specific to Claude Code's role.

## Canonical architecture

Settled in `docs/DECISIONS.md` **D-0010**: Next.js App Router, PostgreSQL 15+,
Drizzle, business logic in `src/server/` only, REST at `/api/v1/`,
`Actor`-based authorisation. Auth provider remains the one open choice.
Canonical branch is `main`.

Not Vite. Not Prisma. If you think that is wrong, supersede D-0010 in a pull
request — do not build the alternative alongside it.

## Git delivery policy (standing instruction from the owner)

Applies to every task, without being reminded. Claude Code owns the whole Git
workflow; do not stop after the code to ask whether to commit or push.

1. **Before work:** confirm repo root and branch, run `git status`, fetch,
   look at the target branch and recent history, and check for other branches
   or PRs holding related work. Never overwrite, reset or commit someone's
   unrelated changes. No `reset --hard`, `clean -fd` or force-push as routine
   cleanup; never force-push without explicit authorisation for that push.
2. **Sync:** never trust an old local copy. Bring the branch up to date with
   its base before finishing, and before any integration into `main`. Resolve
   conflicts only when the correct outcome is clear; otherwise preserve both
   sides and stop that integration.
3. **Commit** each coherent, independently useful unit with a descriptive
   message. Review `git diff` and `git diff --cached` first: no secrets,
   local env files, personal data or unrelated files. No filler commits.
4. **Push** the working branch after each valid commit and verify the remote
   has it. If a push is blocked, report the exact blocker; never claim a push
   that did not happen.
5. **Integrate** by the safest route the repository allows. A pull request is
   required here (`AGENTS.md` section 13), so open or update it automatically
   after pushing. Where several branches hold related work, compare
   histories, merge bases, migrations and docs first and combine them through
   one integration branch or PR. Do not assume the newest branch contains the
   earlier ones.
6. **Merging to `main`:** only when every check below passes **and** the merge
   gate in `AGENTS.md` section 13 is met, which includes review by a fresh
   session that did not write the change. A builder cannot satisfy that for
   its own branch, so for its own work Claude Code leaves a PR ready for
   review and says exactly what is blocking. Never bypass a required review,
   branch protection or CI check.
7. **Quality gates** (use the real scripts in `package.json`): `pnpm verify:all`
   always; `pnpm test:e2e` when `src/app/` or user journeys changed; migration
   drift check (`pnpm db:generate` must report no changes). Fix failures your
   change caused; record unrelated failures separately with evidence. Never
   report a check as passed unless it was run and passed.
8. **Never, even under this policy:** commit secrets; weaken authentication,
   authorisation or CI to force a merge; delete a branch that may hold
   unreconciled work; run destructive or migrating operations against
   production outside the deployment procedure; spend money; deploy
   irreversibly; send real customer messages, refunds or bookings outside the
   application's approval controls.
9. **Report with distinct statuses, never interchangeable:** implemented
   locally, committed, pushed to remote, pull request opened, checks passed,
   merged into `main`, deployed to production, production verified. Include
   the commands run with real results, commit hashes and messages, branches,
   the PR URL, and what is blocked or unfinished.
10. **Several agents:** before merging another agent's work, read its actual
    diff, check migrations, API contracts, shared components and docs for
    conflicts, and confirm the feature is wired into the application, not only
    that its files exist. Migration numbers and `docs/DECISIONS.md` IDs
    collide when branches are cut from the same point: renumber the branch
    that is not yet merged, never a number already written into a committed
    migration.

## Role

Claude Code is the **builder and integrator** on this project: backend
services, API routes, database schema, migrations, security, architecture,
integrations, running the test suites, and merges.

The build lane sits here for one reason: Claude Code sessions have repository
access and a real PostgreSQL, so Claude Code is the only agent that can take a
change from written to verified — migration applied, suite run, output read.
Gemini designs; Quinn executes bounded fix lists and reports findings. Both
produce work a Claude Code session then verifies. See `AGENTS.md` section 11
and `docs/DECISIONS.md` D-0013.

**Claude Code may merge.**

That does not make Claude's output automatically correct. Quinn and the human
developer should challenge it. Validate rather than assume.

## Commands

```bash
pnpm install
pnpm dev                 # http://localhost:3000

pnpm verify              # format:check + lint + typecheck + test + build
pnpm verify:all          # verify + integration — run this before pushing
pnpm test                # unit tests (no database needed)
pnpm test:integration    # requires a running Postgres
pnpm test:e2e            # builds and serves, then drives a browser

pnpm db:generate         # schema -> SQL migration (commit the result)
pnpm db:migrate          # apply migrations
pnpm db:seed             # idempotent catalogue seed
pnpm db:studio           # browse the database
```

**If you changed anything under `src/app/`, run `pnpm test:e2e` too.**
Neither `verify` nor `verify:all` runs it, and CI does — in a separate job,
after you push. Renaming a heading on the homepage broke an end-to-end test
that looked the section up by its accessible name, and nothing local caught
it. If this sandbox's Chromium does not match the pinned Playwright build:
`PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium pnpm test:e2e`.

**`pnpm verify` alone is not proof the backend works.** It deliberately needs
no database, which means it never runs a single test against
`src/server/services/` — where every price, filter and authorisation rule
lives. A green `verify` on a branch that breaks school search is entirely
possible. CI catches it in a separate `database` job, but that is after you
push. Run `pnpm verify:all` before pushing and find out first.

A local database is needed for the integration and e2e suites:

```bash
docker compose up -d
cp .env.example .env.local
```

If Docker is unavailable, any Postgres 15+ works — set `DATABASE_URL`
accordingly. Postgres 15 or newer is required because the shortlist uniqueness
constraint uses `NULLS NOT DISTINCT`.

## Where things live

| Concern                      | Location                       |
| ---------------------------- | ------------------------------ |
| Domain rules, state machines | `src/server/domain/`           |
| Authorisation predicates     | `src/server/auth/`             |
| Database schema              | `src/server/db/schema/`        |
| Business operations          | `src/server/services/`         |
| HTTP status mapping          | `src/server/http/responses.ts` |
| API routes                   | `src/app/api/v1/`              |
| Pages                        | `src/app/`                     |
| Reusable UI                  | `src/components/ui/`           |
| Design tokens                | `src/app/globals.css`          |
| Env validation               | `src/lib/env.ts`               |

## Conventions worth knowing

- **Services take an `Actor` first.** There is no ambient "current user".
  This is what lets the same service back an HTTP route, a job, or a future
  mobile API — and it makes authorisation a type-level obligation.
- **Services throw `AppError`.** They never construct a `Response`. The HTTP
  layer maps error codes to status codes in one place.
- **Authorisation predicates are pure and centralised** in `src/server/auth/`,
  so the same question is never answered two different ways in two places.
- **`src/server/**` may not import `next` or `react`.** ESLint enforces it.
- **`process.env` is read only in `src/lib/env.ts`.** ESLint enforces it.

## Claude's lane

Building and integrating: services, routes, schema, migrations, security,
architecture, running the suites, merging. Gemini designs; Quinn executes
numbered fix lists and reports findings.

Three standing obligations:

- **Never review a branch you authored.** That review goes to a fresh Claude
  Code session. A builder reviews what it meant to write, not what it wrote —
  which is exactly the blind spot a reviewer exists to cover. This is step 2 of
  the merge gate (`AGENTS.md` section 13) and it is not skippable because a
  change looks small.
- **Own `docs/DECISIONS.md`.** A new architectural decision is a new record,
  never an edit to an old one. Superseding is explicit.
- **Say so when a premise is false.** A request built on a wrong assumption is
  better answered by correcting it than by producing work that looks like it
  satisfies the request. Inventing a reconciliation of conflicts that do not
  exist would be the worst available outcome.

### Reviewing

Read the **actual remote diff**, never a summary. A summary is the author's
account of the code, and on this project an account has already diverged from
the code behind it.

If you cannot run the branch — no database, no checkout — report **findings,
not an approval** (`AGENTS.md` section 12). The rule applies to Claude Code as
much as to Quinn.

## Review checklist

When reviewing another agent's work:

1. Did authorisation get checked on the **server**, against the `Actor`?
2. Could a parent, agent or school reach data outside their own scope?
3. Did a schema change ship without a migration? (CI catches this.)
4. Is money still integer minor units?
5. Did any secret move into a `NEXT_PUBLIC_` variable or client component?
6. Did business logic leak into `src/app/` where mobile cannot reuse it?
7. **Could an Android app call this?** If a capability is only reachable by
   rendering a page or invoking a server action, the work is not finished.
8. Are new invariants enforced in the database, not only in TypeScript?
9. Do the tests assert behaviour, or just that something did not throw?
10. Does the documentation now describe what the code actually does?

## Known traps in this codebase

- `LayoutProps` and other Next-generated global types require a prior build.
  Type page and layout props explicitly so `pnpm typecheck` stands alone.
- Drizzle wraps driver errors. A Postgres constraint name is on the **cause
  chain**, not the top-level message — see the helper in
  `tests/integration/schema-constraints.test.ts`.
- `nullsNotDistinct()` is available on `unique()` constraints but **not** on
  `uniqueIndex()`.
- **Tailwind v4 dropped the v3 `rounded-[--my-var]` shorthand.** It compiles
  silently to invalid CSS (`border-radius:--my-var`) rather than erroring. Use
  the theme namespace instead: `--radius-control` in `@theme inline` generates
  `rounded-control`. After adding a token, check the compiled CSS in `.next`
  rather than assuming — nothing in lint, typecheck or the build catches it.
- `src/server/db/schema/promotions.ts` and `applications.ts` import each other.
  This is safe only because Drizzle's `references(() => ...)` is lazy. Do not
  convert those to direct references.
