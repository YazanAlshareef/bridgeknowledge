# C4 container diagram

_Bridge Knowledge's deployable parts, the people who use them, and the outside systems they call. Drawn from the code at `e4b9b8e` (`main`, 2026-11-12), not from the other documents._

```mermaid
flowchart TB
  student(["<b>Student or parent</b><br/>Searches, gets a quote, applies,<br/>messages the school"])
  school(["<b>School staff</b><br/>Sees applications to their school,<br/>moves them, messages applicants"])
  admin(["<b>Administrator</b><br/>Approves school claims,<br/>runs the control room"])

  subgraph bk ["Bridge Knowledge (one Next.js deployment)"]
    direction TB
    guard["<b>Request guard</b><br/>[src/proxy.ts]<br/>Site access code, CSP nonce,<br/>refuses cross-site API writes"]
    web["<b>Web app</b><br/>[Next.js App Router: src/app, src/components]<br/>Server-rendered pages in English and Arabic.<br/>Pages call services directly;<br/>browser components call /api/v1"]
    api["<b>REST API</b><br/>[95 route handlers: src/app/api/v1]<br/>Thin: resolves the Actor,<br/>calls one service, maps errors"]
    core["<b>Service layer</b><br/>[src/server/services, domain, auth]<br/>All business rules and access checks.<br/>Takes an Actor, throws AppError"]
    ai["<b>AI gateway</b><br/>[src/server/ai]<br/>Daily token cap; the sales advisor is<br/>off unless AI_AGENTS_ENABLED is true"]
    worker["<b>Worker tick</b><br/>[GET /api/v1/internal/worker/tick,<br/>src/server/jobs]<br/>Claims queued jobs, runs them,<br/>records a heartbeat"]
    prep["<b>Deploy-time database setup</b><br/>[scripts/prepare-database.ts]<br/>Runs migrations on a Production build;<br/>loads the catalogue only when approved"]
  end

  db[("<b>PostgreSQL</b><br/>[Drizzle ORM, 27 migrations in drizzle/]<br/>Catalogue, users and sessions,<br/>applications, agent jobs")]

  gemini["<b>Google Gemini API</b><br/>[generativelanguage.googleapis.com]<br/>Text generation"]
  cron["<b>Vercel Cron</b><br/>[vercel.json: daily 03:17 UTC]"]
  gha["<b>GitHub Actions</b><br/>[.github/workflows/agent-worker.yml]<br/>Calls the worker every 5 minutes"]

  student -->|"HTTPS"| guard
  school -->|"HTTPS"| guard
  admin -->|"HTTPS, separate /admin/login with a second step"| guard
  guard --> web
  guard --> api
  web -->|"fetch /api/v1 from the browser"| api
  web -->|"server components"| core
  api --> core
  core -->|"SQL via Drizzle"| db
  core --> ai
  worker --> core
  ai -->|"HTTPS"| gemini
  cron -->|"Bearer CRON_SECRET"| worker
  gha -->|"Bearer CRON_SECRET"| worker
  prep -->|"migrate"| db
```

## How to read it

- **One deployment.** The web app, the API, the services and the worker are one Next.js project on one deploy. The boxes show the code boundaries inside it, not separate servers. The worker is a route that a scheduler calls.
- **The rule that keeps mobile possible.** `src/server/**` may not import `next` or `react` (enforced by ESLint). Pages and API routes are both clients of the service layer, so a native app could call the same `/api/v1` routes.
- **Pages do not all go through the API.** A server-rendered page such as `/schools` or `/dashboard` imports a service and calls it directly. Only browser-side components (for example the apply card) fetch `/api/v1`.
- **AI is optional and capped.** Only two services call the model gateway. The sales advisor (`/api/v1/advisor`) first asks `beginTask`, which refuses unless `AI_AGENTS_ENABLED` is exactly `true`; it also needs `GEMINI_API_KEY` and `GEMINI_MODEL`. The administrator's "check integration" action (`POST /api/v1/admin/agent-integrations/[key]/check`) calls Gemini when both are set and does not read `AI_AGENTS_ENABLED`. The worker's job handlers import only the daily-limit constant from the gateway and do not call the model.
- **The worker route is outside the access gate.** The request guard exempts `/api/v1/internal/worker/tick` (`EXEMPT_PATHS` in `access-gate.ts`); that route authenticates with `Authorization: Bearer $CRON_SECRET` instead, which is why the two scheduler arrows go straight to it.
- **Not in the code:** there is no email, SMS, payment or file-storage provider. The dependency list has none, and the only outbound host in `src/` is the Gemini one.
- **Where Postgres is hosted** is not decided by the code, which only reads `DATABASE_URL`. The deploy-time error text in `scripts/prepare-database.ts` points at a Neon database connected through Vercel.

## Drawn from

| Box               | Source files                                                                                                                                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request guard     | `src/proxy.ts`, `src/server/http/access-gate.ts`                                                                                                                                                                        |
| Web app           | `src/app/schools/page.tsx`, `src/app/dashboard/page.tsx`, `src/components/discovery/CourseApply.tsx`                                                                                                                    |
| REST API          | `src/app/api/v1/` (95 `route.ts` files), `src/server/http/responses.ts`                                                                                                                                                 |
| Service layer     | `src/server/services/`, `src/server/domain/`, `src/server/auth/`, `src/lib/current-actor.ts`                                                                                                                            |
| AI gateway        | `src/server/ai/gateway.ts`, `src/server/ai/provider.ts`, `src/lib/env.ts`, `src/server/services/sales-advisor.service.ts`, `src/server/services/ai-integration.service.ts`, `src/server/services/ai-agent-inprocess.ts` |
| Worker tick       | `src/app/api/v1/internal/worker/tick/route.ts`, `src/server/jobs/registry.ts`, `src/server/jobs/handlers.ts`                                                                                                            |
| Deploy-time setup | `scripts/prepare-database.ts`, `package.json` (`vercel-build`)                                                                                                                                                          |
| PostgreSQL        | `src/server/db/client.ts`, `src/server/db/schema/`, `drizzle/`                                                                                                                                                          |
| Schedulers        | `vercel.json`, `.github/workflows/agent-worker.yml`                                                                                                                                                                     |
