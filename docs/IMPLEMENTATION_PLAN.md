# Implementation plan and operational status

**Updated:** 2026-10-12. Written from the code, the database tests and GitHub
check results. **Nothing here has been observed on the live site**: the build
environment cannot reach `*.vercel.app` (BLK-005), and no branch with the agent
work has been merged or deployed. Mark a row done only after you have seen it
work where it is claimed to.

## Where the work is

| What                                                                                                             | Branch / PR                                                  | State                                                     |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------- |
| Control Room, shared agent infrastructure, Advisor, Support, Complaints, Admissions, security, privacy, language | `claude/lucid-pascal-j9leqv`, PR #30 into `main`             | Open. Needs an independent review                         |
| Durable queue, worker tick, scheduled checks, findings, blocker register, model gateway, admin API               | `claude/agent-runtime`, PR #31 into the branch above         | Open. CI running                                          |
| `/admin/runtime` and `/admin/blockers` pages, decision D-0046, this plan                                         | `claude/agent-control-room-ui`, PR #32 into the branch above | Open                                                      |
| Price changes by proposal (`/admin/pricing`), decision D-0047, migration 0018                                    | `claude/pricing-data`, PR #33 into the branch above          | Open. Its Vercel preview failed (cause unread, see below) |
| Student care tasks (`/admin/student-care`), decision D-0048, migration 0019                                      | `claude/student-care`, PR #34 into the branch above          | Open. CI never started: Actions gave its jobs no runner   |
| Visa guidance (`/visa`, `/api/v1/visa/answer`), decision D-0049, no migration                                    | `claude/visa-guidance`, PR #35 into the branch above         | Open. CI never started: Actions gave its jobs no runner   |
| Marketing drafts (`/admin/marketing`), decision D-0050, migration 0020                                           | `claude/marketing`, stacked on `claude/visa-guidance`        | Local; not yet pushed                                     |

`main` is `9892cba` and contains none of it. Merge order: #30, then #31, then #32, then #33, then #34, then #35, then the marketing PR.

**PR #33's Vercel preview failed** on `cf1abe8` while its preview on #32 passed.
GitHub checks on #33 are all green. The build log is on vercel.com, which this
environment cannot reach, so the cause is unknown; `vercel-build` with no
database exits 0 locally. Someone with Vercel access should read the log.

## The eight agents, stage by stage

"Executing in the intended runtime" means the deployed worker has run it. None has.

| Agent                | Implemented                                                                     | On shared infrastructure | Tested | Executing in runtime                              | Deployed | Verified live |
| -------------------- | ------------------------------------------------------------------------------- | ------------------------ | ------ | ------------------------------------------------- | -------- | ------------- |
| Sales Advisor        | Yes (catalogue retrieval; model only rewords)                                   | Yes, via the gateway     | Yes    | Web requests only                                 | No       | No            |
| Omnichannel Support  | Website channel only; drafts and cases                                          | Yes                      | Yes    | Web requests only                                 | No       | No            |
| Admissions           | Drafts for staff; nothing is sent                                               | Yes                      | Yes    | Web requests only                                 | No       | No            |
| Complaints           | Intake, triage, staff reply; overdue check                                      | Yes                      | Yes    | Overdue check needs the worker                    | No       | No            |
| Pricing and Database | Price changes by proposal, approval and a guarded apply; scheduled quality scan | Yes                      | Yes    | Scan needs the worker; proposals are human-driven | No       | No            |
| Marketing            | Drafts from catalogue facts; copy rules block approval; nothing is ever posted  | Yes                      | Yes    | Check needs the worker; drafting is by request    | No       | No            |
| Visa Guidance        | Answers from verified, sourced `visa-` articles or says it has none; no model   | Yes                      | Yes    | Daily check needs the worker; answers are web     | No       | No            |
| Student Care         | Care tasks for stalled or blocked journey steps, with draft wording; no sending | Yes                      | Yes    | Scan needs the worker; closing tasks is human     | No       | No            |

Price changes need an administrator at every step and no agent can reach them
(D-0047). Bulk imports with duplicate detection, pricing rules and scheduled
effective dates are **not built**. No agent has a tool that sends email,
publishes, refunds or runs arbitrary SQL; a unit test guards the Admissions one.

## Running when Claude Code is closed

The code can: the queue and a stateless tick live in Postgres. It **does not
yet**, because nothing calls the tick in production. Needed from the owner
(BLK-004): `CRON_SECRET` in Vercel, and `CRON_SECRET` + `WORKER_TICK_URL` as
GitHub Actions secrets. The Control Room reports `healthy` only when a tick
happened in the last 15 minutes; until then do not say "24/7".

## Next tasks, in order

1. Independent review and merge of #30, then #31 and the pages. Run migrations
   0009 to 0018 on a Neon branch first (BLK-006).
2. Owner: `CRON_SECRET`, `WORKER_TICK_URL`, rotated Gemini key, `GEMINI_MODEL`
   (BLK-001, 003, 004). Then press "Run a check" on Gemini and watch
   `/admin/runtime` go healthy (BLK-002).
3. Pricing and Database: validated bulk import, duplicate detection beyond the
   scan, pricing rules, effective dates (single price changes are done, D-0047).
4. Student Care: the care-task scan is built (D-0048). Not built: onboarding
   milestones beyond the nine journey stages, travel arrangements, and any
   sending (needs an email provider, BLK-008).
5. Visa Guidance: built (D-0049) but empty. Staff must add and verify `visa-`
   articles with an official source page in `/admin/knowledge` (BLK-011). Not
   built: per-student checklists, appointments, document uploads.
6. Marketing: drafts are built (D-0050); a person approves and posts them.
   Not built: campaign plans, audiences, sending email (needs a provider,
   BLK-008), A/B variants, performance reporting.
7. Done on `claude/hardening-links`: a footer Help column and sitemap entries
   for `/support`, `/visa` and `/advisor` (`/complaints` is linked but not in the
   sitemap, since it sends visitors to sign in). Still open: a native Arabic
   read (BLK-013).
8. Done on `claude/hardening-links`: `scripts/sql/app-role.sql` now revokes
   UPDATE and DELETE on `price_change_events`, `care_task_events` and
   `marketing_draft_events`. Tried on a scratch local database as a throwaway
   role: INSERT works, UPDATE and DELETE are refused, and deleting a parent row
   still removes its history. Student Care, Marketing, Pricing and Visa
   integration tests ran as that role: 61 passed; the 3 failures expected the
   trigger's wording and got "permission denied", and 2 files failed in cleanup
   deleting `ai_agent_events` (already revoked). **Not run against the real
   production role or database.**

## Rules that keep this honest

- A status on a page comes from a row. No row, no claim.
- A check raises a finding. It never changes a business record.
- A missing credential is a blocker plus a tested boundary, never a pretend
  integration.
- Sensitive student, immigration, financial or complaint text is not sent to a
  model until the data flow is reviewed (BLK-014).
