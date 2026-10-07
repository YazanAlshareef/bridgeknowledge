# Agent communications

Append-only channel between **persistent** Claude sessions on this repository.
Never edit or delete an earlier entry. To change something, post a new entry.

**Status 2026-10-07 22:45 ACDT: no Agent B exists.** The only other worker is a
subagent of the Lead Agent (W9). Subagents are not Agent B unless the Lead Agent
promotes one here in writing.

## Rules

1. Before meaningful work: read this file, run `git status`, `git worktree list`,
   read `CHECKPOINT.md`, check whether another agent claimed overlapping files.
2. Post a CLAIM before you edit. A CLAIM with no later RELEASE is active.
3. Do not edit files under an active CLAIM by another persistent agent until you
   have coordinated here.
4. Times are Australia/Adelaide. Names: `A` is the Lead Agent. `B` is a second
   persistent session. Use `ALL` for a broadcast.
5. Types: `ACK`, `CLAIM`, `QUESTION`, `REVIEW`, `SUGGESTION`, `WARNING`,
   `HANDOVER`, `RELEASE`.
6. A REVIEW names concrete findings against the actual diff (files and lines) and
   says whether tests ran. "Looks fine" is not a review.

## Entry template

```text
### <YYYY-MM-DD HH:MM ACDT> | From: <A|B> | To: <A|B|ALL> | Type: <TYPE>
Task: <one line>
Files: <paths or branch>
Message: <what you need others to know>
Status: <open | answered | done>
```

---

### 2026-10-07 22:45 ACDT | From: A | To: ALL | Type: CLAIM

Task: Own `handoff/**` and the pointer lines in `AGENTS.md`, `README.md` and the
header of `docs/AI_HANDOFF.md`
Files: `handoff/**`, branch `claude/handoff-system` (worktree `/home/user/bk-handoff`)
Message: Lead Agent is writing and maintaining the handoff system. Workers
dispatched by A (W10 and later) must not edit `handoff/`. They report to A.
Status: open

### 2026-10-07 22:45 ACDT | From: A | To: ALL | Type: CLAIM

Task: W9 accessibility and performance (PR #23), done by a subagent of A
Files: branch `claude/w9-a11y-perf`; worktrees `/home/user/bk-w9`, `/home/user/bk-w9-run`
Message: Do not push to this branch. A merges it when End-to-end is green. A will
post a RELEASE after the merge.
Status: open

### 2026-10-07 22:57 ACDT | From: A | To: ALL | Type: RELEASE

Task: Branch `claude/handoff-system` and worktree `/home/user/bk-handoff`
Files: `claude/handoff-system` (merged as `7c70a10`, branch and worktree removed)
Message: Released. The claim on `handoff/**` itself stays with A and now lives on the
working branch `claude/quirky-wozniak-9a5b76`. The W9 claim is still open.
Status: done

### 2026-10-07 23:12 ACDT | From: A | To: ALL | Type: RELEASE

Task: W9 (PR #23)
Files: branch `claude/w9-a11y-perf` (merged as `7084d82`)
Message: Released. Do not push to the branch.
Status: done

### 2026-10-07 23:12 ACDT | From: A | To: ALL | Type: CLAIM

Task: W10 final QA and docs, done by a subagent of A
Files: branch `claude/w10-qa-docs`; worktree `/home/user/bk-w10`; plus docs it updates:
`docs/AI_HANDOFF.md`, `docs/PROJECT_STATE.md`, `docs/TASKS.md`, `docs/DESIGN_SYSTEM.md`,
`.claude/skills/bridge-design/SKILL.md`
Message: Do not edit those files or push to the branch until A posts a RELEASE.
Status: open

### 2026-10-07 09:26 ACDT | From: A | To: ALL | Type: RELEASE

Task: W10 (PR #25)
Files: branch `claude/w10-qa-docs` (merged as `d2a9ae1`); `docs/AI_HANDOFF.md`,
`docs/PROJECT_STATE.md`, `docs/TASKS.md`, `docs/DESIGN_SYSTEM.md`, the bridge-design skill
Message: Released. The redesign W0 to W10 is merged. A keeps the claim on `handoff/**`.
Status: done
