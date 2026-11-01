# Control Room access sheet

One page for the owner. What exists, how to get in, what you will see today, where to see what is connected, and what is
not working.

Labels: VERIFIED = read in this repository (branch `claude/integration-v1`, and `main` = `de5b431` for the "live" column);
REPORTED = someone said it; UNVERIFIED = nobody has checked. Nothing here was clicked on a screen.

## 1. Which pages exist

"Live" = on `main`, the code the live site runs today. "#42 only" = arrives with the integration branch.

| URL                           | Live (`main`) | #42 only | What it is                                   |
| ----------------------------- | :-----------: | :------: | -------------------------------------------- |
| `/admin/agents`               |      yes      |          | The AI Agent Control Room (overview)         |
| `/admin/agents/[agent]`       |      yes      |          | One agent: controls, history, approvals      |
| `/admin/agents/history`       |      yes      |          | Execution history, filterable                |
| `/admin/agents/executions/ID` |      yes      |          | One run in detail                            |
| `/admin/admissions`           |      yes      |          | Admissions cases                             |
| `/admin/claims`               |      yes      |          | School ownership claims to approve or refuse |
| `/admin/complaints`           |      yes      |          | Complaints                                   |
| `/admin/knowledge`            |      yes      |          | Knowledge base for the agents                |
| `/admin/support`              |      yes      |          | Support requests                             |
| `/admin/login`                |               |   yes    | Administrator sign-in (password + code)      |
| `/admin/bootstrap`            |               |   yes    | Create the first administrator (one-time)    |
| `/admin/runtime`              |               |   yes    | "Background work": worker, queue, findings   |
| `/admin/blockers`             |               |   yes    | Blocker register                             |
| `/admin/marketing`            |               |   yes    | Marketing drafts (nothing is posted)         |
| `/admin/pricing`              |               |   yes    | Price-change proposals and approval          |
| `/admin/student-care`         |               |   yes    | Student-care tasks                           |

VERIFIED by listing the page files on each branch. No other `/admin` pages exist. On `main` an administrator signs in at
the ordinary `/login`; on #42 the separate `/admin/login` replaces that (D-0052).

**Live today does not mean usable today.** REPORTED: the live database is at migration 0016, and the agent runtime tables
arrive with migrations 0017 to 0023 (VERIFIED: `drizzle/0017` onward are not on `main`). So even the "live" pages that depend
on those tables will show an error or an empty state on the live site until #42 is merged and migrated.

## 2. First sign-in, step by step

**Use the Preview that has its own database: the Neon branch renamed `preview`.** It is **already at migration 0023**
(rehearsal PASS, run 40277996448), so nothing needs migrating. The taps to point Vercel's Preview at it are in
`docs/PREVIEW_DATABASE.md`, "Route (i)" (on branch `claude/migration-rehearsal` until that merges). The click-by-click for the
admin pages is `docs/CONTROL_ROOM_WALKTHROUGH.md`.

In short:

1. Register an ordinary account at `/register` (no email is sent or needed).
2. In Vercel, Preview only: check `ADMIN_2FA_KEY`, `ADMIN_BOOTSTRAP_TOKEN` and `CRON_SECRET` still exist (they were set
   before). Add `AI_AGENTS_ENABLED` = `true` for mock mode. Redeploy.
3. Open `/admin/bootstrap`. **You should see** "Create the first administrator". Enter the account's email and password and
   the setup token.
4. **You should see** "Set up your authenticator". Add it to an authenticator app, type the 6-digit code, then save the ten
   recovery codes.
5. Open `/admin/login`: email, password, then a **new** code from the app. **You should see** the Control Room at
   `/admin/agents`.
6. Delete `ADMIN_BOOTSTRAP_TOKEN` and redeploy.

**What happens if you try this on the shared database today:** the administrator tables (migration 0022) are missing, so
sign-in and bootstrap cannot work, and the runtime pages cannot load. Do not migrate the shared database to "fix" that: it is the
live site's database. (A Preview build migrates nothing; VERIFIED in `prepare-database`.) Production needs the same steps
with Production-only values that differ from Preview (`docs/PRODUCTION_CHECKLIST_42.md`).

## 3. What each page shows you today

Today means: agents **off** by default (`AI_AGENTS_ENABLED` not `true`), no Gemini key, the worker called by a daily
scheduler only, nothing connected to email.

| Page                    | What it shows                                                                                                                                                                                                       | What you will see today                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin/agents`         | The **Agent Race Track** (one car per agent: garage, start line, driving, pit, red flag, broken down, finish; a Demo switch for samples), then every agent, approvals waiting, integration health, recent activity. | "No AI agent is connected yet": agents are listed as planned. The website's own agents (advisor, support and others) stay off and are never marked connected until `AI_AGENTS_ENABLED=true`. A quiet page is the true picture. The track says "Agents are off. Nothing is running." and every car sits in the garage; **Demo** (off by default, with a banner) shows sample cars and changes nothing. |
| `/admin/agents/[agent]` | One agent's purpose, status, controls (pause, disable), prohibited actions, history.                                                                                                                                | Status "Not running. No runtime is attached." Pause and disable controls work.                                                                                                                                                                                                                                                                                                                        |
| `/admin/runtime`        | Worker status, queue, pause switch, model use today, findings, scheduled checks, jobs.                                                                                                                              | Worker: "Never run" until a scheduler calls it, then mostly "Stopped" with a once-a-day scheduler (the page says so). Model: "No model is configured", daily limit 50,000 marked as the default.                                                                                                                                                                                                      |
| `/admin/blockers`       | What is missing, why, what continues meanwhile, who must act.                                                                                                                                                       | A list of open blockers: model key, scheduler, email and others. You can change a status and add a note.                                                                                                                                                                                                                                                                                              |
| `/admin/marketing`      | Drafts prepared from the catalogue. Nothing is posted anywhere.                                                                                                                                                     | Empty until a draft is prepared; with agents off, expect none.                                                                                                                                                                                                                                                                                                                                        |
| `/admin/pricing`        | Price-change proposals, approve or refuse.                                                                                                                                                                          | Empty until a proposal exists. One administrator can propose and approve (accepted limit 5).                                                                                                                                                                                                                                                                                                          |
| `/admin/student-care`   | Care tasks for students.                                                                                                                                                                                            | Empty: there are no students yet.                                                                                                                                                                                                                                                                                                                                                                     |
| `/admin/complaints`     | Complaints from users.                                                                                                                                                                                              | Empty until someone files one.                                                                                                                                                                                                                                                                                                                                                                        |
| `/admin/admissions`     | Admissions cases.                                                                                                                                                                                                   | Empty until applications exist.                                                                                                                                                                                                                                                                                                                                                                       |
| `/admin/support`        | Support requests.                                                                                                                                                                                                   | Empty until someone asks.                                                                                                                                                                                                                                                                                                                                                                             |
| `/admin/knowledge`      | The knowledge the agents may quote.                                                                                                                                                                                 | Whatever has been entered; nothing is invented.                                                                                                                                                                                                                                                                                                                                                       |
| `/admin/claims`         | Schools asking to be linked to an owner account.                                                                                                                                                                    | Empty until a school registers a claim.                                                                                                                                                                                                                                                                                                                                                               |

Mock mode (agents on, no key): the advisor and support answer in plain wording and say so; the pages above start to show
activity. See the walkthrough. The scheduler: REPORTED that the project is on the Vercel Hobby plan with one daily job
(`17 3 * * *`, VERIFIED in `vercel.json`); UNVERIFIED that it runs on Preview.

## 4. Where to see what is connected

There is **no single "Connections" screen**. The pieces are:

| What                                                                                       | Where to look                                                                                                                                                                                                                      | Today                                                                                                    |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| School catalogue, Gemini, knowledge base, email, flight search, college channels, payments | `/admin/agents`, "Integration health" (same data: `GET /api/v1/admin/agent-integrations`, administrators only). "Settings present" is not "verified": it counts as verified only after a real check succeeds, and only for a week. | Gemini: not configured. Email: not configured. Flight search, college channels, payments: not connected. |
| Gemini key present, model, daily token limit                                               | `/admin/runtime`, "Model use today (UTC)". It says whether a key and name are set, never the key. The limit is marked "built-in default" when `GEMINI_DAILY_TOKEN_LIMIT` is unset.                                                 | "No model is configured"; limit 50,000 (default).                                                        |
| Worker / scheduler (cron)                                                                  | `/admin/runtime`, "Worker" (last tick time).                                                                                                                                                                                       | "Never run" or "Stopped".                                                                                |
| Database                                                                                   | `GET /api/v1/health` (JSON; behind the access gate in Production, accepted limit 9).                                                                                                                                               | OK when the database answers.                                                                            |
| Email provider                                                                             | `/admin/agents`, Integration health, row "Email sending".                                                                                                                                                                          | None.                                                                                                    |
| Error monitoring, uptime monitor                                                           | Nowhere: none exists.                                                                                                                                                                                                              | None.                                                                                                    |

**Proposal, not built:** a small read-only "Connections" card on `/admin/runtime` with one row each for database, worker,
Gemini (key present yes/no, model name, daily limit in force), email (none) and error monitoring (none), each marked
"verified by a check" or "settings only". It would never show a secret or part of one. It is a small service plus a card;
say the word and it goes on the task list.

## 5. What is NOT working or not connected yet

- **Email:** not connected. No password reset, no verification, no notices to families, schools or agencies.
- **Error monitoring and uptime monitoring:** none. Nobody is alerted if the site fails.
- **Gemini:** no key. All agents use plain wording.
- **Background worker:** daily only, and UNVERIFIED on Preview. Queued work waits between runs.
- **Flight search, college channels, payments and bookings:** not connected.
- **The #42 pages:** not live. The live database has none of their tables yet.
- **A tested restore from backup:** none has been done.
- **A second administrator:** none; one person can propose and approve a price change.
- **Real catalogue:** the live database holds 20 invented demo schools (REPORTED); the real catalogue has not been loaded.
