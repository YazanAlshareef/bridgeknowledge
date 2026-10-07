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

**In progress.** Nothing in engineering. W10 (PR #25) merged as `d2a9ae1` at 09:26 ACDT
after a fresh review, a fix pass and a scoped re-review of the address helper. A
docs-only sync PR (handoff files plus four Low rows in `docs/TASKS.md`) is the last
open item.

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

**Uncommitted.** None after the sync commit. All worker worktrees are removed.

**Branch and worktrees.**

| Branch                         | Where                        | Role                                      |
| ------------------------------ | ---------------------------- | ----------------------------------------- |
| `main`                         | remote only                  | Protected. Merge by PR only.              |
| `claude/quirky-wozniak-9a5b76` | `/home/user/bridgeknowledge` | Lead Agent's working branch, at `6df05e9` |

Older local branches (`claude/w8-motion`, `w7a`, `w7b`, `w7c`) are merged; delete
them when convenient.

**Agents.** No second persistent session exists. See `AGENT_COMMS.md`.

## 6. NEXT ACTIONS

1. **Land the handoff sync PR.** Open a docs-only PR from
   `claude/quirky-wozniak-9a5b76` to `main`. Wait for green CI on the current head
   (End-to-end takes 13 to 16 minutes), merge with `mcp__github__merge_pull_request`
   (method `merge`, `expectedHeadSha` = the full SHA read just now), unsubscribe, then
   `git fetch origin && git merge origin/main` on the working branch.
2. **Tell the user the redesign W0 to W10 is complete** and list what only they can do
   (item 4). The owner summary was already sent.
3. **Verify, do not assume.** `main` should be at or after `d2a9ae1`; run
   `pnpm verify:all` and the e2e from a clean checkout if anything looks off. Deployment
   state is UNKNOWN (see section 5).
4. **Only the user can:** a native Arabic read of every string from W0 to W9 (the
   consolidated list is in `docs/TASKS.md` under "W10: final QA"); scope the Neon
   connector to one project; install `notebooklm-py[browser]` and sign in to Google (for
   the optional NotebookLM mirror); attach a database to the Vercel project; decide two
   product rules: lock withdrawn or rejected applications, and anonymous compare; decide
   whether `http:` photo addresses stay allowed and whether the home "why" section
   stays (it conflicts with the `bridge-design` skill's rule).
5. **Next engineering work, by severity** (all in `docs/TASKS.md` W10 table): the
   withdrawn application drawing a live journey (Medium, needs the rule), blank 404 body
   without JavaScript (Medium, Next 16.3.6 shell), the slow axe test (watch for a CI
   timeout), email notifications (largest experience gap), then the Low rows.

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

Superseded by `CHECKPOINT.md`. At the last refresh:

- **What was happening.** The redesign W0 to W10 is merged; closing out with a docs-only
  sync PR.
- **Last completed.** PR #25 merged as `d2a9ae1`; working branch merged with `main`.
- **Last command and result.** `mcp__github__merge_pull_request` for #25 returned
  `merged: true`, sha `d2a9ae1e9f02e732534fd2149a90ffd2abae6be8`.
- **Next.** NEXT ACTIONS item 1.
- **Files being changed.** `handoff/**` and four rows in `docs/TASKS.md`.
- **Risks.** CI e2e time; a usage limit mid-close-out (`CHECKPOINT.md` is current).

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
