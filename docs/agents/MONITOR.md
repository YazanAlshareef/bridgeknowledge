# Monitor agent

One Monitor per large task. A large task is anything that opens more than one PR, touches more than one area of
`src/`, or runs longer than one session. Decided in D-0081.

## Who and how

- Definition: `.claude/agents/monitor.md` (Sonnet, high effort, tools: Read, Grep, Glob, Bash). It is read-only: it
  never edits tracked files, commits, pushes or merges.
- The lead starts it with the Agent tool (`subagent_type: monitor`) at the start of the task, gives it the written
  plan, and asks for a report at each milestone and at the end.

## What it checks

1. Drift from the plan (goal, files, steps, "done" definition).
2. Skipped checks: `pnpm verify:all` always; `pnpm test:e2e` when `src/app/` changed; `pnpm db:generate` shows no
   drift. "Not run" is a finding.
3. Repeated failure: a step that failed twice moves from Haiku to Sonnet.
4. Missing tests: every behaviour change has a test, written first where the plan said so.
5. Model rules: no Haiku on security, authorisation, migrations, money, data loads or review; no worker reviewing its
   own work.
6. Wasted effort: reruns with no code change, duplicate work, two workers on the same files.
7. Merge gate (`AGENTS.md` section 13): review recorded in `docs/reviews/`, CI green on the exact head, base current.

## Report format

```
Monitor report - <task> - <date>
On track: ...
Findings: 1. <what> - <evidence: file:line / command / commit> - <High|Medium|Low>
Not verified: ...
Workflow improvement: <one>
```

## After each cycle

The lead copies the lesson and the one improvement into `docs/IMPROVEMENT_LOG.md` (section "Cycle history") and
applies the improvement from the next cycle on.
