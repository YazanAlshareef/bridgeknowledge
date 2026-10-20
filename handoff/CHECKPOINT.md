# Checkpoint

Rewrite this file (do not append). Keep it under 30 lines. First file in a takeover.

- **Agent:** Claude Code (single session).
- **Timestamp:** 2026-10-11 ACDT (see `LOG.md`)
- **Current task:** branch reconciliation. `claude/zen-hopper-3sw36n` (Control Room, shared agent
  infrastructure, Sales Advisor, Customer Support, Complaints, Admissions) is merged into
  `claude/lucid-pascal-j9leqv` (security, privacy, language switch, scroll motion) so one pull request
  carries everything. Nothing is merged into `main`.
- **How conflicts were settled:** zen-hopper migrations 0009 to 0015 keep their numbers; this branch's
  terms/data-request migration is now `0016`. This branch's decisions D-0036..D-0040 are now
  D-0041..D-0045 (zen-hopper's D-0036..D-0040 are written into its migrations and code).
- **Exact next action:** a fresh Claude Code session reviews the PR diff (`AGENTS.md` section 13,
  step 2: the author may not), including `authz-reviewer` and `rtl-a11y-reviewer`; then the owner merges.
- **Current branch:** `claude/lucid-pascal-j9leqv`. `zen-hopper` stays as it is; do not delete either branch.
- **Verified (2026-10-11):** merge checked on a fresh database (17 migrations, `db:generate` reports no
  drift). The old language-switch e2e tests clicked the toggle and moved on before the switch had saved;
  they now wait for `lang="ar"`.
- **Uncommitted changes:** none after the commit that adds this file.
- **Blocker (user side):** independent review and merge; business details for the legal pages; a legal
  read of `/privacy` and `/terms`; a native Arabic read; applying `scripts/sql/app-role.sql` in production
  (it now locks the agent, complaint, admissions, knowledge and integration history tables; DELETE on
  `ai_agent_approvals`, `ai_agent_executions`, `data_requests` is still open, and the agent event log's
  purge switch `bk.allow_event_purge` can be set by any session: replace it with a role check); an email provider; deployment state still unknown.
- **Risk:** the production database has never been migrated past what `main` holds; the merged branch adds
  migrations 0009 to 0016. Run them on a Neon branch first. A database that already applied the old
  lucid `0009` must be recreated, not migrated (only local throwaway databases did).
