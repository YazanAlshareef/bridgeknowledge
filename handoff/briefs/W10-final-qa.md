> **Notes for a session that did not write this brief**
>
> - `scratchpad/` means the scratchpad directory of the session that runs this brief. The earlier wave reports (`w0` to `w9`) and the old-site screenshots lived in the previous session's scratchpad and are **UNVERIFIED as available**. If they are gone, rebuild the "before" screenshots from the last commit before W0 (`git log --first-parent --merges` shows PR #12 as W0), and take the wave history from `docs/AI_HANDOFF.md`, `docs/TASKS.md` and `docs/DECISIONS.md` (D-0030 to D-0035).
> - D-0035 (accessibility) exists on `main` only once PR #23 (W9) is merged. Check before you cite it.
> - Do not edit anything under `handoff/`. The Lead Agent owns it. Report to the Lead Agent instead; W10 updates the existing docs listed below.
> - The owner summary must reach the user. Send it with the file-sending tool, not only as a path.

# W10: Final QA, before/after review, docs

Goal: judge the finished redesign as four people (product designer, UX designer, frontend engineer, first-time student from the Gulf), fix what is cheap and clearly wrong, record what is not, and leave the project documentation true.

Read first: CLAUDE.md, AGENTS.md, docs/DESIGN_SYSTEM.md, docs/DECISIONS.md (D-0030 to D-0034 and any later), docs/TASKS.md, docs/PROJECT_STATE.md, docs/AI_HANDOFF.md, `.claude/skills/bridge-design/SKILL.md`, the plan at `handoff/briefs/redesign-plan.md` (sections 6 to 9 are the design principles, the page jobs and the student journey), and the earlier wave reports in `scratchpad/w0` to `scratchpad/w9`.

## 1. Journey walk (real browser, EN and AR, 390 and 1440, light and dark)

Drive the whole journey on a production build against a seeded database, as each persona, with screenshots and notes:

- First-time student: land on `/`, use the search and the guided finder, filter on `/schools`, open a school, open a course, compare two schools, save, apply (signed out: sign-in return keeps choices; signed in: quote, 409 path, submit), open the application, send a message, withdraw.
- Parent with a linked child, agent, school staff (review queue, message), admin (claims confirm).
- Edge states: empty search, no saved schools, 404s, error page, slow network, JavaScript disabled on `/`, `/schools`, a school and a course page, reduced motion.
- Score each principle in plan section 6 (nine) as met / partly / not met with evidence.

## 2. Before/after against the references and the old site

The original screenshots of the old site are in `scratchpad` (names like `home-en-390.png`, `ar-schools-1440.png`). Produce a short before/after table per page and a short honest comparison with masiratna.com, lsi.edu, edvoy.com (what we adopted, what we do better, what is still weaker: e.g. no real photography, no reviews or start dates because the data does not exist).

## 3. Engineering QA

- Run everything: `pnpm verify:all`, full e2e, the axe spec from W9, a production build size table per route, and a search of `src/` for leftovers: `TODO`, `FIXME`, `console.log`, hard-coded colours, physical left/right utilities, `rounded-[--`, unused components (components with no importers), unused CSS tokens, dead e2e fixtures, unused dependencies (`pnpm dlx depcheck` or equivalent if allowed).
- Docs truth check: every statement in `docs/PROJECT_STATE.md`, `docs/DESIGN_SYSTEM.md`, `docs/ARCHITECTURE.md`, `docs/AI_HANDOFF.md`, `README.md` and the bridge-design skill that is now false gets corrected (routes list, component inventory, commands, decisions index, known limits). Add the new routes, the motion rules (D-0034), the apply contract (409 quote_changed), the token rules and the test commands.
- Security spot check on the redesign surface: no secret in client code or `NEXT_PUBLIC_` variables, cookies and CSRF unchanged, no new route without an actor check, no user-supplied HTML rendered raw, safe-URL checks on every external href and image URL.

## 4. Fix pass (small, clearly correct only)

Fix what is cheap and unambiguous with TDD and a note in the report. Everything else goes to `docs/TASKS.md` under a "W10" heading with severity and the page, so the owner can prioritise. Do not start new features.

## 5. Final report

Write `scratchpad/w10/task-1-report.md` with: what shipped (wave by wave), principle scorecard, before/after table, remaining weak spots, deferred items with owners, technical debt, next steps, and the list of every Arabic string awaiting the native read (collected from the TASKS headings). Also write a one-page owner summary (plain language, no jargon) at `scratchpad/w10/owner-summary.md`.

## Rules

Work in a git worktree on branch `claude/w10-qa-docs` cut from latest origin/main; own database (`bk_w10`), port 3491 (`PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium`; kill by port; never pkill; never next dev; never read .env*; secret-file guard blocks it; export DATABASE_URL for your shell only). Commit with clear messages ending exactly with:
the two attribution lines your session's system reminder gives (`Co-Authored-By` and `Claude-Session`).
Run `pnpm format`, `pnpm verify:all`, full e2e. Push the branch (no PR). Return only: status, head SHA, test counts, concerns.
