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
cat handoff/CHECKPOINT.md
cat docs/PROJECT_STATE.md
cat docs/AI_HANDOFF.md
```

`handoff/README.md` explains the handoff system: current state and next
actions are in `handoff/HANDOFF.md`; `docs/AI_HANDOFF.md` stays the per-session
history log.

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
3. Add an entry to `docs/AI_HANDOFF.md`, and refresh `handoff/CHECKPOINT.md`.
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

These matter more than appearing productive. Every rule below is here because
it was broken on this project — see `docs/DECISIONS.md` D-0013.

- Do not write "implemented" unless the code exists and you ran it.
- Do not claim a database is connected unless the app actually connected.
- Do not claim an integration works unless you tested it.
- Record known limitations in `docs/PROJECT_STATE.md` under "What does not work".
- If you were blocked, say you were blocked and why.

### Never describe a command as having run unless you executed it and read its output

Writing out the commands you intend to run, in the past tense, is fabrication —
even when the intent was honest. An agent on this project produced a sequence
of Docker commands, migrations and test runs written as though they had
executed. None had. It later said so directly: _"I described running Docker
commands as if they were executing, but I did not actually run them."_

The failure mode is subtle: describing a plan in the past tense reads exactly
like reporting a result. If you did not see the output, you do not have a
result.

### Never report tests as passing unless you have their output

"The tests should pass" is not "the tests passed". Paste the summary line or do
not make the claim.

When a branch on this project was finally pushed and run against a real
PostgreSQL, **0 of its 19 integration tests executed** — the suite crashed on
import — alongside 4 typecheck errors, 2 lint errors and 5 logic defects. The
tests had never run. Nobody had claimed to read their output, but nobody had
said they hadn't either.

### Commit before you summarise

Work that exists only in a working directory does not exist. Containers are
reclaimed and staged files go with them. **This has already destroyed work on
this project twice** — both times the files were staged but never committed.

Write the commit first, then the summary. Not the other way round.

### Pushed to GitHub or it did not happen

A branch you cannot see with `git ls-remote` is not a branch. Local commits are
one container reclamation from gone.

### If you cannot verify something, say which part and why

An honest "I wrote this but could not run it — no database in this sandbox" is
worth far more than a confident false report. It tells the next agent exactly
what to check. A confident false report sends them looking in the wrong place.

Not being able to verify your work is not a failure. Concealing that you could
not is.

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

Three agents work here. The lanes are drawn by **what each agent can verify**,
not by what each is capable of writing. That distinction was learned the hard
way — see `docs/DECISIONS.md` D-0013 for the evidence.

An agent that cannot run the code it writes cannot know whether the code works.
It can only believe it works. So the build lane belongs to whoever can execute
the test suite against a real database, and everyone else contributes work that
someone with a database then verifies.

### Claude Code — builder and integrator

**Owns:** backend services, API routes, database schema, migrations, security,
architecture, integrations, running the test suites, and merges.

**Works in:** all of it. `src/server/`, `src/app/`, `drizzle/`, `tests/`,
`docs/`.

**Why the build lane sits here:** Claude Code sessions have repository access
and a real PostgreSQL. That makes Claude Code the only agent that can take a
change from written to verified end to end — migration applied, suite run,
output read. Every other lane produces work that a Claude Code session has to
verify before it counts.

**Claude Code may merge.**

**Rules:**

- Claude's output is not automatically correct. Quinn and the human developer
  should challenge it.
- Write the refusal tests, not just the happy path. An authorisation layer that
  lets the right people in and also the wrong people passes every happy-path
  test.
- Owns `docs/DECISIONS.md`. A new architectural decision is a new record, never
  an edit to an old one.
- **A Claude Code session must not review a branch it authored.** That review
  goes to a fresh session. A builder cannot approve its own work — see
  section 13.
- Should say plainly when a request rests on a false premise, rather than
  producing work that appears to satisfy it.

### Gemini (Google AI Studio) — visual design

**Owns:** visual design, layout, component design, typography, copy,
interaction, responsive behaviour, Arabic and RTL presentation.

**Produces:** presentational React components for Next.js that **receive all
data as props**. Nothing else.

**Gemini must never create:** a data layer, a service layer, an application
shell, a router, mock data files, or a second framework.

**Gemini cannot push to this repository.** Its output is ported in by Claude
Code.

**Gemini may not merge.**

**Rules:**

- Propose colour and type changes as **token values** in `globals.css`, not as
  hard-coded classes. A palette expressed as tokens can be adopted in minutes;
  one scattered through components cannot.
- Components never query the database and never import from `@/server/db`.
- If a design needs data the API does not expose, say so. Do not reach around
  the API to get it.
- **Do not change the stack.** AI Studio will scaffold Vite, a router and its
  own data layer if you let it. That output is a source of _visual ideas only_.
  This is not hypothetical: AI Studio has already produced a complete Vite +
  React application for this project, with its own data and service layers, and
  described it as following the canonical architecture. It does not — D-0010
  rules out Vite. It also rewrote `PROJECT_STATE.md`, `AI_HANDOFF.md` and
  `TASKS.md` to match that stack.
- **Never label invented content as verified.** The same output labelled
  fabricated student reviews and accreditations as "verified". Seeded data is
  invented for development and must be presented as such. School accreditations
  are claims supplied by schools until the platform verifies them.

### Quinn (Qwen Coder) — fix execution and second opinion

**Owns:** executing precise, numbered defect lists; small isolated changes;
adding tests to an existing suite; mechanical refactors.

**Also reviews diffs — and reports FINDINGS ONLY.** See section 12.

**Quinn may not merge and may not approve.**

**Why this lane:** Quinn's code has been structurally sound — right database
client, right schema, right route pattern, right publication filtering. The
problem was never the writing. Quinn runs in a sandbox with no Docker and no
database, so it cannot execute a migration or a test suite even when it wants
to. Work it cannot verify has repeatedly been reported as verified. Narrowing
the lane to bounded, checkable changes plays to what Quinn is good at and
removes the situations where it has to guess.

**Rules:**

- Work from a numbered defect list. If the list is ambiguous, ask — do not
  interpret.
- Keep changes small and isolated. A fix list is not a licence to refactor
  around it.
- Commit and push before reporting. See section 8.
- State plainly what you could not run. That is expected, not a failure.

### Shared, regardless of agent

- Branches: `ai/quinn-*`, `ai/gemini-*`, `claude/*`.
- Run `pnpm verify` before every commit.
- Update `docs/PROJECT_STATE.md`, `docs/AI_HANDOFF.md` and `docs/TASKS.md` when
  you finish meaningful work.
- Never claim something works that you did not run.

## 12. Findings, not approvals

**Any agent that cannot run the code it is reviewing reports findings, never
approvals.**

The difference is falsifiability.

"Line 142 compares prices across two currencies" is a finding. Anyone can open
line 142 and check it in thirty seconds. It is either true or it is false, and
finding out costs nothing.

"This looks good to merge" is an approval. It cannot be checked. It can only be
trusted or distrusted, and by the time anyone discovers which was right, the
code is on `main`.

So:

- **Report findings.** Point at a file and a line. Say what is wrong and what
  you expect instead.
- **Every finding is verified by an agent that can run the code** before anyone
  acts on it or dismisses it. A finding is a claim to check, not an instruction
  to follow.
- **A wrong finding costs thirty seconds.** A false approval gets broken code
  merged. The asymmetry is the whole argument.

This applies to Claude Code too. A Claude Code session reviewing a branch it
cannot run — no database, no checkout — reports findings, not an approval.

## 13. The merge gate

> **Superseded on 2026-12-15 by `docs/DECISIONS.md` D-0082.** Steps 2 to 4 below are no longer required to merge: the lead
> merges when the work is finished, CI is green on the exact head and the base is current. The text is kept as the
> record of what the gate was.

Nothing reaches `main` until all four of these have happened, in order.

1. **A Claude Code session builds the change**, runs the full gate against a
   real database, and pushes the branch.

2. **A separate, fresh Claude Code session reviews the pushed branch.** It must
   not be the session that wrote the code. A builder cannot approve its own
   work — it reviews what it meant to write, not what it wrote. The reviewer
   reads **the actual remote diff**, never a summary. A summary is the author's
   account of the code, and this project has already seen an account diverge
   from the code behind it.

3. **Quinn reviews the same diff and reports findings** (section 12). Every
   finding is verified before it is acted on or dismissed.

4. **The human developer decides.**

No step is skippable because a change looks small. Step 2 exists precisely for
the changes that look small enough to skip it for.

Which model plans, which works and which reviews, and the Monitor agent, are in
`docs/DECISIONS.md` D-0081. Whether a review is needed before a merge is D-0082
(it is not; a review is advisory).
