# Canonical handoff

**Written:** 2026-10-07 22:45 ACDT by the Lead Agent, against `main` at
`6df05e9` and PR #23 at `6aec147`. Anything below marked with a date can go
stale. Verify it with `git` and the GitHub API before you rely on it. If the
repository disagrees with this file, the repository wins: fix this file and log
the correction in `LOG.md`.

Companion files: `README.md` (how the system works), `CHECKPOINT.md`
(emergency snapshot), `TOOLING.md` (exact tools), `DECISIONS.md` (process
decisions), `LOG.md` (journal), `AGENT_COMMS.md` (messages), `briefs/` (the
next work order and the approved plan). Long narrative history stays in
`docs/AI_HANDOFF.md`.

---

## 1. START HERE

Do these in order, before you edit anything.

1. Read `handoff/CHECKPOINT.md`, then this file, then `handoff/TOOLING.md`.
2. Read `AGENTS.md` and `CLAUDE.md`. They bind you. Skim `docs/PROJECT_STATE.md`
   for what the code does (it is stale in places, see section 5).
3. Check the repository, not this file:
   ```bash
   git status -sb && git fetch origin && git branch -a --sort=-committerdate | head
   git worktree list
   git log --oneline -5 origin/main
   gh api repos/YazanAlshareef/bridgeknowledge/pulls --jq '.[] | "#\(.number) \(.head.ref) \(.head.sha)"'
   ```
4. Read the last entries of `handoff/LOG.md` and all of `handoff/AGENT_COMMS.md`.
   An unreleased CLAIM means someone else owns those files.
5. Post an ACK in `AGENT_COMMS.md` if you are a persistent session. Claim your
   files before editing.
6. Do NEXT ACTIONS item 1.

## 2. PROJECT BRIEF

**Project.** Bridge Knowledge: an independent, bilingual (English and Arabic,
with RTL) platform where Gulf students and their parents find English-language
schools abroad, compare them, apply, and follow the journey. It also serves
agents, school staff and administrators. Owner and human developer: Yazan
(GitHub `YazanAlshareef`). Product principles: `docs/PROJECT.md`.

**Stack** (from `package.json`, verified 2026-10-07): Next.js 16.3.6 App Router,
React 19.2.8, Tailwind v4 (`@theme inline`), Drizzle ORM + PostgreSQL 15+, Zod 4,
Vitest (unit and integration), Playwright (end to end), pnpm 10.33.0, Node 22+.
Deployed on Vercel (state: see section 5).

**Architecture** (D-0010, do not re-litigate): business logic only in
`src/server/` (no `next` or `react` imports); REST at `/api/v1/`; services take
an `Actor` first and throw `AppError`; `process.env` is read only in
`src/lib/env.ts`; money is integer minor units plus an ISO currency and is never
compared across currencies; one access rule, `canAccessApplication`, with a SQL
twin `visibleApplicationsScope`.

**Important directories.**

| Path                               | What                                                   |
| ---------------------------------- | ------------------------------------------------------ |
| `src/server/`                      | Domain, auth, services, DB schema, HTTP mapping        |
| `src/app/`                         | Pages and `api/v1` routes                              |
| `src/components/`                  | `ui/` primitives, plus home, schools, course and so on |
| `src/design/tokens.ts`             | Design tokens, mirrored in `src/app/globals.css`       |
| `tests/unit`, `integration`, `e2e` | The three suites                                       |
| `docs/`                            | Project documents (see README table)                   |
| `.claude/`                         | Hooks, repo skills, reviewer agents                    |

**Compliance rules for copy** (`docs/SECURITY.md`, `bridge-design` skill):
accreditations are "reported by the school"; no visa, approval or verification
claims; no invented ratings, reviews, testimonials or counts. Every string has EN
and AR; new Arabic goes to the native-read list in `docs/TASKS.md`.

**The redesign.** A complete redesign ("Ink & Paper", IBM Plex Sans and Plex Sans
Arabic, one cobalt accent), recorded as D-0030. Plan copy:
`briefs/redesign-plan.md`. Wave status is in section 5.

**Definition of done** for any change: `pnpm format`, `pnpm verify:all`, and
`pnpm test:e2e` (when `src/app/` changed) pass; a fresh reviewer read the actual
diff; the PR's CI is green on the head commit (unit, integration, end-to-end,
secret hygiene); docs updated (`PROJECT_STATE`, `AI_HANDOFF`, `TASKS`,
`DECISIONS` when relevant). Merge gate: `AGENTS.md` section 13.

## 3. TOOLING (summary)

Full inventory, install and verify steps: `TOOLING.md`. Required to work:

- Node 22+, pnpm 10.33.0, PostgreSQL 15+ (16 in the cloud container), Chromium at
  `/opt/pw-browsers/chromium` for Playwright.
- GitHub access: the `mcp__github__*` tools for PRs, merges and CI logs; `gh api`
  works for reads.
- Repo-provided: three hooks, three skills (`bridge-design`, `new-migration`,
  `pr-gate`), two reviewer agents (`authz-reviewer`, `rtl-a11y-reviewer`).
- Not repo-provided and **UNVERIFIED in a new session**: the `superpowers`,
  `gsd-core` and `impeccable` plugins, and the MCP servers other than GitHub.

## 4. USER AND PROJECT WORKING STYLE

Project-relevant only.

- Replies terse, no filler. Commits, docs and PR text in normal prose.
- Never store or repeat ID, passport, tax file or bank numbers.
- Never print secrets from settings or environment. Never read `.env*`.
- If a tool is missing, name it exactly and ask the user to install it.
- Website work order: design tokens, components, motion, responsive,
  accessibility, then verify in a real browser.
- Use the strongest available model for planning and a mid-tier model for
  execution. Reviewers are fresh sessions and never review their own work.
- **Standing authorisation (2026-10-06 and after), user's words:** "I am giving
  you full approval to commit and pull and push whatever you do... you don't have
  to ask me before merging or doing anything... finish W5, W6, W7, W8, everything
  until the end." and "Don't ask me questions or wait for approvals, please do
  everything push pull and merge and start the next faze without me okay?" and
  "Okay continue working and don't stop". This covers this project's waves. It
  does not cover force-pushing `main`, deleting data, or anything touching
  secrets.

## 5. CURRENT STATE

State as of 2026-10-07 22:45 ACDT. Re-verify before acting.

**Completed and merged to `main`** (merge commits from `git log --first-parent`):

| Wave | PR  | Merge     | What                                               |
| ---- | --- | --------- | -------------------------------------------------- |
| W0   | #12 | `391f88a` | Design system: tokens, fonts, icons, primitives    |
| W1   | #13 | `c15397a` | Shell, header, footer, not-found, error            |
| W2   | #14 | `aeec3b3` | Search backend additions, course endpoint          |
| W3   | #15 | `053c743` | Homepage                                           |
| W4   | #16 | `d80abd7` | `/schools` discovery                               |
| W5   | #17 | `2cc3826` | School page                                        |
| W6   | #18 | `b614644` | Course page, quote, apply sheet                    |
| W7b  | #19 | `1439bf5` | Dashboard, journey rail, messages, school queue    |
| W7a  | #20 | `74f1a5f` | Compare, how-it-works, auth, consent, admin claims |
| W7c  | #21 | `4773c15` | Legacy token aliases removed (D-0032)              |
| W8   | #22 | `6df05e9` | Motion pass, View Transitions (D-0033, D-0034)     |

**In progress.** W9 accessibility and performance, PR #23, branch
`claude/w9-a11y-perf`, head `6aec1470688d6ee9bacc7459a76314cb93ffeaf9`, worktrees
`/home/user/bk-w9` and `/home/user/bk-w9-run`. CI at 22:40 ACDT: "Format, lint,
types, unit tests" success; "Migrations and integration tests" success; "Secret
hygiene" success; "Vercel Preview Comments" success; **"End-to-end" in progress**.
PR was `mergeable=true`, state `unstable` (a check still pending). A subagent was
running a full local e2e (agent id is session-local; do not depend on it). It
adds `@axe-core/playwright`, `tests/e2e/a11y.spec.ts`,
`tests/e2e/a11y-behaviour.spec.ts`, D-0035, and fixes from two reviews.

**Not started.** W10 final QA and docs. Order is ready at `briefs/W10-final-qa.md`.
Note: the W10 brief does not exist as running work; it has not been dispatched.

**Broken or stale (verified from the repo).**

- `docs/AI_HANDOFF.md` newest entry is W6 (2026-10-06). W7a to W9 have no entry.
- `docs/PROJECT_STATE.md` is dated 2026-09-28; `docs/TASKS.md` header says the
  same. Both lag the redesign. W10 corrects them.
- No known failing test on `main`. Not re-run for this checkpoint: UNVERIFIED.

**Untested.** Production behaviour of W5 to W9 on the live site: UNVERIFIED. Real
Arabic wording: needs a native read (see section 7).

**Blocked on the user.**

- NotebookLM mirror: needs `notebooklm-py[browser]` installed and a Google sign-in.
  A dump folder was prepared in the previous session's scratchpad (UNVERIFIED
  available now). Not authoritative either way.
- The user ran `/compact` on 2026-10-07, so the "free context" request is done.

**Deployed.** UNKNOWN. The GitHub deployments API returned 403 for this session.
`docs/TASKS.md` lists "Give Vercel a database" as a human task whose completion
is not recorded. Check the Vercel project before claiming anything is live.

**Uncommitted.** None in `/home/user/bridgeknowledge` or `/home/user/bk-w9` at
22:40 ACDT. This handoff branch is `claude/handoff-system` in
`/home/user/bk-handoff`.

**Branch and worktrees.**

| Branch                         | Where                        | Role                                        |
| ------------------------------ | ---------------------------- | ------------------------------------------- |
| `main`                         | remote only                  | Protected. Merge by PR only.                |
| `claude/quirky-wozniak-9a5b76` | `/home/user/bridgeknowledge` | Lead Agent's working branch, at `6df05e9`   |
| `claude/w9-a11y-perf`          | `/home/user/bk-w9`           | W9 worker branch, PR #23                    |
| (detached)                     | `/home/user/bk-w9-run`       | W9 run worktree, safe to remove after merge |
| `claude/handoff-system`        | `/home/user/bk-handoff`      | This handoff PR                             |

Older local branches (`claude/w8-motion`, `w7a`, `w7b`, `w7c`) are merged; delete
them when convenient.

**Agents.** No second persistent session exists. See `AGENT_COMMS.md`.

## 6. NEXT ACTIONS

1. **Check PR #23.** Read the check runs for the _current_ head SHA:
   `gh api repos/YazanAlshareef/bridgeknowledge/commits/<full-sha>/check-runs --jq '.check_runs[] | "\(.name) \(.status) \(.conclusion)"'`
   and `gh api repos/YazanAlshareef/bridgeknowledge/pulls/23 --jq '"\(.state) \(.mergeable) \(.mergeable_state) \(.head.sha)"'`.
   - All four required jobs green and mergeable: merge it (action 2).
   - End-to-end red: read the job log (`mcp__github__get_job_logs`), reproduce
     locally in `/home/user/bk-w9`, fix test-first, push to `claude/w9-a11y-perf`.
     Never skip or disable a test. Never merge red.
2. **Merge PR #23** with `mcp__github__merge_pull_request` (method `merge`,
   `expectedHeadSha` = the full 40-character SHA you just read). Then:
   unsubscribe from the PR; in `/home/user/bridgeknowledge`
   `git fetch origin && git merge --ff-only origin/main` (if it refuses because the
   branch has its own commits, use `git merge origin/main`; see `DECISIONS.md` P-004);
   `git worktree remove /home/user/bk-w9-run` and `/home/user/bk-w9`; update
   `CHECKPOINT.md` and append `LOG.md`.
3. **Land this handoff PR** (docs only) if it is still open. Same green-CI rule.
4. **Dispatch W10.** `git worktree add -b claude/w10-qa-docs /home/user/bk-w10 origin/main`,
   own database `bk_w10`, port 3491, brief `briefs/W10-final-qa.md`, mid-tier
   execution model, no plan mode. Tell the worker not to edit `handoff/`.
5. **Review W10** with a fresh browser reviewer (`rtl-a11y-reviewer`) and, if any
   service code changed, `authz-reviewer`. Fix pass through the same worker. Open
   the PR, wait for green CI, merge with the full head SHA, sync the working branch.
6. **Close out.** Send the user the W10 owner summary (file-sending tool). Make
   sure `docs/AI_HANDOFF.md`, `PROJECT_STATE.md`, `TASKS.md` carry W7a to W10.
   Refresh this file's section 5 and `CHECKPOINT.md`.
7. **Ask the user** (only these): native Arabic read, Neon connector scope,
   NotebookLM install and sign-in.

## 7. DECISIONS AND DEAD ENDS

Architecture decisions: `docs/DECISIONS.md` (D-0030 to D-0034 on `main`; D-0035,
accessibility, arrives with PR #23). Process decisions: `DECISIONS.md` here.

**Dead ends and traps** (sources: repo docs and the previous session's reports;
a few are session-only and marked):

- `loading.tsx` is not wired. Suspense streaming breaks no-JS and turns a 404
  into a 200. Skeletons exist unwired, with a guard test.
- Tailwind v4 `rounded-[--x]` compiles to invalid CSS silently (see `CLAUDE.md`).
- The `:dir()` custom variant does not work here. Use the `--bk-flip` pattern.
- Playwright's `page.request` did not send the Secure session cookie to an http
  production build. Make session-bound calls with `fetch` inside the page.
- Stale worktree builds cause false e2e failures. Rebuild before you trust a run.
- The Playwright MCP server often fails to connect. Use the repo's Playwright:
  `E2E_PORT=<port> PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium pnpm test:e2e`.
- The live Vercel URL is not reachable from the sandbox Chromium (proxy CA).
- Usage or spend limits can kill a subagent mid-task (session-only observation).
  Resume the same agent with `SendMessage`; it continues from its working tree.
- Subagents inherit plan mode and then refuse to write. Lift plan mode first and
  say so in the brief (session-only observation).
- Never run `next dev`. Never `pkill`: kill by port with `fuser -k PORT/tcp`.

**Open for the user (not resolvable from the repo).**

- A native Arabic read of every new string from W0 to W9. The lists are under each
  wave heading in `docs/TASKS.md`. Examples from W5: "اختر دورة", "سجّل دخولك".
- Scope the Neon connector to one project (session-environment setting).
- Optional logins for firecrawl, 21st and myclaude (session-environment, optional).

## 8. RESEARCH

From the redesign plan, gathered 2026-09-30. Not re-checked in this session, so
each is **UNVERIFIED** as current:

- masiratna.com: Arabic-first Saudi consultancy site, WordPress, no search or
  compare, a five-step journey. UNVERIFIED (current).
- lsi.edu: fact-first centre pages, a five-step quote flow, prices hidden until
  the quote. UNVERIFIED (current).
- edvoy.com: search-first aggregator, guided matcher, unsourced "Rated 4.7"
  claims. UNVERIFIED (current).
- godly.website redirects to recent.design. The gallery was not viewed; the
  design-genre notes in the plan are from genre knowledge, not observation.
  UNVERIFIED.
- replex.app: Arabic-first product, Cairo font, indigo on navy, fade-up motion.
  UNVERIFIED (current).
- VERIFIED in this session: stack versions (read from `package.json`), CI job
  names (read from `.github/workflows/ci.yml`), merge SHAs (read from `git log`).

## 9. EXACT CONTINUATION POINT

- **What was happening.** Waiting for the End-to-end job on PR #23 head
  `6aec147`, while building this handoff system in a separate worktree so it does
  not disturb W9.
- **Last completed.** Inspected the repository, `docs/AI_HANDOFF.md`, AGENTS.md,
  CLAUDE.md, `.claude/`, CI workflow, branches and worktrees; created
  `/home/user/bk-handoff` from `origin/main` and wrote the `handoff/` files.
- **Last command and result.** At 22:40 ACDT the check-runs query for `6aec147`
  showed three jobs green and End-to-end `in_progress`. The PR query showed
  `mergeable=true`, `unstable`.
- **Next.** Commit and push `claude/handoff-system`, open a docs-only PR, then
  NEXT ACTIONS 1 and 2.
- **Files being changed.** Only `handoff/**`, plus one-line pointers in
  `AGENTS.md`, `README.md` and the header of `docs/AI_HANDOFF.md`.
- **Risks.** (a) PR #23 e2e may fail again; it already failed earlier in this
  wave (an a11y spec race, a slow job, compare-page locators). (b) Two PRs (#23 and the handoff one) touch docs; resolve
  conflicts by merging `origin/main`, never by discarding either side. (c) A
  usage limit can end the session before action 2; `CHECKPOINT.md` is current.

## 10. STARTER PROMPT FOR A NEW PERSISTENT SESSION (Agent B)

Copy everything in the block.

```text
You are Agent B joining an existing project.

Clone/open the repository YazanAlshareef/bridgeknowledge. Before modifying anything:

1. Read handoff/CHECKPOINT.md if it exists.
2. Read handoff/README.md.
3. Read the canonical handoff file it names (handoff/HANDOFF.md).
4. Read handoff/TOOLING.md if it exists.
5. Read the relevant entries in docs/DECISIONS.md and handoff/DECISIONS.md.
6. Read the latest entries of handoff/LOG.md.
7. Read handoff/AGENT_COMMS.md.
8. Check git status.
9. Check the current branch.
10. Check current worktrees (git worktree list).
11. Post an ACK in handoff/AGENT_COMMS.md.
12. Claim your intended work (CLAIM entry) before editing.

Do not ask me to explain the project if the information already exists in the
repository. Continue from the first actionable item in HANDOFF.md section
"NEXT ACTIONS", unless AGENT_COMMS.md shows another agent has claimed it.

Do not overwrite another agent's work. Coordinate through AGENT_COMMS.md.
Update the handoff after meaningful work. Before pushing, fetch and reconcile
with remote changes and preserve other agents' work. Never force-push main or a
branch another agent uses. If you find conflicting information, verify it
against the actual repository state and fix the stale file.

Never commit secrets or personal identifiers. Name environment variables only.
```
