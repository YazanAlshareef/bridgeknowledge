# Bridge Knowledge

A platform for people in the GCC who want to study English at English language
colleges and language schools — covering the whole journey, from first search
to first day of class, not just a school listing.

> **Status: working core, redesigned, pre-launch.** Search and filter schools
> (or answer four questions), open a school and a course, see a live quote, save
> and compare, register, apply, message the school, and track a nine-stage
> journey, in English and Arabic (right to left) on every page; parents and
> agents link to a student who accepts. Not open to the public yet: Production is
> behind a private access code. The local seed (`pnpm db:seed`) is 20 invented
> demo schools; a real catalogue of 42 reviewed schools was loaded into
> Production on 2026-11-10 and 2026-11-11 (reported in
> [`docs/catalogue/LOAD_RUNBOOK.md`](docs/catalogue/LOAD_RUNBOOK.md); this
> README cannot check Production). Notifications, document upload and automatic
> verification of school accounts are still to come. See
> [`docs/PROJECT_STATE.md`](docs/PROJECT_STATE.md) for an honest account and
> [`docs/TASKS.md`](docs/TASKS.md) for what is next.

---

## Quick start

Requires **Node 22+**, **pnpm 10+**, and **PostgreSQL 15+** (15 is a hard
minimum — the schema uses `NULLS NOT DISTINCT`).

```bash
pnpm install

# Start a local database (or point DATABASE_URL at your own Postgres)
docker compose up -d

cp .env.example .env.local

pnpm db:migrate      # create the schema
pnpm db:seed         # load catalogue sample data

pnpm dev             # http://localhost:3000
```

Then try the whole loop: register as a student, open a school, start an
application, send the school a message; sign out, register again choosing
"I represent a school" and claiming that same school. The claim waits for
an administrator: register a third account, run
`pnpm admin:promote <that email>`, sign in as it at `/admin/login` (an
administrator signs in there, with a second step: on first sign-in it sets up
an authenticator app using the one-time code `pnpm admin:promote` printed, so set
`ADMIN_2FA_KEY` first, see `.env.example`), approve
the claim at `/admin/claims`, then sign back in as the school and open the application
from `/school`. Switch to Arabic with the عربي button in the
header.

Check it is wired up:

```bash
curl http://localhost:3000/api/v1/health
# {"data":{"status":"ok","checks":{"database":{"status":"ok","latencyMs":2},"migrations":{"status":"ok","applied":27,"expected":27}}}}
```

## Commands

| Command                        | Purpose                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`                     | Development server                                                                                                 |
| `pnpm build` / `pnpm start`    | Production build and serve (add `SITE_ACCESS_GATE=off` locally: a production process is closed by default, D-0053) |
| **`pnpm verify`**              | **format + lint + typecheck + unit tests + build.** Run before every commit                                        |
| **`pnpm verify:all`**          | **`verify` plus integration tests.** Run before every push                                                         |
| `pnpm test`                    | Unit tests (no database needed)                                                                                    |
| `pnpm test:integration`        | Integration tests (needs Postgres)                                                                                 |
| `pnpm test:e2e`                | Browser tests against the production build (13 to 16 minutes; needs a DB)                                          |
| `pnpm admin:promote <email>`   | Make an account an administrator (the first one can also use `/admin/bootstrap`)                                   |
| `pnpm admin:reset-2fa <email>` | Forget an administrator's authenticator and recovery codes (needs DB access)                                       |
| `pnpm lint` / `pnpm format`    | Lint / format                                                                                                      |
| `pnpm typecheck`               | `tsc --noEmit`                                                                                                     |
| `pnpm db:generate`             | Schema change → SQL migration (commit the result)                                                                  |
| `pnpm db:migrate`              | Apply migrations                                                                                                   |
| `pnpm db:seed`                 | Load catalogue data (idempotent)                                                                                   |
| `pnpm db:studio`               | Browse the database                                                                                                |

`pnpm verify` needs no database, so it never exercises `src/server/services/`,
where every price, filter and access rule lives. `pnpm verify:all` does, and it
needs a migrated database (`pnpm db:migrate` first). If you changed anything under
`src/app/` or `src/components/`, run `pnpm test:e2e` as well; CI runs it
separately after you push. The Chromium that Playwright wants may not be the one
installed: `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/path/to/chromium pnpm test:e2e`.

## Deploying (Vercel)

1. In the Vercel project, open **Storage** and create a Neon (Postgres)
   database, connected to the project with **Production** ticked. That sets
   `DATABASE_URL`. Any Postgres 15+ works; set `DATABASE_URL` (or
   `POSTGRES_URL`) by hand for another provider. `NEXT_PUBLIC_APP_URL` is
   optional: blank or unset falls back to Vercel's own deployment URL.
2. Deploy, or redeploy. Every production build runs `pnpm vercel-build`
   (`vercel.json`), which applies migrations before `next build` (D-0025).
   It never loads the demo schools in production (D-0054); a real catalogue
   is loaded only when the owner has set the approval variables for that one
   load (`scripts/prepare-database.ts`, `docs/catalogue/LOAD_RUNBOOK.md`; the
   decision record D-0067 still reads "Proposed"). If the database is
   missing or still a placeholder, the build stops and its log says what to
   set.
3. `GET /api/v1/health` should report the database and migrations as `ok`.
4. Error reports and an uptime check: `docs/MONITORING.md`. Backups and
   restore: `docs/BACKUP_RESTORE.md`.

To set up a database by hand instead: `DATABASE_URL=<string> pnpm db:migrate`
and `DATABASE_URL=<string> pnpm db:seed`.

### If the deployed site shows "Something went wrong on our side"

Every page reads the catalogue, so a database problem fails every page. Open
`/api/v1/health` on the same deployment:

| `checks` says                       | Meaning and fix                                                                                                                                                              |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `database.status: "not_configured"` | `DATABASE_URL` is missing, not a `postgres://` URL, or a placeholder such as `db.example.com`. Set it, then **redeploy**: a variable reaches only deployments made after it. |
| `database.status: "error"`          | Set, but the database did not answer. Check the connection string, and that the database allows connections from Vercel (Neon and Supabase do by default).                   |
| `migrations.status: "pending"`      | Reachable, but migrations are missing. Redeploy production (the build migrates), or run `db:migrate` by hand.                                                                |
| everything `ok`, page still fails   | Look up the page's **Reference** number in the Vercel function logs.                                                                                                         |

Preview and Production are separate environments in Vercel. A variable set
for one does not reach the other.

## Claude Code tooling

`.mcp.json` adds two MCP servers: context7 (library docs) and Playwright
(browser checks). Approve them once when Claude Code asks.
`.claude/settings.json` enables the caveman and claude-code-setup plugins
from their marketplaces. Nothing here needs an API key.

Also in `.claude/`:

- Hooks: Prettier runs on every file Claude edits; edits to committed
  migrations (`drizzle/NNNN_*.sql`, `drizzle/meta/`) are refused.
- Hooks also include a session-start hook that starts the local Postgres and
  creates the dev database in a cloud session.
- Skills: `bridge-design` (the design and UI-copy standard: tokens, RTL, money,
  compliance wording), `/pr-gate` (the section 13 merge gate as steps) and
  `/new-migration` (schema change to tested migration).
- Agents: `authz-reviewer` (access control) and `rtl-a11y-reviewer`
  (Arabic/RTL, accessibility, copy, checked in a browser).

## Environment

Copy `.env.example` to `.env.local`. Never commit a real credential — CI fails
if any `.env` file becomes tracked.

`process.env` is readable in exactly one file, `src/lib/env.ts`, where every
variable is validated. ESLint enforces this so a secret cannot reach a browser
bundle by accident.

## Architecture in one picture

```
src/app/         Next.js routes and pages — thin adapters
src/components/  Presentational React
src/server/      Portable business logic — MAY NOT import next or react
  ├─ domain/     Enums and state machines (pure, no I/O)
  ├─ db/         Drizzle schema and connection
  ├─ auth/       Actor type and authorisation predicates
  ├─ services/   Business operations (Actor is always the first argument)
  └─ http/       AppError → HTTP status (the only status-code file)
```

**Why the `src/server` boundary exists:** the product needs Android and iOS
apps later, reusing this backend. Native clients cannot invoke a Next.js Server
Action, so business logic cannot live there without forcing a rewrite to ship
mobile. The boundary is enforced by ESLint and fails CI — see
[`docs/DECISIONS.md`](docs/DECISIONS.md) D-0002.

## Diagrams

Mermaid diagrams drawn from the code, not from other documents: the C4 container
view, the application-start sequence, the server modules, deployment, the
database (ER), the domain types and the lifecycles. Start at
[`docs/diagrams/README.md`](docs/diagrams/README.md); each diagram lists the
source files it came from.

## Documentation

| Document                                         | Contents                                                 |
| ------------------------------------------------ | -------------------------------------------------------- |
| [`AGENTS.md`](AGENTS.md)                         | **Rules for every AI working on this repo. Read first.** |
| [`CLAUDE.md`](CLAUDE.md)                         | Claude Code specifics                                    |
| [`docs/PROJECT.md`](docs/PROJECT.md)             | Product vision, audience, scope                          |
| [`docs/PROJECT_STATE.md`](docs/PROJECT_STATE.md) | What works and what does not, honestly                   |
| [`handoff/README.md`](handoff/README.md)         | Handoff system: current state, next actions, checkpoint  |
| [`docs/AI_HANDOFF.md`](docs/AI_HANDOFF.md)       | Handoff log between AIs                                  |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)   | System design                                            |
| [`docs/DATABASE.md`](docs/DATABASE.md)           | Entities, constraints, migrations                        |
| [`docs/SECURITY.md`](docs/SECURITY.md)           | Security posture and open risk                           |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) | Tokens, components, motion, accessibility, RTL           |
| [`docs/DECISIONS.md`](docs/DECISIONS.md)         | Decisions with rationale                                 |
| [`docs/TASKS.md`](docs/TASKS.md)                 | Backlog                                                  |
| [`docs/TESTING.md`](docs/TESTING.md)             | Test strategy and results                                |

## Contributing

This repository is worked on by a human developer and three AIs (Quinn / Qwen
Coder, Claude Code, Google AI Studio / Gemini). GitHub is the shared memory —
if a decision is not recorded here, it does not exist.

Branches: `ai/quinn-<feature>`, `ai/claude-<feature>`, `ai/gemini-<feature>`.
`main` is protected; use pull requests. Full rules in
[`AGENTS.md`](AGENTS.md).

## A note on what this platform is

Bridge Knowledge is an independent platform. It is **not** a government
authority, and it does **not** grant visas or issue government approvals. It
helps people navigate those processes. School accreditations shown in the
product are claims supplied by schools unless explicitly verified.
