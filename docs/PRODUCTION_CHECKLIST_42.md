# Production checklist for #42 (owner version)

Do this **before** #42 is merged: a merge to `main` is a Production build. Claude runs none of it. Never paste a value
in a chat, an issue, a commit or a log; tell the session what you saw, not the value.

Labels: VERIFIED = read in this repository; REPORTED = the owner said it; UNVERIFIED = nobody has checked.

## The one rule: Production values are new

Make every Production secret fresh. Never reuse a Preview value. Once Preview has its own database
(`docs/PREVIEW_DATABASE.md`) the two share no data, so they must share no keys: a leaked Preview key must not open
Production. (The older line in `docs/PRODUCTION_READINESS.md` C1 about using one `ADMIN_2FA_KEY` in both applies only
while they share a database, which this plan ends.)

## The variables

Vercel > your project > **Settings > Environment Variables**. For each one, tick **Production only** and turn
**Sensitive** on for the secrets.

| Variable                                                                              | Secret?   | Exact format                                                            | If missing or wrong                                                                                                                                                     | What you see                                                                         |
| ------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `SITE_ACCESS_CODE`                                                                    | yes       | 16+ characters, no spaces (the one made below is 24)                    | The build passes, but **every page, including `/api/v1/health`, answers 503** "This site is private and not open yet." on purpose. Only the scheduler route is exempt.  | A plain 503 text page for everyone, you included.                                    |
| `CRON_SECRET`                                                                         | yes       | 32+ characters (the one made below is 43)                               | The build passes. The scheduler route (`/api/v1/internal/worker/tick`) answers 503 and no background work runs. Agents are off, so nothing visible breaks.              | Nothing on the site. Vercel's cron log shows 503.                                    |
| `ADMIN_2FA_KEY`                                                                       | yes       | 32 random bytes in base64: exactly 44 characters, ending in `=`         | The build passes. **Administrator sign-in fails closed**: it never works with a password alone. A short, patterned or malformed value counts as missing.                | `/admin/login` says administrator sign-in is unavailable.                            |
| `ADMIN_BOOTSTRAP_TOKEN`                                                               | yes, once | 32+ characters, not a repeated pattern. Add it only for step 8 below.   | The build passes. `/admin/bootstrap` does not exist, so the first administrator cannot be made from the site. After one administrator exists the token is worthless.    | `/admin/bootstrap` shows "not found" (also what you want once the token is removed). |
| `POSTGRES_URL` family (`POSTGRES_URL`, `POSTGRES_URL_NON_POOLING`, or `DATABASE_URL`) | yes       | Added by the Neon integration. Already present (REPORTED). Do not edit. | The **build stops on purpose** with "The production database is not set up". The last good deployment stays live.                                                       | Vercel shows Build Failed; the log contains that sentence.                           |
| `AI_AGENTS_ENABLED`                                                                   | no        | **Leave UNSET in Production until the pilot.** Only `true` switches on. | Unset is the safe state: the advisor, support and other built-in agents refuse politely and call no model. Any value other than `true` is off, never an error.          | Agents say they are unavailable; the Control Room shows them off.                    |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_DAILY_TOKEN_LIMIT`, other `GEMINI_*`        | yes (key) | **Leave all unset.**                                                    | Unset means no model is ever called. (If someone sets a key and model later, 50,000 tokens a day apply unless the limit is a whole number from 1,000 to 1,000,000,000.) | Nothing.                                                                             |
| `SITE_INDEXING`, `SITE_ACCESS_GATE`                                                   | no        | **Leave both unset.** They are the launch switches.                     | Unset keeps the site hidden from search engines and behind the access code.                                                                                             | Nothing; that is the point.                                                          |
| `NEXT_PUBLIC_APP_URL`                                                                 | no        | Leave unset (falls back to the Vercel address).                         | Links use the Vercel address.                                                                                                                                           | Nothing.                                                                             |

**`AI_AGENTS_ENABLED=true` belongs on Preview only**, for the mock-mode walkthrough
(`docs/CONTROL_ROOM_WALKTHROUGH.md`), and only on a Preview that has its own database.

**Known gap (not fixed, your call):** only a missing database stops a build loudly. A forgotten or malformed
`ADMIN_2FA_KEY` or `CRON_SECRET` gives a deploy that builds but half-works, so use the checks in "How to check it
worked". A Production-only check in `scripts/prepare-database.ts` that stops the build with a plain sentence would close
this; it is a small change and has not been made.

## Make the secrets (Windows PowerShell)

UNVERIFIED on your machine: the blocks follow the standard .NET method but nobody has run them there. Open PowerShell
(Windows key, type `PowerShell`, Enter). Run **one block at a time**. Copy the one printed line into your password
manager **first**, then into Vercel. Close the window afterwards. Do not use `Get-Random`: it is not secure.

Each block should print the length shown. If it errors or the length is different, tell the session what you saw, never
the value.

**`SITE_ACCESS_CODE`** (24 characters). You type this as the password in the browser box; the username can be anything:

```
$bytes = New-Object byte[] 18
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
```

**`ADMIN_2FA_KEY`** (44 characters, ends with `=`):

```
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

**`CRON_SECRET`** (43 characters) and **`ADMIN_BOOTSTRAP_TOKEN`** (43 characters; only at step 8). Same block for both,
run it twice so the two values differ:

```
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
```

## Steps, in order

1. **Password manager ready** with four empty entries: `prod-access-code`, `prod-2fa-key`, `prod-cron-secret`,
   `prod-bootstrap-token`.
2. **`SITE_ACCESS_CODE` first.** Make it, save it, add it in Vercel (Production only, Sensitive). It is the lock; set it
   before anything else.
3. Make and add **`ADMIN_2FA_KEY`**, then **`CRON_SECRET`**, the same way. Production only. Preview keeps its own,
   different values.
4. **Do not add `ADMIN_BOOTSTRAP_TOKEN` yet.** Do not add any `AI_AGENTS_ENABLED` or `GEMINI_*` to Production.
5. **Check the other conditions are done:** Preview has its own database (`docs/PREVIEW_DATABASE.md`), and the migration
   rehearsal reported **PASS** (`docs/MIGRATION_REHEARSAL.md`). Make a fresh Neon branch of the main branch right before
   the deploy and keep it for a day: that is your database backup.
6. Only then reply **APPROVE MERGE**. The merge is a Production build and applies migrations 0017 to 0023 to the live
   database (24 migrations in all).
7. **Redeploy if the variables were added after the last Production build** (see "How to redeploy"). Variables only apply
   to new deployments. Then run the checks below.
8. **First administrator** (after step 7 passes): add `ADMIN_BOOTSTRAP_TOKEN` (Production only), **redeploy**, then
   follow `docs/PRODUCTION_READINESS.md` (register, open `/admin/bootstrap`, set up the authenticator app, save the ten
   recovery codes). Then **delete the token in Vercel and redeploy again.**

## How to redeploy

Vercel > **Deployments** > the latest **Production** row > **...** > **Redeploy**. Leave "use existing build cache"
ticked unless told otherwise.

## How to check it worked

Open the Production address in a new private window.

1. **The browser asks for a username and password.** Type any username and `SITE_ACCESS_CODE` as the password. A plain
   "private and not open yet" 503 page for you means the code is missing or too short.
2. **The site loads.** In the Vercel build log, find the line starting `[prepare-database]`. It should say
   `24 migrations applied` (or fewer if some were already applied) and that no demo schools were loaded. Tell the session
   that line.
3. **`/api/v1/health`** (add it to the address). After step 1 it should answer `ok`. It is behind the same lock, so a
   monitor must send the access code (accepted limit 9 in `docs/TASKS.md`).
4. **`/admin/login`** shows the sign-in form, not "unavailable". If it says unavailable, `ADMIN_2FA_KEY` is missing or
   malformed.
5. **`/admin/bootstrap`** says "not found" until step 8. That is correct.
6. **Search engines:** the page source should carry `noindex`, and `/robots.txt` should disallow everything. That is the
   launch switch staying off.

Tell the session which of the six passed and what the page said for any that did not. Never the values.

## If something goes wrong: rollback

- **Site broken or wrong after a deploy:** Vercel > **Deployments** > find the last good Production deployment >
  **...** > **Instant Rollback** (or "Promote to Production"). It takes seconds and does not touch the database.
- **A variable was wrong:** fix it in Settings, then redeploy (rolling back does not change variables).
- **The database changed and you need it back:** rollback does **not** undo migrations. Use the Neon branch you made in
  step 5 (Neon console > Branches > restore or point Production at it) and tell the session first. Never delete the
  backup branch for a day.
- **Locked yourself out of `/admin/login`:** use a recovery code. If those are lost, the owner and the session decide
  together; nothing is guessed.

## The 20 invented schools

REPORTED: they are in the live database. D-0054 stops new loading; it does not remove rows. Removing or archiving them is
a Production database action, parked until you decide and approve it in writing (plan: archive, not delete, when the real
catalogue loads). Until then the access code keeps families from seeing them.

## What could not be verified

- That the PowerShell blocks print the right lengths on your machine.
- Vercel's exact screen wording (it changes), and that the Hobby plan allows more than the one daily cron in
  `vercel.json` (`17 3 * * *`).
- The Production deployment of this code: nobody has run it. The first build is the test; step 5 makes it recoverable.
