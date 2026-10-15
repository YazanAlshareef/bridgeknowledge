# Agent organisation control plane: design

Branch `claude/agent-org-control-plane`. Decision record: D-0051. Status: design, written before the code.

## 0. What was checked first, and where the brief was out of date

- The brief says PR #30 carries the Control Room and is unmerged. True: #30 is open and not
  merged into `main`. But it is no longer the tip. The durable job queue, worker tick, model
  gateway, blocker register, scheduled checks and all eight task agents are in #31 to #37
  (stacked, all open, none merged). Branching from #30's head would rebuild them.
- So this branch is cut from the tip of the stack, `claude/hardening-links` (`3260b8a`), and its
  PR targets that branch. **It is a ninth stacked PR. It cannot merge before #30 to #37.**
- Next free decision number: **D-0051** (highest is D-0050). Next free migration: **0022**
  (highest is 0021). Neither was assumed from the brief.
- Nothing about departments, a task tree, a contact log or a decision log exists in the code today.
- Not merged, not deployed, no production data touched.

## 1. What already exists and is reused (no second registry, no second event system)

| Need                                     | Existing piece reused                                                 |
| ---------------------------------------- | --------------------------------------------------------------------- |
| Agents, status, pause, enable/disable    | `ai_agents` (+ `implementationStatus` stored, runtime status derived) |
| What an agent did, one run               | `ai_agent_executions` (retry = new row)                               |
| Activity feed                            | `ai_agent_events` (append-only, `seq`)                                |
| Consequential actions                    | `ai_agent_approvals` (one action, once)                               |
| Background work, retries, timeouts, caps | `ai_agent_jobs`, `ai_agent_schedules`, worker tick (D-0046)           |
| Model calls, budget, usage               | `src/server/ai/gateway.ts`, `ai_model_usage`                          |
| What is missing / who must act           | `project_blockers`                                                    |
| Findings                                 | `ai_agent_findings`                                                   |

## 2. Department layer

CEO -> six departments -> sub-agents -> tasks and subtasks.

New columns on `ai_agents`: `tier` (`executive` | `lead` | `task`), `department` (`ceo`, `marketing`,
`sales`, `rnd`, `finance`, `operations`, `engineering`), `parent_agent_id` (self reference),
`prohibited_actions` (text[]). The seven department agents are new **lead** rows (the CEO is the
executive). The eight existing task agents are NOT duplicated: they become sub-agents of a lead.

Proposed mapping (a question for the owner where marked):

| Department lead | Existing task agents under it                                                         |
| --------------- | ------------------------------------------------------------------------------------- |
| CEO             | coordinates the six leads; plans, assigns, summarises. Cannot approve anything        |
| Marketing       | `marketing`                                                                           |
| Sales           | `sales-advisor`, `admissions` (**owner: is Admissions Sales or Operations?**)         |
| Operations      | `omnichannel-support`, `complaints`, `student-care`, `visa`                           |
| Finance         | `pricing-data` (**owner: Pricing and Database could sit under Sales or R&D instead**) |
| R&D             | none yet (**owner: what should R&D own first, e.g. catalogue quality?**)              |
| Engineering     | none yet; reads git and GitHub (see 6)                                                |

Database rules: executive has no parent and department `ceo`; a lead's parent is the executive;
a task agent's parent is a lead (or another task agent) in the same department; no cycles;
depth bounded.

## 3. Tasks and subtasks

New table `ai_agent_tasks`: `parent_task_id` (self reference), `depth` (0 to 3, set and checked
by a trigger), `reference`, `title`, `goal`, `plan` (structured steps, a bounded JSON array),
`assignee_agent_id`, a creator that is exactly one of an agent or a person, `status`
(`queued`, `running`, `waiting_approval`, `done`, `failed`, `cancelled`), `priority`, `due_at`,
`execution_id` (the latest run), result or failure text, timestamps.

Database invariants: finished iff terminal; started when running; failed has a reason; a parent
cannot be `done` while any child is not finished; a task and its children belong to the same
tree. Domain: a pure state machine, like `canTransitionExecution`.

## 4. What "thoughts" means

Not raw chain-of-thought. It is never stored or shown. What is stored is structured and bounded:

- `plan` on the task (steps);
- `ai_agent_decisions` (append-only): a kind (`plan`, `decision`, `escalation`, `handoff`), a
  short summary, the options considered (label and why not), the choice, and a bounded
  rationale;
- tool calls: the existing `tool.requested` / `tool.executed` events, inputs and outputs
  redacted;
- outcomes: the execution and the task result.

Text is redacted before it is written and capped in length by CHECK constraints.

## 5. What "who they contacted" means

`ai_agent_contacts`: only REAL sends through approved channels count as sent. Email is not
configured (BLK-008), so today every contact shows as **drafted, not sent**.

- statuses: `drafted`, `awaiting_approval`, `approved`, `sent`, `failed`, `cancelled`;
- the recipient is an opaque reference (`user:<uuid>`, `school:<uuid>`), never a raw address or
  number (a CHECK refuses an `@` or a bare phone number);
- `sent` requires, in the database, a consumed approval, a provider, a provider message id and
  a time. Without all four the row cannot be `sent`;
- the service refuses to record a send while the `email` integration has no successful check.

## 6. What "committing" means

`ai_agent_code_changes`: a commit or a pull request reported by an Engineering agent. Each row
says whether it was only **reported** or **verified against GitHub** (a verified row has a read
time). With no GitHub token (new blocker) nothing can be verified, and the screen says so.

Engineering agents work on isolated branches and worktrees, run tests, and never merge or
deploy: `git.merge` and `deploy` are in their `prohibited_actions`, and the database refuses an
agent-recorded commit whose branch is `main` or `master`.

## 7. Authority

Any consequential action (external message, publish, spend, price change, merge, deploy) creates
an approval and waits (existing rule, unchanged). New in this layer:

- an approval can only be decided by a signed-in administrator; an agent, the runtime and the
  CEO agent are refused (tested);
- the CEO may create and assign tasks and read everything; it has no `approve` path.

## 8. Runtime

Reuse D-0046 (Postgres queue, advisory-lock claim, retries, timeouts, caps, tick route). A task
becomes a job handled by `org.run-task`. Hosting is Vercel (serverless, daily cron fallback plus
a GitHub Actions tick). **24/7 operation is not claimed**: the worker has never run in
production (BLK-004). The limit is recorded, not hidden.

## 9. AI provider

One shared server-side service already exists (`src/server/ai/gateway.ts`). The key is
`GEMINI_API_KEY`, read only in `src/lib/env.ts`. Department agents use the model only for
wording and planning; rules and arithmetic stay in deterministic code. Missing key: mocks, and
the existing blockers stay open.

## 10. Waves

- **A** backend: migration, domain rules, services, REST routes, authorisation, tests. Refusal
  tests first.
- **B** control room UI (roster, task board, per-agent page, feeds), English and Arabic.
- **C** register the seven department agents with allowed and prohibited actions and tests.
- **D** clearly labelled, removable DEMO rows if real activity is missing.

## 11. Questions for the owner

1. Is Admissions under Sales or Operations?
2. Should Pricing and Database sit under Finance, Sales or R&D?
3. What should R&D own first?
4. A GitHub token with read-only access to pull requests and checks (a new blocker) so
   Engineering rows can be verified instead of only reported.
5. Who reads Arabic for the new screens (the native-read list in `docs/TASKS.md`)?
