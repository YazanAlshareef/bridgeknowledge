# AGENTS.md — instructions for every AI working on Bridge Knowledge

This file applies to **all** coding AIs: Quinn (Qwen Coder), Claude Code,
Google AI Studio / Gemini, and any other agent.

Read this before you touch anything.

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
