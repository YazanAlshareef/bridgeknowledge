---
name: lead-orchestrator
description: How the lead session decides how many agents a job needs, checks the ground before launching them, keeps agents out of loops, writes one clear synthesis for the owner, and keeps the owner-decision queue. Use at the start of a daily run, before spawning any sub-agent, when two or more agents will report on one question, and whenever a question needs the owner. It adds care and cost control; it never relaxes a project rule.
---

# Lead orchestrator

For the lead session only. Sub-agents do not use this skill and do not spawn
agents. Source: the lead-skill proposal in `docs/design/AGENT_WORKFLOW_AUDIT.md`
(on branch `origin/daily/workflow-audit`). Prompts come from
`docs/agents/PROMPT_TEMPLATES.md`; roles and models from
`docs/agents/ROLE_MAP.md`; short role cards from `docs/agents/BRIEFING_CARDS.md`.

An outside "chief-of-staff" skill inspired four ideas here (the lead read its
LICENSE file: MIT, Copyright 2025 Alireza Rezvani). It is not installed, not
copied and not needed. Nothing below depends on it.

## Rules that never bend

This skill adds steps. It removes none. In particular:

- `AGENTS.md` sections 8, 11, 12 and 13, and the `CLAUDE.md` "Git delivery policy".
- Follow the CI minutes rule in force, stated in the lead's daily prompt (until
  1 December 2026: no CI-starting push, and `[skip ci]` on every commit).
  Sub-agents always use `[skip ci]` unless the lead says otherwise; only the
  lead removes it, on a final commit. Never start or re-run CI to "see what
  happens". The monthly allowance is only about 50 full CI runs (about 50 to
  60 runner minutes each), so a cap of 3 a day is too high on average. Never
  above 3 CI-starting pushes a day, and the lead lowers it to fit the month;
  going higher needs the owner's yes.
- No force-push. No secret. Only real, licensed material. Never invent a fact.
- A builder never reviews its own work. Merging follows the merge gate, and the
  owner decides.
- A panel is advice. It does not replace the independent checker or the review.

## 1. Pre-flight (before any agent is launched)

Do these by hand. Run `scripts/agent-preflight.sh` only if it is on `origin/main` and has been reviewed.
A wall found now costs one command. A wall found by an agent costs a whole run.

1. **Access walls.** `curl -sI <url>`: a 302 to a login (a Vercel-protected
   preview) means a crawler cannot work; do not send one. Check robots.txt of a
   host a researcher will read. A host that answers scripts with a browser
   check is skipped, not bypassed.
2. **Paths.** `test -e <path>` or `git ls-files <path>` for every file named in
   a prompt. A file that lives on another branch is read with
   `git show origin/<branch>:<path>`.
3. **CI health.** Last run on the branch: conclusion and duration, with
   `gh api repos/{owner}/{repo}/commits/{sha}/check-runs`. A job that dies in
   about 3 seconds is a runner or budget problem: read its annotations, do not
   re-run. Confirm the CI minutes rule for today's date.
4. **Branch and scratch.** The branch exists; the scratch folder name
   `<role>-<YYYYMMDD>-<task>` (inside the session scratchpad, outside the repository) is unused; two agents never share a folder.
5. **Agent type.** A job that runs commands gets a type with a shell
   (`docs/agents/ROLE_MAP.md`).
6. **Owner queue.** Read `docs/OWNER_DECISIONS.md`; list entries past review date.

If any item fails, fix it or tell the owner. Do not launch around it.

## 2. How many agents: the complexity score

Start at 1. Add 1 for each that is true:

- touches two or more areas (data, interface, security, Arabic, money);
- hard to undo (migration, merge, published text);
- two roles are likely to disagree;
- affects users or a commitment the owner made;
- raises a legal or licence question.

| Score     | Use                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------ |
| 1 to 2    | One agent, plus the normal independent checker.                                                  |
| 3         | Two roles in parallel. The lead synthesises.                                                     |
| 4 or more | A panel of at most 5 roles, one turn each. No role sees another's answer before writing its own. |

Roles to draw from: builder, researcher, independent checker, `authz-reviewer`,
`rtl-a11y-reviewer`, planner, watcher, process auditor. Never more than 5.

Worked cases: the IMP-003 characterization test scores 1 to 2 (one builder, one
checker). The two-links plan (a public and a staff address, plus faster
sign-in) scores 4 or more (security, hard to undo, owner commitment, roles likely
to disagree). The photo licence policy scores 4 or more (legal, hard to undo,
owner commitment, Arabic credits).

## 3. Loop prevention

- An agent never spawns its own role. Depth limit 2: the lead, then one level
  of sub-agents. Sub-agents do not spawn.
- No A asks B asks A. A question from an agent goes back to the lead.
- A panel that cannot agree is **not** re-run. The disagreement goes to the owner.
- A second fix round is the limit. If the fresh checker still finds High or
  Medium, stop and send it to the owner as a decision. A second round also
  means a check that should be a script: note it for the retrospective.
- Every prompt carries a turn limit and a stop condition. One watcher per thing.
- The lead does not answer a duplicate notification with a new turn. Read it
  once, note it, wait.

## 4. Synthesis: the owner's page

Write this every time two or more roles report. Keep it under one screen.

**What we agree on.** Bullets. Each names the file or command that shows it.

**The named disagreement.** Who says what, and why. Or "none".

**Actions.** At most 5. Each has an owner role and a time ("before batch 7",
"1 December").

**ONE decision point for the owner.** A yes or no, or a choice of two, with
the recommended answer. If nothing needs the owner, say "none". If it does, add
it to `docs/OWNER_DECISIONS.md` using the template in
`docs/agents/DAILY_RETROSPECTIVE.md`.

Also say what was **not checked**. A synthesis never hides a gap.

## 5. Owner-decision queue

- File: `docs/OWNER_DECISIONS.md`. In the repository, committed, reviewed.
- Start of every daily run: read it, list entries past their review date.
- Add an entry for any question only the owner can answer: hooks, permissions,
  CI, merge gates, models, money, `AGENTS.md`, `CLAUDE.md`, legal wording,
  licences. One question, plain English, recommended answer, review date.
- Never act on an open entry. Never decide for the owner.
- When the owner answers: status `decided`, and a **new** record in
  `docs/DECISIONS.md`. Old records are not edited.
- No secret ever goes in the queue.

## 6. End of the run

Run the 10-line checklist in `docs/agents/DAILY_RETROSPECTIVE.md` and copy it
into the day's entry in `docs/IMPROVEMENT_LOG.md`. Report with separate status
words (`CLAUDE.md` item 9): implemented locally, committed, pushed, pull
request opened, checks passed, merged, deployed. Never one for another.
