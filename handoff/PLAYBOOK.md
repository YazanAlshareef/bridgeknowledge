# Playbook: how to act on this project

Read this after `HANDOFF.md` and before you change anything. It is what the Lead Agent
learned building the redesign (W0 to W10), written so you do not repeat the mistakes.
Each item says where it comes from: **repo** (you can check it in the code or docs),
**CI** (observed in a GitHub run), or **session** (observed by the Lead Agent in the
session that built this; treat as strong advice, re-check if it matters).

Rules of thumb that sit above everything below:

1. **The repository beats this file.** Verify before you rely on anything here.
2. **Say when a premise is false.** The user once referred to a specification that did
   not exist. Saying so (and not inventing one) was right. (`CLAUDE.md`, session)
3. **A worker's report is a claim, not evidence.** A worker wrote docs saying
   `//host` addresses were never loaded; a fresh reviewer showed Chromium loaded
   `evil.test`. Read the diff, run the thing. (session)
4. **Tests first, and watch them fail.** A test you never saw fail proves nothing.

---

## 1. Skills, plugins and how to get them

**You do not install skills by hand in a cloud session.** The repo's SessionStart hook
(`.claude/hooks/session-start.sh`, section 6) does it, and it is idempotent. Outside a
cloud session, run `bash .claude/hooks/session-start.sh` once (it also starts Postgres
and runs `pnpm install` and `pnpm db:migrate`; read it first).

What it installs (repo; lists copied from the script, 2026-10-07):

- Plugins: `superpowers`, `ui-ux-pro-max`, `headroom`, `claude-guard`,
  `claude-taskmaster`, `claude-release`, `task-observer`, `gsd-core`, `taste-skill`,
  `impeccable`, `ponytail`, `agent-skills` (plus `caveman` and `claude-code-setup` from
  `.claude/settings.json`). What was added later and what was refused or held back:
  `TOOLING.md`, "Added 2026-10-09".
- Plain skills: `unlazy`, `find-skills`, `database-sentinel`, `bullet-proof-business-plan`,
  `tutor-setup`, `tutor`, the three Vercel React skills, and the `emilkowalski/skills` collection.
- **Plugins take effect in the NEXT session; skills are available immediately.** If a
  plugin you expect is missing, a fresh session after the hook ran will have it.
- Failures only warn. Check the hook output, not your memory. If a name is missing from
  your skill list, it is not there: do not call it. (`docs/AI_HANDOFF.md` 2026-09-24)

**Repo skills (always present, in `.claude/skills/`):**

| Skill           | Use it when                                                                  |
| --------------- | ---------------------------------------------------------------------------- |
| `bridge-design` | You touch anything a visitor sees: UI, a class, a colour, a price, a string. |
| `new-migration` | Any schema change (manual invoke).                                           |
| `pr-gate`       | Before opening or merging a PR (manual invoke).                              |

**Which skill, for which task (pick the smallest set and say which; the Lead loaded `superpowers:subagent-driven-development`, `superpowers:executing-plans` and `bridge-design`, and named `animate` and `emil-design-eng` in the W8 brief):**

| Task                                         | Skills that fit (not every one was run by the Lead; check your list)          |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| Any new behaviour or fix                     | `superpowers:test-driven-development`                                         |
| A failure you do not understand              | `superpowers:systematic-debugging`                                            |
| Parallel or multi-step wave                  | `superpowers:subagent-driven-development`, `superpowers:using-git-worktrees`  |
| Before you say "done"                        | `superpowers:verification-before-completion`                                  |
| Reviewing a diff                             | `superpowers:requesting-code-review` and the repo reviewer agents (section 4) |
| Motion or transitions                        | `animate`, `emil-design-eng`                                                  |
| Worst-case data on a component               | `break-ui`                                                                    |
| Arabic wording                               | `saudi-arabic-writing` if present (UNVERIFIED in a new session)               |
| Long autonomous run that must not stop early | `unlazy` (gates and verification)                                             |

Do not load a skill "just in case". It adds tokens to every turn.

**Hooks that will interrupt you (session):**

- `claude-guard` blocks reading `.env*`, `DROP DATABASE`, and piping downloads into an
  interpreter. Do not work around it. Name the need and find another way.
- `claude-taskmaster` has a Stop hook that wants a completion banner. Emit it only when
  every item is verified done; if you are waiting on CI or on the user, say what you
  wait for and end with its blocked marker (the marker text is in the hook feedback
  you receive).
- `.claude/hooks/protect-migrations.sh` refuses hand edits to committed migrations.
- `.claude/hooks/format-edited-file.sh` runs Prettier after edits.

## 2. The loop that worked (a "wave")

Source: `handoff/DECISIONS.md` P-002, P-003; session.

1. **Brief.** Write a work order file: goal, files to read first, scope as a numbered
   list, rules, "done when" (commands that must be green), the report path. The W10
   brief in `handoff/briefs/W10-final-qa.md` is a good model.
2. **Worktree.** `git worktree add -b claude/<topic> /home/user/bk-<topic> origin/main`.
   One worktree, one branch, one database name (`bk_<topic>`), one port per worker.
3. **Implement** with a worker (mid-tier model is enough from a good brief) or yourself.
   Test first. Push the branch. No PR from the worker.
4. **You open the PR** (body: summary, test plan with unchecked CI box, known open items,
   the attribution lines). Subscribe to it.
5. **Fresh review of the real diff.** UI: `rtl-a11y-reviewer` in a real browser at 390
   and 1440 px, EN and AR. Services, API, auth, sessions: `authz-reviewer`. Findings only,
   not approvals (`AGENTS.md` section 12).
6. **Fix pass** by the same worker (resume it, see section 3), each fix test first.
7. **Scoped re-review** when the fix touches something security-relevant.
8. **CI green on the current head** (four required jobs), mergeable `clean`.
9. **Merge** with `expectedHeadSha` = the full 40 characters, method `merge`.
10. **Sync** your working branch, remove worktrees, update the handoff.

Skipping step 5 or 7 cost real bugs every time they were skipped in earlier waves:
sticky card clipping, Arabic grammar after a preposition, an unguarded image address.

## 3. Working with subagents

Session observations unless noted.

- **Subagents inherit plan mode** and then refuse to write. Lift plan mode first and say
  so in the brief.
- **A usage or spend limit can kill a worker mid-task** (HTTP 429). Check its worktree
  (`git status`, `git log origin/main..HEAD`), then resume the same agent with
  `SendMessage` once the limit resets. It continues from its working tree. Ask it to
  commit and push work in progress first.
- **Agent ids are session-local.** Do not put one in a file as if it will work later. A
  new session reads the branch and the brief instead.
- **Give files, not pastes.** Tell the worker where its brief is and where to write its
  report; ask it to return only status, head SHA, test counts and concerns.
- **Name the model for each worker** (omitted means it inherits yours). Mid-tier for
  implementers with a clear brief, the strongest available for planning and for final
  security-relevant review.
- **Workers must not edit `handoff/`** and must not touch other worktrees.
- **A worker may delete things it thinks are dead.** One deleted four seed SVGs that two
  tests quote as data strings. Ask it to grep for a path before keeping a deletion.
- **Do not let a worker review its own branch.** (`CLAUDE.md`)
- A worker has no file-sending tool. You send deliverables to the user.

## 4. Git, GitHub and CI mechanics

- `main` is protected: PR only, merge commits (not squash). (`AGENTS.md` section 7, `git log`)
- Branch names are `claude/<topic>`. `AGENTS.md` says `ai/claude-<feature>`; see
  `handoff/DECISIONS.md` P-006.
- Read CI for a **specific SHA**, never "the PR":
  `gh api repos/YazanAlshareef/bridgeknowledge/commits/<sha>/check-runs --jq '.check_runs[] | "\(.name) \(.status) \(.conclusion)"'`
  The e2e check can appear twice for one SHA (two runs).
- The built-in `gh` only talks to `api.github.com`. `gh api .../actions/jobs/<id>/logs`
  is refused (it redirects to another host). Use `mcp__github__get_job_logs` with
  `return_content: true` and `tail_lines`, or
  `gh api repos/.../check-runs/<id>/annotations`. (CI, session)
- A failing e2e's visible error may be a **cleanup error that hides a timeout**. Read
  upward for "Test timeout of 120000ms exceeded". (CI, W9)
- CI End-to-end takes 13 to 16 minutes. Do not add to it. One slow axe test hung once
  locally and once on CI. (CI, W9, W10)
- Never skip, disable or delete a test to get green. Never push an empty commit to
  kick CI. Re-run a job at most once, and only if it died before any test ran.
- After merging, sync your working branch **without force**:
  `git fetch origin && git merge --ff-only origin/main` (else `git merge origin/main`).
  Force-push only a disposable session branch whose commits are all in `main`
  (`handoff/DECISIONS.md` P-004).
- Commits end with the two attribution lines your session's system reminder gives. No
  model names anywhere else in repo text. (P-007)
- Secrets: never print, store or commit values. Name variables only. (`TOOLING.md`)

## 5. Testing and verifying

Commands (repo): `pnpm format`, `pnpm verify:all` (format check, lint, typecheck, unit,
build, integration), and for anything under `src/app/` the e2e:
`E2E_PORT=<port> PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium pnpm test:e2e`.
Details: `docs/TESTING.md`.

Hard-won specifics (session unless noted):

- **A new database must be migrated before the integration suite**:
  `pnpm db:migrate` (and `pnpm db:seed` for e2e). The first `verify:all` on a fresh
  database fails otherwise.
- **Build before e2e and rebuild after switching worktrees.** A stale `.next` gave false
  failures.
- **Use the repo's own Playwright**, not the Playwright MCP (it often fails to connect).
  The live Vercel URL is not reachable from the sandbox Chromium (proxy certificate).
- Kill servers by port: `fuser -k <port>/tcp`. Never `pkill`. Never `next dev`.
- `page.request` did not send the Secure session cookie to an http production build.
  Make session-bound calls with `fetch` inside the page. (`docs/AI_HANDOFF.md` W6)
- `pnpm e2e:school-page add` creates the shared fixture for the school-page spec; that
  file stays one serial block. (`docs/AI_HANDOFF.md` W6)
- Axe is a test (`tests/e2e/a11y.spec.ts`, D-0035). Fix the cause; never disable a rule.
- Layout shift is a test (`tests/e2e/layout-shift.spec.ts`): a throttled sweep from 320 to
  440 px.
- A security-relevant helper needs a **hostile corpus**, not three happy cases: leading
  `//`, `/\`, tab/newline/CR/NUL anywhere, credentials in the URL, `javascript:`, `data:`,
  percent-encoded slashes, non-strings. Then resolve accepted cases in a real browser.
- Count what you claim. Test totals in docs went stale repeatedly (a guide said 39 unit,
  8 integration, 3 e2e when there were over 1300, 370 and 400+).

## 6. Code and design knowledge

Architecture, in order of how often it bites. Sources: `AGENTS.md`, `CLAUDE.md`, `docs/`.

- Logic only in `src/server/` (no `next`, no `react`). Services take an `Actor` first and
  throw `AppError`. HTTP mapping is one file (`src/server/http/responses.ts`).
- If a capability is only reachable by rendering a page, it is unfinished: native apps
  must be able to call it (`/api/v1`).
- `canAccessApplication` is the single access rule; its SQL twin `visibleApplicationsScope`
  is pinned by a differential integration test. Change both or neither.
- Money is integer minor units + ISO code. Never compare or sum across currencies. Show a
  unit on every price. The quote is `computeQuote` (`src/server/domain/quote.ts`);
  `POST /api/v1/applications` takes `expectedTotalMinor` and `expectedCurrency` and
  returns 409 `quote_changed` with the fresh quote on mismatch.
- A schema change needs a migration (`new-migration` skill) and a DB-level constraint,
  not only TypeScript.
- Every page is `force-dynamic`. Do not wire `loading.tsx`: Suspense streaming breaks the
  no-JS path and turns a 404 into a 200. Skeletons exist unwired with a guard test.
- Content must render **without JavaScript**. Motion and reveals are applied by script,
  never hidden by CSS alone. `prefers-reduced-motion` removes motion.

Design (`docs/DESIGN_SYSTEM.md`, `bridge-design` skill, D-0030 to D-0035):

- Tokens only. No hex values, no arbitrary colour. Tokens are in `src/design/tokens.ts`,
  mirrored in `src/app/globals.css`; a test keeps them equal. Spacing has 7 steps
  (1, 2, 3, 4, 6, 8, 12). The legacy aliases are gone (D-0032); a test fails if one
  returns.
- Tailwind v4 `rounded-[--x]` compiles silently to invalid CSS. Use theme-namespace
  utilities, then grep the compiled CSS.
- Logical properties only (`ms-`, `pe-`, `text-start`). Mirror directional icons with
  `bk-mirror`; the `:dir()` custom variant does not work here, use the `--bk-flip`
  pattern. Never give a card a fixed height. Test with a 51-letter unbroken name at 390
  and 1440 in EN and AR; user-supplied text needs `min-w-0` and `break-words`.
- Arabic is first-class, in one Gulf register ("هذي", "عشان"). Number words need the
  oblique dual after prepositions ("لمدة أسبوعين"). **Every new Arabic string goes on the
  native-read list in `docs/TASKS.md`**; a native speaker has read none of W0 to W9.
- Motion (D-0034): only `transform` and `opacity`; durations 120/200/320 ms, easings
  `standard` and `emphasised`, all from tokens; no animation library; View Transitions
  are an enhancement that never blocks navigation.
- Fonts (D-0035 item 6): Plex Sans and Plex Sans Arabic, declared in `globals.css` with
  `font-display: optional`, preloaded per language, Arabic `unicode-range` set. This was
  measured, not assumed; do not "fix" it with `swap` without re-running the layout-shift
  sweep.
- Targets (D-0035): dense controls 36 px with a mouse (44 px on touch); primary actions
  44 px at every pointer.
- Dark mode: measure surface-to-page contrast, not only text contrast. A dark band 1.04:1
  from the page makes shapes vanish while text still passes.
- Hover-only information is forbidden; touch gets no hover-only content.

Copy and compliance (`docs/SECURITY.md`, `bridge-design`):

- Accreditations are "reported by the school". No visa, approval or verification claims.
  No invented ratings, reviews, testimonials or counts. An honest empty state beats
  filler. The data has no photos, start dates, reviews or SAR prices: do not imply any.
- Every database-provided image or link goes through `safeAssetUrl` / `safeWebsiteUrl`
  (`src/components/discovery/school-sections.ts`). Known gaps are in `docs/TASKS.md`.

## 7. Bug classes reviewers found (check for them before you ask for review)

1. Long unbroken names overflowing (`/school`, application page, parent dashboard).
2. Arabic grammar after a preposition; one register only.
3. Sticky cards clipped.
4. Two "In progress" steps in the journey; a terminal status still drawn as live.
5. Identical accessible names on repeated buttons.
6. Dark-mode bands and borders that disappear.
7. Irreversible admin action with no confirm, no announcement, lost focus.
8. Compare with one saved item stretching to full width.
9. Tab strip left scrolled sideways after scrolling up; the RTL branch untested.
10. Unsafe image or link address reaching the DOM.
11. Docs that state numbers, routes or capabilities the code does not have.
12. Heavy single e2e tests that time out on a slow runner.

## 8. Mistakes the Lead Agent made (so you do not)

- Accepted a worker's "safe address" fix on its own evidence; the reviewer broke it with a
  tab character and a credentialed URL.
- Let docs claim things nobody checked (agents "cannot apply", spacing "1 to 12").
- Wrote estimated timestamps into a log before checking the clock; fixed before commit.
  Check `TZ=Australia/Adelaide date '+%F %H:%M'` and write the real date and time
  together (dates after midnight Adelaide were first written one day early).
- Said "W10 is running" when only its brief existed. Verify state before reporting it.
- Workers push while you wait, so a green check can belong to an old head. Read the
  **current** head SHA and its checks right before every merge.

## 9. How to talk to the user (project-relevant only)

- Terse. No filler. Plain words. Normal prose in commits, PRs and docs.
- The user gave standing authority to commit, push and merge the redesign waves without
  asking (exact words in `HANDOFF.md` section 4). That covers this project's waves; it
  does not cover force-pushing `main`, deleting data, spending money or touching secrets.
- Ask only what the repo cannot answer and only the user can decide: Arabic review,
  product rules, tool installs and sign-ins. Name a missing tool exactly and ask them to
  install it.
- Give a recommendation, not a menu. Send finished deliverables to them as files when
  they are made, not at the end.
- Never store or repeat ID, passport, tax-file or bank numbers.

## 10. Checklists

**Before you change code:** read `CHECKPOINT.md`, `HANDOFF.md`, `AGENT_COMMS.md`; run
`git status`, `git worktree list`, `git fetch`; claim your files; worktree + database +
port; read the files you will touch; write the failing test.

**Before you open a PR:** `pnpm format`; `pnpm verify:all`; e2e if `src/app/` changed; scan
your diff for secrets and personal data; docs updated (`PROJECT_STATE`, `AI_HANDOFF`,
`TASKS`, a new `D-00xx` if you decided something); new Arabic strings listed.

**Before you merge:** current head SHA read just now; four required jobs green on it;
`mergeable` clean; a fresh reviewer's findings handled; unsubscribe after.

**Before you stop:** `CHECKPOINT.md` rewritten (under 30 lines), `LOG.md` appended with
real times, a RELEASE for anything you claimed, everything pushed and verified on the
remote.
