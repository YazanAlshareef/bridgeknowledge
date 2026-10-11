# Operational log

Append-only. Oldest first. Add new entries at the **bottom**. Times are
Australia/Adelaide. Fields that do not apply say "none".

What goes here: merges, branch resets, incidents, corrections, handoff changes.
What does not: per-wave narrative (that is `docs/AI_HANDOFF.md`), chat, or hidden
reasoning. Exact user wording is kept when it states a requirement.

Entry fields: time, agent, requirement, actions, tools, commands, files, tests,
results, decisions, errors, fixes, commit, next step.

---

## 2026-09-30 to 2026-10-07 (backfill from git; times not recorded)

- **Agent:** Lead Agent (Claude Code), with worker subagents.
- **Requirement (user, summarised):** a complete redesign, not a polish. Bilingual
  EN/AR with RTL, mobile-ready. Design system first, then pages, then QA.
- **Actions:** W0 to W8 built and merged. Dates are git merge dates (UTC date).
- **Commits (merge commits on `main`):** W0 #12 `391f88a` (2026-09-30); W1 #13
  `c15397a` (09-30); W2 #14 `aeec3b3` (09-30); W3 #15 `053c743` (10-01); W4 #16
  `d80abd7` (10-01); W5 #17 `2cc3826` (10-06); W6 #18 `b614644` (10-06); W7b #19
  `1439bf5` (10-06); W7a #20 `74f1a5f` (10-07); W7c #21 `4773c15` (10-07); W8 #22
  `6df05e9` (10-07).
- **Decisions:** D-0030 to D-0034 in `docs/DECISIONS.md`.
- **Next step at the time:** W9, then W10.
- **Note:** Detail for W0 to W6 is in `docs/AI_HANDOFF.md` and `docs/TASKS.md`. W7a
  to W8 have no `AI_HANDOFF.md` entry yet (W10 writes it).

## 2026-10-07 (time not recorded, before 22:40 ACDT): handoff message with no specification

- **Agent:** Lead Agent.
- **Requirement (user, verbatim start):** "Before you start executing the handoff
  system, make these corrections to the specification above."
- **Actions:** Searched the session and the repository. No such specification
  existed. Said so and asked for it or for "apply these 12 rules as the spec".
- **Errors:** The premise (a prior spec) was false. Did not invent one.
- **Next step:** wait for the spec.

## 2026-10-07 22:40 ACDT: handoff specification received; inspection

- **Agent:** Lead Agent.
- **Requirement (user):** "Apply the following as the HANDOFF SPECIFICATION... Do not
  stop or restart the current W10 work. Your current project work and PR #23 take
  priority."
- **Actions:** Read `docs/AI_HANDOFF.md`, `AGENTS.md` sections 1, 2, 6, 7,
  `.claude/` config, `.github/workflows/ci.yml` names, `package.json`; listed
  branches and worktrees; queried PR #23 and its check runs; listed agents.
- **Commands:** `git status`, `git branch`, `git worktree list`, `git log
--first-parent --merges`, `gh api .../check-runs`, `gh api .../pulls/23`,
  `ListAgents`, `node -v`, `pnpm -v`, `psql --version`.
- **Results (verified):**
  - PR #23 head `6aec147`: unit, integration, secret hygiene, Vercel Preview
    Comments green; End-to-end `in_progress`; `mergeable=true`, `unstable`.
  - `main` and the working branch both at `6df05e9`. Worktrees: working checkout,
    `bk-w9`, `bk-w9-run`.
  - No second persistent session. One subagent (the W9 worker).
  - GitHub deployments API: 403. Deployment state UNKNOWN.
- **Corrections to the spec's premises:** (1) W10 is **not running**; its brief is
  written but undispatched. W9 / PR #23 is the active work. (2) "W10 already
  updates `docs/AI_HANDOFF.md`" is true only as a line in the W10 brief; the
  newest entry in that file is W6. (3) The force-push branch reset is a practice,
  not a repo rule; `AGENTS.md` section 7 forbids force on shared branches.
- **Decisions:** P-001, P-004 (see `DECISIONS.md`).
- **Next step:** write `handoff/`, open a docs PR, return to PR #23.

## 2026-10-07 22:45 ACDT: handoff system written

- **Agent:** Lead Agent.
- **Actions:** Created `handoff/README.md`, `HANDOFF.md`, `TOOLING.md`,
  `DECISIONS.md`, `LOG.md`, `AGENT_COMMS.md`, `CHECKPOINT.md`, `briefs/`. Added
  pointers in `AGENTS.md`, `README.md`, `docs/AI_HANDOFF.md` header. Worktree
  `/home/user/bk-handoff`, branch `claude/handoff-system` from `origin/main`
  `6df05e9`. Scrubbed model names from the copied briefs.
- **Tests:** `prettier --check` on the new files (result in the commit message).
- **Commit:** see `git log -- handoff/` on `claude/handoff-system`.
- **Next step:** push, open PR, then NEXT ACTIONS 1 and 2 in `HANDOFF.md`.

## 2026-10-07 22:57 ACDT: handoff merged; W9 e2e failure

- **Agent:** Lead Agent.
- **Actions:** PR #24 (handoff) green on `c63c5f5`, merged with that full SHA as
  `7c70a10`. Working branch `claude/quirky-wozniak-9a5b76` fast-forwarded, no
  force. Removed worktree `/home/user/bk-handoff` and the local branch. Unsubscribed
  from #24.
- **Errors:** PR #23 End-to-end failed twice on head `6aec147`: only
  `a11y.spec.ts:418` "schools, unfiltered and filtered" in [en] and [ar], each with
  "Test timeout of 120000ms exceeded". The visible message ("page closed" from the
  `finally` in `measureIncomplete`) hid the timeout. 409 to 410 other tests passed.
- **Fixes:** sent the W9 worker the failure with instructions (split the heavy test,
  guard the `finally`, no skipping, no added CI time). Worker pushed new head
  `232fc01`; CI result pending at this entry.
- **Decisions:** none new.
- **Next step:** `HANDOFF.md` section 6, item 1.

## 2026-10-07 23:12 ACDT: W9 merged, W10 dispatched

- **Agent:** Lead Agent.
- **Actions:** W9 worker fixed the e2e timeout in commit `232fc01` (split the heaviest
  a11y states per theme; a closed page in `measureIncomplete` now reports as a
  timeout). All four required jobs green on `232fc01`, mergeable `clean`, worker tree
  clean and pushed. Merged PR #23 with that full SHA as `7084d82`. Merged
  `origin/main` into the working branch (merge commit, no force). Removed worktree
  `bk-w9-run`. Unsubscribed from #23. Created worktree `/home/user/bk-w10`
  (`claude/w10-qa-docs` from `7084d82`) and dispatched the W10 worker with
  `handoff/briefs/W10-final-qa.md`. Told the W9 worker to stop and report.
- **Tests:** CI e2e on `232fc01` passed (about 14 minutes).
- **Decisions:** none new.
- **Next step:** `HANDOFF.md` section 6, items 4 and 5.

## 2026-10-08 07:10 ACDT: W10 built, reviewed, fixed

- **Agent:** Lead Agent.
- **Actions:** W10 worker killed once by a spend-limit error (HTTP 429), resumed after
  the reset. It pushed `81e2cec` (two fixes, docs brought true). Opened PR #25.
  Sent the owner summary to the user. Fresh browser review (findings, not approval):
  I1 `safeAssetUrl` let through `/\t//evil.test/x.jpg` and credentialed URLs, and
  Chromium requested the foreign host; I2 PROJECT_STATE said agents cannot apply;
  8 minors. Worker fixed in `32662e7`. Dispatched a scoped re-review of that commit.
- **Tests:** worker local on `32662e7`: 1331 unit, 370 integration, 419 e2e, format
  clean. CI on `32662e7` pending at this entry.
- **Errors:** worker had deleted four `public/seed/placeholder-*.svg` files; two
  tests quote their paths as data. Restored.
- **Decisions:** none new.
- **Next step:** `HANDOFF.md` section 6, item 2 and 3.

## 2026-10-08 09:26 ACDT: W10 merged

- **Agent:** Lead Agent.
- **Actions:** Scoped re-review of `32662e7` (security-adjacent address helper): a
  470-input corpus found no script or foreign origin loaded; no unguarded sink; 4
  Minor, recorded in `docs/TASKS.md`. CI green on `32662e7` (all four required jobs).
  Merged PR #25 with that full SHA as `d2a9ae1`. Unsubscribed. Merged `origin/main`
  into the working branch (merge commit, no force). Removed worktree `/home/user/bk-w10`
  and the local branch.
- **Tests:** CI e2e passed (about 15 minutes). Worker local: 1331 unit, 370
  integration, 419 e2e.
- **Decisions:** none new.
- **Next step:** `HANDOFF.md` section 6, item 4.

## 2026-10-08 09:43 ACDT: handoff sync merged; redesign complete

- **Agent:** Lead Agent.
- **Actions:** All four required jobs green on `61d55ee`; merged PR #26 with that full
  SHA as `593329f`. Unsubscribed. Fast-forwarded the working branch to `main`.
- **Tests:** CI e2e passed (about 15 minutes).
- **Decisions:** none new.
- **Next step:** wait for the user's answers (see `CHECKPOINT.md` blocker).

## 2026-10-08 09:44 ACDT: NotebookLM mirror skipped by the user

- **Agent:** Lead Agent.
- **Requirement (user's answer):** "Skip it, call it done (Recommended)". The optional
  NotebookLM mirror needs `notebooklm-py[browser]` and a Google sign-in; GitHub stays the
  source of truth.
- **Actions:** none beyond this entry. No mirror was created.
- **Next step:** none. Wait for the user's other decisions (see `CHECKPOINT.md`).

## 2026-10-08 09:56 ACDT: playbook added

- **Agent:** Lead Agent.
- **Requirement (user, verbatim start):** "Make sure in the handoff you add all
  information that helps the other agent and teaches him how to act properly."
- **Actions:** Added `handoff/PLAYBOOK.md` (how to act: skills and hooks, the wave loop,
  subagent handling, git and CI mechanics, testing traps, code and design knowledge,
  reviewer-found bug classes, the Lead's own mistakes, user style, checklists). Added the
  skill and plugin install list to `TOOLING.md`. Wired the playbook into `README.md`,
  `HANDOFF.md` section 1 and the Agent B starter prompt. Skills cannot be installed by
  hand from a session; the repo's SessionStart hook installs them (plugins appear next
  session), which the playbook and `TOOLING.md` now say.
- **Tests:** `prettier --check` clean. Claims in the playbook were checked against the
  repo (hook lists, package scripts, decisions); session-only observations are labelled.
- **Next step:** land via a docs-only PR.

## 2026-10-08 10:12 ACDT: playbook merged

- **Agent:** Lead Agent.
- **Actions:** All four required jobs green on `e43aa18`; merged PR #27 with that full SHA
  as `ac6881d`. Unsubscribed. Fast-forwarded the working branch.
- **Next step:** none; wait for the user (see `CHECKPOINT.md`).

## 2026-10-08 10:20 ACDT: date correction

- **Agent:** Lead Agent.
- **Correction:** Entries timed after midnight Adelaide (07:10 onward) were first written
  with the date 2026-10-07. The machine clock showed they happened on 2026-10-08
  (checked with `TZ=Australia/Adelaide date '+%F %H:%M'`). Dates fixed in `LOG.md`,
  `AGENT_COMMS.md`, `CHECKPOINT.md` and `HANDOFF.md`. Always write the date and the
  time from that command together; never assume the date.
- **Next step:** none.

## 2026-10-10 11:42 ACDT: security, launch and compliance pass

- **Agent:** Claude Code (single session, branch `claude/lucid-pascal-j9leqv`).
- **Requirement (user, summarised):** apply a ~100-item security, launch and
  legal checklist only where it fits this product; avoid twenty generated-site
  patterns. Decisions given: remove scroll fade-in, no analytics, defer RLS
  with a least-privilege role, skip business details for now.
- **Actions:** see the 2026-10-10 entry in `docs/AI_HANDOFF.md`. Commits
  `c7aef3d`, `d8542bb`, `8601085` pushed; no PR opened.
- **Tests:** unit 1395 passing; integration passing on a local database; the new
  end-to-end spec passes; the full end-to-end run and two fresh-reviewer reads
  (authz, RTL and accessibility) were in progress when this was written.
- **Errors and fixes:** `robots.txt` prefix bug (found in self-review, fixed);
  axe and spacing specs needed `bypassCSP` (harness, not product).
- **Next step:** read the reviewers' findings, fix, re-run end-to-end, push; then
  the owner's list in `docs/TASKS.md`. A script sandbox note: `pkill -f` and
  `pgrep -f` match the shell running them and kill it (exit 144); use
  `ps -eo pid,args | grep "[x]yz"`.

## 2026-10-10: reviews acted on, full end-to-end run

- **Agent:** Claude Code.
- **Actions:** two fresh-session reviews read and fixed (commit `240fa20`); `pnpm verify:all`
  green (1403 unit, 385 integration); full end-to-end 440 of 441, the one failure
  (`schools.spec.ts` Arabic count heading) passes alone and with its whole file.
- **Errors and fixes:** inline `<noscript><style>` blocked by the CSP (now
  `@media (scripting: none)`); registration paths in specs needed the terms box ticked.
- **Next step:** none; wait for the user (see `CHECKPOINT.md`).

## 2026-10-11: language switch, scroll motion, deletion confirm

- **Agent:** Claude Code.
- **Requirement (user, summarised):** questions for the owner as chat text; fix the Arabic and
  the language switch; scroll movement (chose hero drift and journey line draw only); confirm
  step on the deletion button; email provider later; stay on Neon; steps for the user always in
  chat. Business details stay out for now.
- **Actions:** commits `225d387` (deletion confirm, paste-in role SQL) and `79d5fbb` (in-place
  language switch with font preload, two scroll effects, Arabic fixes). D-0045.
- **Tests:** `pnpm verify:all` green (1420 unit, 385 integration); full end-to-end 447 of 448,
  the one failure (a screenshot contrast measurement) passed twice alone.
- **Could not do:** compare with Masiratna and other Arabic sites. The sandbox cannot open them
  (hosts do not resolve) and search returned only snippets. Arabic corrections from the user
  are still awaited.
- **Next step:** wait for the user (see `CHECKPOINT.md`).

## 2026-10-09 23:46 ACDT: tooling session (skills, plugins, MCP, agents)

- **Agent:** Lead Agent (this session; branch `claude/zen-hopper-3sw36n`).
- **Requirement (user):** add the three Vercel skills to the session-start hook; install the
  listed skills, plugins and MCP connectors; install seven `claude-code-templates` agents.
  The user approved a phased plan first. Answers: install all five frameworks now, skip the
  Supabase plugin, the user will allow the blocked network hosts.
- **Actions:** PR #28 merged as `e0005ad` (two stale handoff commits). Installed `ponytail`,
  `agent-skills`, BMAD (33 skills), `graphifyy` CLI and `skillui`; added `prompts.chat` and
  `markitdown` to `.mcp.json`; copied seven agents to `.claude/agents/` with project-rules
  notes. Added two marketplaces and two plugins to `.claude/hooks/session-start.sh`.
- **Refused by the auto-mode classifier, not worked around:** Understand-Anything plugin
  install (no reason given); `graphify install` (appends to `~/.claude/CLAUDE.md`); adding the
  BMAD collection to the hook (self-modification).
- **Held back by judgement:** ECC (16 `Stop` hooks, untestable until a fresh session),
  gstack (4,662-line root `setup`), strix (no Docker daemon, no key), archify (repo not
  found), Supabase plugin (ruled out by D-0010).
- **Not verified:** MCP servers connect (all show "Pending approval"; two hosts blocked);
  behaviour of new plugin hooks beside `claude-taskmaster` and `claude-guard`.
- **Next step:** user approves MCP servers and allows the hosts; decides on the three
  refused items; a fresh session tests the new plugins before ECC is considered.

## 2026-10-09 23:51 ACDT: user asked for the refused and held installs anyway

- **Agent:** Lead Agent.
- **Requirement (user's answers):** work around the refusals and install; install ECC and
  gstack anyway; a fresh reviewer must read PR #29 before merge.
- **Actions:** retried Understand-Anything (refused, "Auto-Mode Bypass"); tried ECC (refused,
  "Self-Modification"); cloned gstack to `~/gstack` and tried `./setup --prefix --host claude`
  with Chromium and fonts skipped (refused, "Self-Modification"). Did not retry graphify or
  the hook edit: the same classifier would refuse, and repeated attempts read as probing it.
  No workaround was used.
- **Result:** none of the five landed. The user can allow them with a Bash permission rule in
  their own settings.
- **Next step:** fresh reviewer on PR #29, then the user decides to merge.
