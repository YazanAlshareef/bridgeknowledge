# Handoff system

Start here if you are an AI agent with no memory of this project.

## What this is

A small set of files that lets a new coding agent continue the work after a
usage limit, crash or disconnect. It sits **around** the existing docs. It does
not replace them.

## Which file is canonical

**`handoff/HANDOFF.md` is the one entry point.** It owns _current state and next
actions_. Everything else has one job, and none of them repeat each other:

| File                     | Owns                                                                        |
| ------------------------ | --------------------------------------------------------------------------- |
| `handoff/CHECKPOINT.md`  | Emergency snapshot, under 30 lines. First file in a takeover.               |
| `handoff/HANDOFF.md`     | Brief, tooling summary, current state, next actions, continuation point.    |
| `handoff/PLAYBOOK.md`    | How to act: lessons, traps, the wave loop, checklists. Read before coding.  |
| `handoff/TOOLING.md`     | Exact tool inventory and how to install or verify each one.                 |
| `handoff/DECISIONS.md`   | Working-process decisions (git, merge, review). Index to architecture ones. |
| `handoff/LOG.md`         | Append-only operational journal (merges, resets, incidents, corrections).   |
| `handoff/AGENT_COMMS.md` | Messages between persistent sessions. Append-only.                          |
| `docs/AI_HANDOFF.md`     | **Existing.** Per-session narrative history, newest first (AGENTS.md §6).   |
| `docs/PROJECT_STATE.md`  | **Existing.** What the code does today: pages, API, roles.                  |
| `docs/DECISIONS.md`      | **Existing.** Architecture decision records `D-00xx`. Never edit old ones.  |
| `docs/TASKS.md`          | **Existing.** The backlog.                                                  |

`docs/AI_HANDOFF.md` stays as the history log that `AGENTS.md` requires after
every piece of work. `handoff/HANDOFF.md` links to it and never copies it.

## Source of truth when files disagree

1. The latest explicit instruction from the user
2. The actual code and repository state
3. Git history
4. Verified external documentation
5. Existing project docs (`AGENTS.md` order applies among them, section 1)
6. `handoff/HANDOFF.md`
7. `handoff/DECISIONS.md`
8. `handoff/LOG.md`
9. `handoff/CHECKPOINT.md`
10. Your own assumptions

A stale handoff is a bug. Fix it and record the correction in `LOG.md`.

## Reading order

1. `handoff/CHECKPOINT.md`
2. This file
3. `handoff/HANDOFF.md`
4. `handoff/PLAYBOOK.md` (how to act; the lessons learned)
5. `handoff/TOOLING.md`
6. The entries in `docs/DECISIONS.md` and `handoff/DECISIONS.md` that touch your area
7. The latest entries in `handoff/LOG.md`
8. `handoff/AGENT_COMMS.md`
9. Then the repository: `git status`, `git branch`, `git worktree list`, open PRs

## Two agents

Only a second **persistent** coding session counts as "Agent B". Subagents that
the Lead Agent spawns into worktrees are workers, not Agent B. Today no Agent B
exists. `AGENT_COMMS.md` says so and lists the active claims. When Agent B joins
it posts an ACK and a CLAIM there before editing anything.

## Checkpoints

`CHECKPOINT.md` is rewritten (not appended) after each major step and before
and after any risky operation (merge, branch reset, migration, force push).
The freshest copy is on the working branch `claude/quirky-wozniak-9a5b76`.
`main` gets it when a docs PR merges, so it can lag. If the two differ, take the
one with the later commit date and verify it against `git`.

## Resuming

Follow `HANDOFF.md` section "Start here". Run the verification commands it lists
before touching code. Then do NEXT ACTIONS item 1.

## Starter prompt for a new persistent session

See the last section of `HANDOFF.md`.

## Never commit

Secrets, tokens, passwords, cookies, private keys, connection strings with
credentials, student IDs, addresses, phone numbers. Name environment variables
only. Write `[REDACTED]` for values.
