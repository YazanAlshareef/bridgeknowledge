# Backup and restore runbook (Neon Postgres)

How to get the database back after a bad deploy, a bad data load or a deleted
row, and how to prove a restore works **before** you need one. Decision record:
D-0071.

The live database is Neon, connected to Vercel (`docs/LINKS.md`). Every
production deploy runs migrations on it (`pnpm vercel-build`, D-0025).

## What exists, and what it does not cover

| Protection                          | What it is                                                                                     | Limit to know                                                                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Instant restore (point in time)** | Neon keeps the history of every change and can put a branch back to any moment in that window. | The window is **6 hours on Neon's Free plan** (and capped at 1 GB of history), 1 day by default on paid plans, up to 7 or 30. |
| **Snapshots**                       | A saved copy of a branch at one moment, made by hand or on a schedule.                         | Free plan: **one** manual snapshot. Scheduled snapshots need a paid plan.                                                     |
| **`pg_dump` file**                  | A full logical copy you keep yourself, outside Neon.                                           | Only as fresh as the last time someone ran it. It holds personal data: store it like a password.                              |

Neon figures as published on 6 Dec 2026 at
<https://neon.com/docs/postgres/backup-restore/history-window> and
<https://neon.com/docs/guides/backup-restore>. Check your plan under
**Settings → Postgres** (history window) in the Neon console.

**The gap that matters on the Free plan:** a mistake noticed the next morning
is outside a 6-hour window. Until there is a paid plan with scheduled
snapshots, take a `pg_dump` (section C) before any risky change and keep the
newest one somewhere safe.

## The check script

`pnpm db:restore-check` reads a database and says whether it is a usable copy:
every migration recorded, the tables present, published schools on show, and
the newest row (roughly the moment the copy is from). With `--save` it writes
the reading to a file; with `--compare` it compares against one.

- It runs in a **read-only** transaction and reads only counts and dates, never
  row content. It is safe to point at the live database, and its output holds
  no personal data.
- It uses `DATABASE_URL`. Set it for one command only, so `.env.local` is not
  touched: `DATABASE_URL='postgresql://…' pnpm db:restore-check`.
- Exit code 0 means usable, 1 means not, 2 means the command was mistyped.

Get a connection string from the Neon console: open the branch, **Connect**,
copy the string. Use the **direct** (not pooled) one for `pg_dump` and
`pg_restore`.

## A. Restore drill (do this once now, then every three months)

Proves a restore works without touching the live site. About 15 minutes.

1. **Reading of the live database.** With the production connection string:
   `DATABASE_URL='<production>' pnpm db:restore-check --save before.json`
   It should end `RESULT: usable copy.`
2. **Make a copy in Neon.** Either:
   - **Branches → New branch**, parent `production` (or whatever the live
     branch is called), from the current data; or
   - **Backup & Restore → snapshot**, then restore it with **Multi-step
     restore**, which creates a new branch and leaves the live one alone.
     **Never pick One-step restore for a drill: it overwrites the live branch.**
3. **Check the copy.** With the new branch's connection string:
   `DATABASE_URL='<copy>' pnpm db:restore-check --compare before.json`
   Expect `RESULT: usable copy.` A few `note:` lines are fine when someone used
   the site between steps 1 and 2 (a session or rate-limit row). A `PROBLEM:`
   line is not: stop and keep the copy for diagnosis.
4. **Optional, the real proof:** point a Vercel **Preview** deployment's
   `DATABASE_URL` at the copy and open `/api/v1/health` and a school page.
   Never point Production at a drill copy.
5. **Delete the drill branch** (it holds a full copy of personal data), and
   delete `before.json`.
6. Write one line in `docs/MVP_READINESS.md` (row "Tested backup restore"):
   the date, which method, and the result.

## B. Real restore (something went wrong on the live database)

1. **Stop the damage first.** If a deploy caused it, roll the site back in
   Vercel (**Deployments → the last good one → Promote**/**Instant Rollback**)
   so nothing keeps writing bad data. If a person or an agent is the cause,
   switch it off (`AI_AGENTS_ENABLED` unset, redeploy).
2. **Pick the moment** to go back to: just before the problem started. Vercel
   logs and the error reports (`docs/MONITORING.md`) give the time. Neon's
   **Time Travel** (or **Preview data** in the restore dialog) lets you query
   the data at that moment first.
3. **Take a reading of the damaged state**, so you can compare later:
   `DATABASE_URL='<production>' pnpm db:restore-check --save damaged.json`
4. **Restore.** In the Neon console: the live branch → **Backup & Restore →
   Restore from history**, choose the time, **Next**, read the confirmation,
   **Restore**. Neon keeps the state you are leaving as a branch named
   `<branch>_old_<timestamp>`, so this step can itself be undone. The
   connection string does not change; open connections drop for a moment.
   Everything written after the chosen moment is gone from the live branch
   (it stays in the `_old_` branch).
5. **Check:** `DATABASE_URL='<production>' pnpm db:restore-check --compare damaged.json`
   must end `RESULT: usable copy.`, then open `/api/v1/health` on the site.
   If migrations show fewer than expected, the restore went back past a
   migration: redeploy production (the build migrates) and check again.
6. **Keep the `_old_` branch for at least a day**, in case something written
   after the chosen moment has to be copied back by hand. Then delete it: it
   holds personal data.

From a snapshot instead: **Backup & Restore → the snapshot → Restore →
One-step restore** (same connection string; the old state is kept as
`<branch> (old)`), then step 5.

## C. Your own copy with `pg_dump`

Needs the Postgres client tools, version 16 or newer (Neon runs 16 or 17; use
a client at least as new as the server).

```bash
# Take a copy (direct connection string):
pg_dump --format=custom --no-owner --no-privileges \
  --file="bk-$(date +%Y%m%d-%H%M).dump" '<production, direct>'

# Restore it into an EMPTY database (a new Neon branch you emptied, or a new
# database), never over the live one:
pg_restore --no-owner --no-privileges --exit-on-error \
  --dbname='<empty target>' bk-YYYYMMDD-HHMM.dump

# Then check it:
DATABASE_URL='<empty target>' pnpm db:restore-check --compare before.json
```

The dump holds every account, application and support message. Keep it
encrypted, off shared drives, and delete old ones.

## What was tested, and how (6 Dec 2026)

- **Tested here:** the check script and the `pg_dump` path, on a local
  Postgres 16 with the seeded catalogue (68 tables, 27 migrations). Dump
  (290 KB) and restore into a new database both succeeded; the check on the
  copy against the reading of the source said `RESULT: usable copy.` with no
  differences. Then a table was dropped and a migration record deleted in the
  copy: the check reported both as `PROBLEM:` and exited 1. With every school
  archived it reported the empty catalogue. Automated tests:
  `tests/unit/restore-check.test.ts` and
  `tests/integration/restore-check.test.ts` (which also proves the reading is
  taken in a read-only transaction).
- **Not tested here:** the Neon console steps. This sandbox cannot reach the
  Neon project. They follow Neon's documentation as of 6 Dec 2026, linked
  above. Drill A is how the owner proves them on the real database.
