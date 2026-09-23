# AGENTS.md — instructions for every AI working on Bridge Knowledge

This file applies to **all** coding AIs: Quinn (Qwen Coder), Claude Code,
Google AI Studio / Gemini, and any other agent.

Read this before you touch anything.

---

## 0. Canonical architecture — settled, do not re-litigate

Ratified in `docs/DECISIONS.md` **D-0010**. If you were about to choose any of
these, it is already chosen.

|                  | Canonical                                             |
| ---------------- | ----------------------------------------------------- |
| Canonical branch | **`main`**                                            |
| Language         | TypeScript, strict                                    |
| Web framework    | **Next.js, App Router** — not Vite + React            |
| Styling          | Tailwind CSS v4 + CSS custom-property tokens          |
| Database         | **PostgreSQL 15+**                                    |
| ORM              | **Drizzle** — not Prisma                              |
| Migrations       | drizzle-kit, generated SQL committed                  |
| Business logic   | **`src/server/` only**                                |
| API              | **REST at `/api/v1/`**                                |
| Authorisation    | Application layer, `Actor`-based                      |
| Auth provider    | **Still open** — must work for native mobile (D-0006) |
| Testing          | Vitest (unit + integration), Playwright (e2e)         |
| Package manager  | pnpm, Node 22                                         |

**The one test that decides whether a change is finished:**

> Could an Android app call this?

If a capability is only reachable by rendering a page or invoking a server
action, the answer is no and the work is incomplete. This is the whole reason
the architecture is shaped the way it is.

If you think a ruling above is wrong, open a pull request that supersedes
D-0010 with your reasoning. Do **not** build the alternative alongside it. Two
architectures in one repository is the failure mode all of this exists to
prevent.

---

## 1. The repository is the source of truth

GitHub is the shared memory of this project. Another AI cannot see your
conversation. If a decision is not written in this repository, it does not
exist.

Resolve conflicting information in this order:

1. The current code
2. `AGENTS.md` (this file)
3. `CLAUDE.md` and other agent rule files
4. `docs/PROJECT_STATE.md`
5. `docs/ARCHITECTURE.md`
6. `docs/DECISIONS.md`
7. `docs/AI_HANDOFF.md`
8. `docs/TASKS.md`
9. `README.md`
10. Conversation instructions

Code beats documentation. If a document describes something the code does not
do, the document is wrong — fix the document.

## 2. Before you start work

```bash
git status
git fetch origin
cat docs/PROJECT_STATE.md
cat docs/AI_HANDOFF.md
```

Check whether another agent recently touched the area you are about to change.
If so, read their handoff entry first.

## 3. The one architectural rule you must not break

`src/server/**` contains the business logic that the future **Android and iOS
apps will reuse**. It must stay framework-agnostic.

It may **not** import:

- `next` or `next/*`
- `react` or `react-dom`
- anything under `src/components/` or `src/app/`

This is enforced by ESLint and fails CI. It is not a style preference — it is
the reason the mobile apps will be possible without a rewrite.

The layering:

```
src/app/         Next.js routes and pages. Thin. Adapts HTTP <-> services.
src/components/  Presentational React. No database access.
src/server/      Portable business logic. No framework imports.
  ├─ domain/     Enums, rules, state machines. Pure. No I/O.
  ├─ db/         Drizzle schema and connection.
  ├─ auth/       Actor type and authorisation predicates.
  ├─ services/   Business operations. Take an Actor as the first argument.
  └─ http/       AppError -> HTTP status mapping. The only status-code file.
```

If you need a new capability, put the logic in `src/server/services/` and add a
thin route in `src/app/api/v1/` that calls it.

## 4. Security rules (non-negotiable)

- **Never** commit a real credential. `.env.example` holds placeholders only.
  CI fails if any `.env` file is tracked.
- **Never** read `process.env` outside `src/lib/env.ts`. ESLint enforces this.
- **Never** put a secret behind a `NEXT_PUBLIC_` prefix. That prefix means the
  value is compiled into the browser bundle.
- **Never** trust the frontend for authorisation. Every service checks the
  `Actor` it is given. Hiding a button is not a permission check.
- Sensitive documents (passports, visas, financial proof) go in **private**
  storage, reached only through short-lived signed URLs issued after a
  server-side authorisation check.
- Collect the minimum personal data needed for the step the user is on. Saudi
  Arabia's PDPL applies to much of our audience.
- Bridge Knowledge is **not** a government authority. Never write copy implying
  the platform grants visas or issues government approvals.

Full detail: `docs/SECURITY.md`.

## 5. Database rules

- Schema changes go through migrations. Edit `src/server/db/schema/*`, then run
  `pnpm db:generate` and commit the generated SQL in `drizzle/`.
- CI fails if the schema changed without a committed migration.
- Never hand-edit an already-applied migration. Add a new one.
- Money is an **integer in minor units** plus an ISO 4217 code. Never a float.
- Percentages are basis points (1000 = 10%).
- Put real invariants in the database as constraints, not only in application
  code. See `tests/integration/schema-constraints.test.ts`.

Full detail: `docs/DATABASE.md`.

## 6. Before you finish work

Run the full gate:

```bash
pnpm verify          # format, lint, typecheck, unit tests, build
pnpm test:integration   # needs a running database
pnpm test:e2e           # needs a running database
```

Then:

1. Review your own diff.
2. Update `docs/PROJECT_STATE.md`.
3. Add an entry to `docs/AI_HANDOFF.md`.
4. Update `docs/TASKS.md`.
5. Record any significant choice in `docs/DECISIONS.md`.
6. Commit with a descriptive message.

## 7. Git workflow

- Branch names: `ai/quinn-<feature>`, `ai/claude-<feature>`, `ai/gemini-<feature>`.
- `main` is protected. Open a pull request.
- Never force-push a shared branch.
- Never rewrite shared history.
- Never delete or overwrite another agent's work. If you disagree with it, say
  so in the pull request.
- Never merge only because it compiles.

## 8. Honesty requirements

These matter more than appearing productive.

- Do not write "implemented" unless the code exists and you ran it.
- Do not claim a database is connected unless the app actually connected.
- Do not claim an integration works unless you tested it.
- Record known limitations in `docs/PROJECT_STATE.md` under "What does not work".
- If you were blocked, say you were blocked and why.

A handoff that honestly says "I got halfway and here is where it breaks" is
worth far more to the next agent than one that claims success.

## 9. Do not overbuild

The first version needs to feel like a real product, not have every
integration. Use realistic seeded data where an external system does not exist
yet. Do not build real airline APIs, government visa integrations, payment
infrastructure, or native mobile apps unless explicitly asked.

## 10. Design

Nobody owns the visual design yet. It is a collaboration between the human
developer, Claude Code and Google AI Studio.

- Centralise design tokens in `src/app/globals.css`. Do not scatter hex codes.
- Build reusable components in `src/components/ui/`.
- Do not copy Edvoy, Masiratna, LSI or any other site. They are references for
  product patterns only. Bridge Knowledge needs its own identity.

---

## 11. Who does what

Three agents work here. The lanes exist so two agents cannot solve the same
problem two different ways.

### Quinn (Qwen Coder) — implementation

**Owns:** services, API routes, database queries, migrations, tests, bug
fixes, refactors, TypeScript and build errors.

**Works in:** `src/server/services/`, `src/server/db/`, `src/app/api/`,
`tests/`, `drizzle/`.

**Rules:**

- Business logic goes in `src/server/services/`. A route handler parses the
  request, calls a service, and maps the result. Nothing else.
- Every service takes an `Actor` as its first argument and checks authorisation
  itself. Never trust the caller to have checked.
- A schema change requires `pnpm db:generate` and the committed SQL. CI fails
  otherwise.
- Write the refusal tests, not just the happy path. An authorisation layer that
  lets the right people in and also the wrong people passes every happy-path
  test.
- Do not redefine architecture. If a task seems to require it, stop and say so
  in the pull request.

### Gemini (Google AI Studio) — product and UI

**Owns:** visual design, layout, component design, copy, interaction and
responsive behaviour, RTL and Arabic presentation.

**Works in:** `src/app/**/page.tsx`, `src/components/`, `src/app/globals.css`.

**Rules:**

- Propose colour and type changes as **token values** in `globals.css`, not as
  hard-coded classes in components. A palette expressed as tokens can be
  adopted in minutes; one scattered through components cannot.
- Components never query the database and never import from `@/server/db`.
  ESLint blocks it.
- If a design needs data the API does not expose, say so in the pull request.
  Do not reach around the API to get it.
- **Do not change the stack.** AI Studio may scaffold Vite, a different router,
  or its own data layer. That output is a starting point for _visual ideas
  only_. Porting its architecture into this repository is the specific thing
  D-0010 forbids.
- Do not restructure `src/server/`. Frontend work should never need to.

### Claude Code — architecture, security, review

**Owns:** architecture, the database schema, authorisation design, security,
integrations, and final review.

**Rules:**

- Claude's output is not automatically correct. Quinn and the human developer
  should challenge it.
- Reviews against the checklist in `CLAUDE.md`.
- Owns `docs/DECISIONS.md`. A new architectural decision is a new record, not
  an edit to an old one.
- Should say plainly when a request rests on a false premise, rather than
  producing work that appears to satisfy it.

### Shared, regardless of agent

- Branches: `ai/quinn-*`, `ai/gemini-*`, `ai/claude-*`.
- Run `pnpm verify` before every commit.
- Update `docs/PROJECT_STATE.md`, `docs/AI_HANDOFF.md` and `docs/TASKS.md`
  when you finish meaningful work.
- Never claim something works that you did not run.
