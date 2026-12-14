# Daily run: standing instructions

This file replaces the stored prompt of an old scheduled task that can no longer be read. A fresh
session reads this file, then carries it out. Last reviewed 2026-12-14 (D-0081).

## Start

1. Read `AGENTS.md`, `CLAUDE.md`, `docs/TASKS.md`, `docs/IMPROVEMENT_LOG.md` and `docs/MVP_READINESS.md`.
2. Confirm repo root, run `git status`, `git fetch`, list open PRs and other branches holding related work. Create your
   own branch from the latest `origin/main`. Do not touch branches or PRs you did not create.
3. Check that the daily and the 5-hourly scheduled tasks exist and are enabled; if one is missing or disabled, say so
   in the report.

## Work

- Models and method: D-0081. Sonnet leads; Haiku does hands-on work; Sonnet alone for security, authorisation,
  migrations, money, data loads and review. Plan, do (tests first, small steps), check, backtrace.
- Start a Monitor (`docs/agents/MONITOR.md`) for any large task.
- Pick the highest item in `docs/IMPROVEMENT_LOG.md` and `docs/TASKS.md` that does not wait on the owner. Owner-only:
  money, legal, payments, domain, company, contacting schools or customers, native Arabic review, school photo
  permissions, Vercel owner settings.
- Catalogue facts come only from the school's own page. Money is integer minor units. Services take an `Actor` first.
- Gate before pushing: `pnpm verify:all`; `pnpm test:e2e` if `src/app/` changed; `pnpm db:generate` reports no drift.

## Merge

Only when `AGENTS.md` section 13 is met in full (including Quinn's review; the co-owner's standing approval covers the human decision only): a review by a session that did not write the change is recorded in
`docs/reviews/`, no High or Medium finding is open, CI is green on the exact head commit, and the base is current.
Never skip, weaken or bypass auth, tests, CI or branch protection. No force-push, no `reset --hard`.

## End

1. Update `docs/IMPROVEMENT_LOG.md` (cycle entry, lesson, one improvement) and `docs/TASKS.md`.
2. Report with distinct statuses: implemented locally, committed, pushed, PR opened, checks passed, merged, deployed,
   verified. Include the commands run and their real results. Never say a check passed unless it ran and passed.
3. Owner questions go in a short numbered list.
