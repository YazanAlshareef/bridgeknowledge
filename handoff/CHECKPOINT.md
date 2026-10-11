# Checkpoint

Rewrite this file (do not append). Keep it under 30 lines. First file in a takeover.

- **Agent:** Claude Code (single session).
- **Timestamp:** 2026-10-10 ACDT (see `LOG.md` for the time)
- **Current task:** none in flight. The security, launch and compliance pass is built, reviewed
  by two fresh sessions, fixed, and pushed. No pull request opened.
- **Last completed:** `79d5fbb` on `claude/lucid-pascal-j9leqv` (from `main` at `e0005ad`).
  `pnpm verify:all` green; full end-to-end 447 of 448 (the one failure passed twice alone; see `docs/TESTING.md`).
- **Exact next action:** wait for the user. If they want it merged: open a PR from the branch,
  let CI run, and follow `AGENTS.md` section 13 (the review step is already done once; a
  reviewer who did not write the later fixes should read commit `79d5fbb`).
- **Files being modified:** none.
- **Current branch:** `claude/lucid-pascal-j9leqv`.
- **Uncommitted changes:** none after the commit that adds this file.
- **Blocker (user side only):** business details for the legal pages (skipped on request);
  a legal read of `/privacy` and `/terms`; the user's Arabic corrections and Masiratna's address; applying `scripts/sql/app-role.sql` in production;
  a native Arabic read of the new strings (`docs/TASKS.md`); an email provider (reset,
  verification); two small calls: keep the homepage headline word-rise (`MaskedHeading`)? add
  a confirm step to the privacy deletion button?
- **Risk:** a throwaway local database `bkwork` and role `bkwork` exist in this container only.
  Deployment state is still unknown. The privacy requests are answered by hand.
