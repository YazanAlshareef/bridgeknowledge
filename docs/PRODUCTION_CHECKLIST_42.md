# Production checklist for the integration branch (#42)

Do this **before** #42 is merged (a merge to `main` is a Production build). Nothing here is run by Claude. Never paste a
value in a chat, an issue, a commit or a log. Labels: VERIFIED = read in this repository; REPORTED = the owner said it;
UNVERIFIED = nobody has checked.

## Rule 1: Production values are new, and differ from Preview

Make every Production secret fresh. Do **not** reuse a Preview value. Reason: once Preview has its own database branch
(`docs/PREVIEW_DATABASE.md`), the two never share data, so they must never share keys: a leaked Preview key must not
open Production. (An older line in `docs/PRODUCTION_READINESS.md` C1 says to use the same `ADMIN_2FA_KEY` in both "if
both use one database". That applies only while they share a database, which this plan ends.)

## The variables (Settings > Environment Variables, tick **Production only**)

| Variable                                                                                                 | Secret?      | Exact format                                                                                                                                                                                                                         | If it is missing or wrong                                                                                                                   | What you see                                                                            |
| -------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `POSTGRES_URL` (or `DATABASE_URL`), plus the direct `POSTGRES_URL_NON_POOLING` / `DATABASE_URL_UNPOOLED` | yes          | Set by the Neon integration. Already present (REPORTED).                                                                                                                                                                             | The **build fails** on purpose: "The production database is not set up". The last good deployment stays live.                               | Vercel: Error / Build Failed, log ends with that sentence.                              |
| `SITE_ACCESS_CODE`                                                                                       | yes          | 16 or more characters (the made one below is 24), no spaces                                                                                                                                                                          | The build passes but the site answers **503 "This site is private and not open yet"** to everyone, on purpose (VERIFIED, `siteAccessGate`). | Every page shows the plain 503 text.                                                    |
| `ADMIN_2FA_KEY`                                                                                          | yes          | Exactly 44 characters ending in `=` (32 random bytes, base64). A pattern or short value is refused.                                                                                                                                  | The build passes. Administrator sign-in refuses to start; it never skips the second step (VERIFIED).                                        | `/admin/login` says administrator sign-in is unavailable.                               |
| `CRON_SECRET`                                                                                            | yes          | 32 or more characters                                                                                                                                                                                                                | The build passes. The scheduler route answers 503; no background work runs. AI is off, so nothing visible breaks.                           | Nothing on the site; the route returns 503 to the scheduler.                            |
| `ADMIN_BOOTSTRAP_TOKEN`                                                                                  | yes, once    | 32 or more characters; patterned values refused                                                                                                                                                                                      | The build passes. `/admin/bootstrap` does not exist, so the first administrator cannot be made from the site.                               | `/admin/bootstrap` shows "not found".                                                   |
| `NEXT_PUBLIC_APP_URL`                                                                                    | no           | Leave unset; falls back to the Vercel address                                                                                                                                                                                        | Links use the Vercel address.                                                                                                               | Nothing.                                                                                |
| `AI_AGENTS_ENABLED`                                                                                      | no           | Exactly `true` turns the website's own agents on (advisor, support and the others). **Leave it UNSET in Production until the pilot** (D-0059). Any other value is off and never an error.                                            | Unset is the safe state: the advisor and support refuse politely and call no model.                                                         | The advisor and support say they are not available; the Control Room shows them as off. |
| `GEMINI_*`                                                                                               | yes, if used | **Leave all unset** until the pilot. If a key and model are ever set, a daily cap of 50,000 tokens applies unless `GEMINI_DAILY_TOKEN_LIMIT` is set (a whole number, 1,000 to 1,000,000,000; an invalid value falls back to 50,000). | Unset: no model is called.                                                                                                                  | Nothing.                                                                                |
| `SITE_INDEXING`, `SITE_ACCESS_GATE`                                                                      | no           | **Leave both unset.** They are the two launch switches.                                                                                                                                                                              | Unset keeps the site hidden from search and behind the access code.                                                                         | Nothing; that is the point.                                                             |

**Gap (proposed, needs the owner's go):** only a missing database stops the build loudly. A forgotten `ADMIN_2FA_KEY` or
`CRON_SECRET` gives a deploy that builds but half-works. A Production-only check in `prepare-database` that stops with a
plain sentence naming the missing or malformed variable would close that. It is a small change to a build script; it is
not made.

## Making the secrets on Windows (PowerShell; same method as the Preview ones, UNTESTED here)

Open PowerShell (Windows key, type `PowerShell`, Enter). Run **one block at a time**, copy the one printed line into the
password manager **first**, then into Vercel. Close the window afterwards.

`SITE_ACCESS_CODE` (24 characters; you type it into the browser's password box, any username):

```
$bytes = New-Object byte[] 18
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
```

`ADMIN_2FA_KEY` (44 characters, ends with `=`):

```
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

`CRON_SECRET` (43 characters):

```
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
```

`ADMIN_BOOTSTRAP_TOKEN` (43 characters, only when making the first administrator; same block as `CRON_SECRET`).

Do not use `Get-Random`: it is not secure. If a block errors or prints the wrong length, tell the session what you saw,
never the value.

## Order

1. **Password manager** ready, with four empty entries: `prod-access-code`, `prod-2fa-key`, `prod-cron-secret`,
   `prod-bootstrap-token`.
2. Make `SITE_ACCESS_CODE` first. Add it in Vercel (**Production only**, Sensitive on). It is the lock; set it before anything else.
3. Make and add `ADMIN_2FA_KEY`, then `CRON_SECRET`, the same way. **Production only**; Preview keeps its own different ones.
4. Do **not** add `ADMIN_BOOTSTRAP_TOKEN` yet.
5. Confirm `docs/PREVIEW_DATABASE.md` is done (Preview has its own branch) and `docs/MIGRATION_REHEARSAL.md` reported
   PASS. Make a fresh Neon branch of the main branch right before the deploy and keep it a day.
6. Only then reply **APPROVE MERGE**. The merge is a Production build: it applies migrations 0017-0023 to the live database.
7. Open the Production address. The browser asks for a username and password: any username, the `SITE_ACCESS_CODE` as
   the password. In the build log look for the line starting `[prepare-database]`: it should say `24 migrations applied;
no demo schools loaded` (or the equivalent) and the site loads. Tell the session that line, not any value.
8. First administrator: add `ADMIN_BOOTSTRAP_TOKEN` (**Production only**), **Redeploy**, follow
   `docs/PRODUCTION_READINESS.md` (register, `/admin/bootstrap`, authenticator, ten recovery codes), then **delete the token**
   in Vercel and redeploy.

## How to redeploy

Environment variables apply only to **new** deployments. Vercel > **Deployments** > the latest Production row > **...** >
**Redeploy**. Leave "use existing build cache" ticked unless told otherwise.

## The 20 invented schools

REPORTED: they are in the live database. D-0054 stops new loading; it does not remove the rows. Removing them is a
Production database action and is parked until the owner decides and approves it in writing. Until then the access
code keeps families from seeing them.

## What could not be verified

- That the PowerShell blocks produce the right length on the owner's machine (UNTESTED).
- Anything about Vercel's screens or the cron limit beyond: `vercel.json` has one daily job (`17 3 * * *`); UNVERIFIED that
  the Hobby plan allows more than a daily schedule.
