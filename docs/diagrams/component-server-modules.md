# Component diagram: source modules

_Which folders under `src/` import which, and the three import rules ESLint enforces. Drawn from the `import` statements in the code at `8fc2357` (`main`), not from the other documents. Simplified: arrows are folder to folder, a single import is enough to draw one, and `src/design` and `src/server/errors.ts` are not drawn._

```mermaid
flowchart TB
  proxy["<b>src/proxy.ts</b><br/>Request guard"]
  pages["<b>src/app (pages)</b><br/>Server-rendered pages, layouts"]
  api["<b>src/app/api/v1</b><br/>95 route.ts files"]
  comps["<b>src/components</b><br/>UI, server and browser components"]
  lib["<b>src/lib</b><br/>env.ts, current-actor.ts,<br/>locale and formatting helpers"]

  subgraph server ["src/server"]
    direction TB
    subgraph svc ["services (46 files, grouped)"]
      direction LR
      g1["Catalogue, search, schools"]
      g2["Accounts, family, agents"]
      g3["Applications, messaging,<br/>admissions"]
      g4["Advice and support"]
      g5["Operations"]
      g6["Administrator auth"]
      g7["Privacy and complaints"]
      g8["AI agent platform"]
    end
    auth["<b>auth</b><br/>Actor, access predicates,<br/>sessions, passwords"]
    domain["<b>domain</b><br/>Rules, enums, state machines"]
    db["<b>db</b><br/>client.ts, schema/"]
    http["<b>http</b><br/>responses, access-gate,<br/>client-ip, query, public-limit"]
    jobs["<b>jobs</b><br/>registry, handlers, types"]
    ai["<b>ai</b><br/>gateway, provider, index"]
    security["<b>security</b><br/>rate-limit, redact, security-log"]
  end

  pg[("PostgreSQL")]
  gemini["Google Gemini API"]

  r1["ESLint rule 1<br/>src/server may not import next, next/*,<br/>react, react-dom, server-only,<br/>@/components/* or @/app/*"]
  r2["ESLint rule 2<br/>src/components may not import<br/>@/server/db"]
  r3["ESLint rule 3<br/>process.env is read only<br/>in src/lib/env.ts"]

  proxy --> http
  proxy --> lib

  pages --> comps
  pages --> svc
  pages --> auth
  pages --> domain
  pages --> lib

  api --> http
  api --> svc
  api --> auth
  api --> domain
  api --> security
  api -->|"worker tick route only"| jobs
  api --> lib

  comps --> lib
  comps -->|"constants and types"| domain
  comps -->|"types, plus site-header.tsx"| svc
  comps -->|"type only, admin/agents/guard.ts"| auth

  lib -->|"current-actor.ts, read-destinations.ts,<br/>linked-students.ts"| svc
  lib -->|"current-actor.ts, read-destinations.ts"| auth
  lib -->|"locale-server.ts"| domain

  svc --> auth
  svc --> db
  svc --> domain
  svc --> security
  svc --> ai
  svc -->|"agent-worker.service.ts: jobs/types"| jobs

  jobs --> svc
  jobs --> ai
  jobs --> db
  jobs --> auth
  jobs --> domain

  auth --> db
  auth -->|"type only"| domain
  http --> security
  security --> db
  ai --> db
  db --> domain

  server -.->|"env.ts, format-money, arabic-count"| lib

  db -->|"SQL via Drizzle"| pg
  ai -->|"HTTPS"| gemini

  r1 -.- server
  r2 -.- comps
  r3 -.- lib
```

## How to read it

- **Arrows mean "imports".** Each arrow was found by scanning every `import` and `export ... from` in `src/` and grouping by folder. A labelled arrow names the files that make it. Unlabelled arrows have many files behind them.
- **Pages and routes are siblings.** Pages (`src/app`) and routes (`src/app/api/v1`) both import services. Pages import services directly, with 45 value imports in the scan. Routes also import `src/server/http` (`responses.ts`) and `src/lib/current-actor.ts`. No page file imports `src/server/http`, `db`, `ai` or `jobs`, and no route imports `db` or `ai`.
- **`src/lib/current-actor.ts` is the bridge.** It reads `next/headers` and builds the `Actor` through `AuthService`, so it lives outside `src/server`. That is why `src/lib` has arrows into `src/server`, and why `src/server` also points back at `src/lib`.
- **`src/server` and `src/lib` import each other.** `src/server` imports `src/lib/env.ts` from `ai`, `auth`, `db`, `jobs`, `security` and `services` (and `http/access-gate.ts`, type only). `domain/pricing.ts` and `domain/marketing.ts` import `format-money` and `arabic-count`. `src/lib` imports services, auth and `domain/locale`. ESLint does not forbid either direction.
- **Components.** `src/components` imports `src/lib` and `src/server/domain` (constants such as `PRICE_LIMITS`), plus 48 type-only import statements of service types. The one place a component runs a service is `src/components/ui/site-header.tsx`, which constructs `MessagingService` and `ShortlistService`. `src/components/admin/agents/guard.ts` imports the `AppError` class from `src/server/errors.ts` and the `AuthenticatedActor` type from `src/server/auth/context.ts` (the type-only arrow to `auth`).
- **Inside `src/server`.**
  - `domain` imports only `src/lib` (two files) among `src` modules.
  - `db/schema` imports `domain` for enums and constants.
  - `auth` imports `domain` for a type only.
  - `services` is the busiest module: it imports `auth`, `db`, `domain`, `security`, `ai` (three services: `ai-integration`, `sales-advisor`, `agent-runtime-overview`) and `jobs/types`.
  - `jobs` calls back into `services`, which makes a `jobs` and `services` cycle. The `services` side is only `agent-worker.service.ts` importing `jobs/types`.
  - `http/public-limit.ts` imports `security/rate-limit`.
- **AI wiring, as imported.** `admissions`, `complaint`, `marketing`, `sales-advisor`, `support-agent`, `visa-guidance` and `agent-worker.service.ts` import `./ai-agent-inprocess`, and so does `src/server/jobs/handlers.ts`. In `src/`, `modelGateway()` is called only from `ai-integration.service.ts` and `sales-advisor.service.ts` (a grep outside `src/server/ai` found no other caller).
- **The three ESLint rules** are in `eslint.config.mjs`. Rule 1 and rule 2 are `no-restricted-imports` blocks scoped by `files`. Rule 3 is a `no-restricted-properties` block on `process.env` for `src/**/*.{ts,tsx}` with `src/lib/env.ts` ignored. A scan of `src/` found `process.env` as code only in `src/lib/env.ts`; `src/server/auth/session-token.ts` mentions it in a comment.
- **What ESLint does not enforce here:** that pages call services, that routes stay thin, that `src/lib` stays free of `src/server`, or that `src/components` avoids services. Those hold today only as far as the scan shows.
- **Not drawn:** `src/design` (imported by pages and `components/ui/toast.tsx`), `src/server/errors.ts` (imported across layers), tests, `scripts/` (which import from `src/server`), and the `next` and `react` packages.

### The 46 files in `src/server/services`

| Group in the diagram                    | Files                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Catalogue, search, schools (9)          | `school-search.service.ts`, `school-search.types.ts`, `course-price-sql.ts`, `destinations.service.ts`, `destinations.types.ts`, `catalogue-import.service.ts`, `sitemap.service.ts`, `price-proposal.service.ts`, `school-claims.service.ts`                                                                                                                                                                                  |
| Accounts, family, agents (5)            | `auth.service.ts`, `preferences.service.ts`, `shortlist.service.ts`, `guardianship.service.ts`, `agent-links.service.ts` (a link between a human agent and a student; "agent" alone means a human advisor in this codebase)                                                                                                                                                                                                    |
| Applications, messaging, admissions (3) | `application.service.ts`, `messaging.service.ts`, `admissions.service.ts`                                                                                                                                                                                                                                                                                                                                                      |
| Advice and support (5)                  | `sales-advisor.service.ts`, `support-agent.service.ts`, `support-case.service.ts`, `knowledge.service.ts`, `visa-guidance.service.ts`                                                                                                                                                                                                                                                                                          |
| Operations (4)                          | `care-task.service.ts`, `marketing.service.ts`, `project-blocker.service.ts`, `health.service.ts`                                                                                                                                                                                                                                                                                                                              |
| Administrator auth (3)                  | `admin-auth.service.ts`, `admin-audit.ts`, `admin-reset.ts`                                                                                                                                                                                                                                                                                                                                                                    |
| Privacy and complaints (2)              | `data-requests.service.ts`, `complaint.service.ts`                                                                                                                                                                                                                                                                                                                                                                             |
| AI agent platform (15)                  | `agent-contact-sync.ts`, `agent-finding.service.ts`, `agent-jobs.service.ts`, `agent-org.service.ts`, `agent-records.service.ts`, `agent-runtime-overview.service.ts`, `agent-task.service.ts`, `agent-worker.service.ts`, `ai-agent-approval.service.ts`, `ai-agent-execution.service.ts`, `ai-agent-inprocess.ts`, `ai-agent-registry.service.ts`, `ai-agent-reporter.ts`, `ai-agent-shared.ts`, `ai-integration.service.ts` |

The grouping is this diagram's, made from file names and the code each file holds. It is not a folder structure in the repository: the files all sit in one directory.

## Drawn from

| Box or arrow                 | Source files                                                                                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ESLint rules 1 to 3          | `eslint.config.mjs` (the `src/server/**/*.ts`, `src/**/*.{ts,tsx}` and `src/components/**/*.{ts,tsx}` blocks)                                                  |
| Request guard                | `src/proxy.ts` (imports `src/lib/env`, `src/lib/theme-preview`, `src/server/http/access-gate`, `src/server/http/responses`)                                    |
| Pages to services            | `src/app/page.tsx` (`school-search.service`), `src/app/account/privacy/page.tsx` (`data-requests.service`)                                                     |
| Routes to `http`, `services` | `src/app/api/v1/account/data-requests/route.ts`, `src/server/http/responses.ts`                                                                                |
| Routes to `jobs`             | `src/app/api/v1/internal/worker/tick/route.ts` (`@/server/jobs/registry`)                                                                                      |
| Bridge in `src/lib`          | `src/lib/current-actor.ts`, `src/lib/read-destinations.ts`, `src/lib/linked-students.ts`, `src/lib/locale-server.ts`                                           |
| Components and services      | `src/components/ui/site-header.tsx`, `src/components/admin/agents/guard.ts`, `src/components/admin/pricing/ProposalForm.tsx`                                   |
| Services to `ai`, `jobs`     | `src/server/services/ai-integration.service.ts`, `sales-advisor.service.ts`, `agent-runtime-overview.service.ts`, `agent-worker.service.ts`                    |
| `jobs`                       | `src/server/jobs/registry.ts`, `src/server/jobs/handlers.ts`                                                                                                   |
| `auth`, `db`, `domain`       | `src/server/auth/context.ts`, `src/server/auth/session-store.ts`, `src/server/db/client.ts`, `src/server/db/schema/catalog.ts`, `src/server/domain/pricing.ts` |
| `http`, `security`, `ai`     | `src/server/http/public-limit.ts`, `src/server/security/rate-limit.ts`, `src/server/ai/index.ts`, `src/server/ai/provider.ts`                                  |
| Gemini endpoint              | `src/server/ai/provider.ts` (`GEMINI_ENDPOINT`)                                                                                                                |
