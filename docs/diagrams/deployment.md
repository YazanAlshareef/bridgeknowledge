# Deployment diagram

_What runs where, and what starts it: the GitHub Actions workflows, the Vercel build and runtime, the scheduler calls and the database. Drawn from `vercel.json`, `package.json`, `.github/workflows/`, `scripts/` and `src/` at `8fc2357` (`main`), not from the other documents. Simplified: settings that live in the Vercel or GitHub dashboards are not in the code and are marked as such._

```mermaid
flowchart TB
  visitor(["<b>Visitor</b><br/>Browser"])
  settings["<b>Vercel and GitHub settings</b><br/>NOT in the repository:<br/>Git connection, which branch is Production,<br/>environment variables, which database"]

  subgraph gh ["GitHub"]
    direction TB
    repo["<b>Repository</b><br/>push, pull request, manual run"]
    ci_static["<b>CI job: static</b><br/>every push to main, ai/** and claude/**,<br/>every pull request, manual<br/>install, audit, format, lint, typecheck, unit tests"]
    ci_db["<b>CI job: database</b><br/>pull request, manual, push to main<br/>migrate, drift check, seed, integration tests"]
    ci_e2e["<b>CI job: e2e</b><br/>pull request into main, or manual<br/>migrate, seed, Playwright on a production build"]
    ci_secrets["<b>CI job: secrets</b><br/>every trigger<br/>fails if a .env file is tracked"]
    ci_pg[("Postgres 16 service container<br/>one per database or e2e job")]
    gha_worker["<b>Workflow: Agent worker tick</b><br/>[agent-worker.yml]<br/>cron every 5 minutes, or manual<br/>curl with Bearer CRON_SECRET"]
  end

  subgraph vc ["Vercel"]
    direction TB
    build["<b>Build, every deployment</b><br/>[vercel.json buildCommand]<br/>pnpm vercel-build =<br/>tsx scripts/prepare-database.ts then next build"]
    prep["<b>scripts/prepare-database.ts</b><br/>Does nothing unless VERCEL_ENV is production.<br/>Production without a usable database URL:<br/>build fails"]
    setup["<b>scripts/database-setup.ts</b><br/>Takes an advisory lock, applies the drizzle/ migrations.<br/>Demo schools only if demoCatalogueAllowed(), which is false<br/>when VERCEL_ENV is production"]
    cat["<b>scripts/catalogue-deploy.ts</b><br/>Loads data/catalogue/schools.merged.json only if<br/>CATALOGUE_LOAD_APPROVAL and CATALOGUE_LOAD_SHA256 are set<br/>and match, and that file is not yet in catalogue_loads.<br/>One transaction, then a read-only post-check"]
    gate["<b>Site access gate</b><br/>[src/proxy.ts, access-gate.ts]<br/>Production: Basic auth with SITE_ACCESS_CODE<br/>or 503 if no usable code.<br/>Other environments: off unless a code is set"]
    site["<b>Running site</b><br/>Next.js pages and /api/v1 routes<br/>Reads DATABASE_URL<br/>Does not run migrations"]
    tick["<b>GET /api/v1/internal/worker/tick</b><br/>Exempt from the gate. Needs Bearer CRON_SECRET:<br/>503 if unset or under 32 characters, 401 if wrong.<br/>Runs one worker tick, budget 45 s, maxDuration 60 s"]
    cron["<b>Vercel Cron</b><br/>[vercel.json crons]<br/>17 3 * * * (daily, UTC)"]
  end

  pg[("<b>PostgreSQL</b><br/>Provider and hosting are not decided by the code")]
  gemini["<b>Google Gemini API</b><br/>generativelanguage.googleapis.com"]

  repo --> ci_static
  repo --> ci_db
  repo --> ci_e2e
  repo --> ci_secrets
  ci_db --> ci_pg
  ci_e2e --> ci_pg

  settings -.->|"decides what is built<br/>and what the variables hold"| build
  build --> prep
  prep -->|"production only"| setup
  setup -->|"migrate over the direct URL<br/>when one is set"| pg
  prep -->|"then, after the migrations"| cat
  cat -->|"if approved"| pg

  visitor -->|"HTTPS"| gate
  gate --> site
  site -->|"SQL"| pg
  site -->|"HTTPS, if configured"| gemini

  cron -->|"Bearer CRON_SECRET"| tick
  gha_worker -->|"HTTPS to WORKER_TICK_URL<br/>Bearer CRON_SECRET"| tick
  tick -->|"claim and run jobs"| pg
```

## How to read it

- **Two homes for automation.** GitHub Actions has two workflow files: `ci.yml` (checks) and `agent-worker.yml` (a scheduler). Vercel has two things the repository configures: the build command and one cron entry (`vercel.json`). No job in `ci.yml` mentions Vercel or deploys anything (a search for `deploy`, `vercel` and `curl` in that file finds nothing).
- **What starts a Vercel build is not in the code.** No workflow calls Vercel, and `vercel.json` has no branch setting. The only statement in the repository that links `main` to Production is text in `src/server/domain/blockers.ts` ("Merging to main starts a production deployment that migrates the database"), and another entry there mentions Vercel preview deployments for a pull request. Treat "Production is `main`, Preview is one per pull request" as what that text says, not as something the code configures.
- **The build step has three scripts, in order.**
  - `pnpm vercel-build` is `tsx scripts/prepare-database.ts && next build`, so a failure in the first stops the second.
  - `prepare-database.ts` returns without doing anything unless `VERCEL_ENV` is exactly `production`. A Preview build, a CI build and a local build therefore never migrate or load data from this path. It uses `migrationDatabaseUrl()`, which prefers the direct (unpooled) URL of the same provider family as `DATABASE_URL`.
  - `database-setup.ts` takes the advisory lock (it waits up to 10 minutes for another deploy), runs the migrations in `drizzle/` and may load the demo catalogue. In the production path that last step cannot happen, because `demoCatalogueAllowed()` is false for `VERCEL_ENV=production`.
  - `catalogue-deploy.ts` runs after the migrations and skips with one log line unless both `CATALOGUE_LOAD_APPROVAL` (exactly `APPROVE CATALOGUE LOAD`) and `CATALOGUE_LOAD_SHA256` (matching the file in the deployed commit) are set. It also skips when that file's sha256 is already in `catalogue_loads`. Once it starts, a problem in the file, a failed import or a post-check violation fails the build.
  - The running site does not migrate. In `src/` and `scripts/`, the only call to Drizzle's `migrate(` is in `scripts/database-setup.ts`.
- **The site access gate.** `src/proxy.ts` runs the gate first on every request its matcher covers, API included. In Production (`VERCEL_ENV=production`, or `NODE_ENV=production` when `VERCEL_ENV` is unset) the gate is required: a code of 16 or more characters gives HTTP Basic auth, anything else gives a 503 for every request. In other environments it is off unless `SITE_ACCESS_CODE` is set (a code under 16 characters then closes the site with a 503). `SITE_ACCESS_GATE=off` switches it off. The one path it lets through is the worker tick, which checks its own secret.
- **Two schedulers call the same route.** Vercel Cron calls it daily at 03:17 UTC. The GitHub workflow calls it every five minutes with `curl` (90 s limit), but only if the repository secrets `WORKER_TICK_URL` and `CRON_SECRET` exist: without them it logs a notice and ends successfully. It also refuses a URL that does not start with `https://` and fails the run on any status other than 200. The comments in `agent-worker.yml` and the tick route say Vercel Cron sends the bearer token itself and that a Hobby plan allows at most one cron run a day. Those are claims about Vercel, not behaviour in this repository.
- **What a tick does.** The route calls `ensureDefaultSchedules()` and then `createWorker().tick(...)` from `src/server/jobs/registry.ts`. The tick recovers expired jobs, enqueues due schedules, claims and runs jobs until its budget is nearly used, and writes a heartbeat. A tick that fails (for example, database unreachable) records the error and the route still answers 200, per the code in `agent-worker.service.ts` and the route's comment.
- **CI runs on throwaway Postgres.** The `database` and `e2e` jobs start a `postgres:16-alpine` container with a fixed local URL set in the workflow's `env`. The `static` job needs no database. CI does not run `next build` itself except through `pnpm test:e2e`, whose Playwright config runs `pnpm build && pnpm start`.
- **Where Postgres lives is not decided by the code.** The code reads `DATABASE_URL`, or `POSTGRES_URL` when that is absent, and a direct URL from the matching family. Comments in `src/lib/env.ts` name Neon, Vercel Postgres and Supabase integrations as ones whose variable names it accepts. The failure text in `prepare-database.ts` tells the owner to create a Neon database under Vercel Storage. An entry in `blockers.ts` says a Neon database "has not been confirmed". Nothing in the code says which one is in use, or whether a Preview deployment points at the same database as Production.
- **Not drawn:** the other environment variables (`GEMINI_API_KEY`, `AI_AGENTS_ENABLED`, `SITE_INDEXING` and so on), the `X-Robots-Tag` and security headers in `next.config.ts`, the local `docker-compose.yml` database, and any DNS or email setup. A search of `scripts/`, `.github/`, `vercel.json`, `package.json` and `next.config.ts` for DNS, CNAME, SMTP and common email-provider names found only host-name validation in `scripts/catalogue-import-guard.ts`, and `package.json` lists no email package.

## Drawn from

| Box                              | Source files                                                                                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CI jobs and triggers             | `.github/workflows/ci.yml` (`on:`, and `static`, `database`, `e2e`, `secrets` with their `if:` lines)                                                           |
| Postgres container in CI         | `.github/workflows/ci.yml` (`services.postgres`), `playwright.config.ts` (`webServer`)                                                                          |
| Worker workflow                  | `.github/workflows/agent-worker.yml`                                                                                                                            |
| Build command and cron           | `vercel.json`, `package.json` (`vercel-build`)                                                                                                                  |
| Build-time database step         | `scripts/prepare-database.ts`, `scripts/database-setup.ts`, `src/lib/env.ts` (`vercelEnvironment`, `migrationDatabaseUrl`, `demoCatalogueAllowed`)              |
| Catalogue load                   | `scripts/catalogue-deploy.ts`, `scripts/catalogue-deploy-lib.ts`, `scripts/catalogue-import-guard.ts` (`APPROVAL_PHRASE`)                                       |
| Site access gate                 | `src/proxy.ts`, `src/server/http/access-gate.ts`, `src/lib/env.ts` (`siteAccessGate`, `isProductionEnvironment`)                                                |
| Worker tick                      | `src/app/api/v1/internal/worker/tick/route.ts`, `src/lib/env.ts` (`workerSecret`), `src/server/jobs/registry.ts`, `src/server/services/agent-worker.service.ts` |
| Running site and database client | `src/server/db/client.ts`, `src/lib/env.ts` (`serverEnv`)                                                                                                       |
| Gemini call                      | `src/server/ai/provider.ts` (`GEMINI_ENDPOINT`)                                                                                                                 |
| Statements about Production      | `src/server/domain/blockers.ts` (text only, not configuration)                                                                                                  |
