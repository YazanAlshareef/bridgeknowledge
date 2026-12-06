# Production readiness for the AI features

**Updated:** 2026-10-10. Written from the code and docs, not from the live
deployment: nothing here was checked against Vercel, Neon or Google. Mark an
item done only after you have seen it work.

## Status

| Area                                | Status                                                                                                                                                                        | Notes                                                                                                       |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Production database                 | **Not confirmed.** `docs/TASKS.md` lists "give Vercel a database" as open                                                                                                     | Migrations 0009 to 0011 run on deploy (D-0025). Run them on a Neon branch first.                            |
| Environment variables               | `DATABASE_URL` required. `GEMINI_API_KEY` and `GEMINI_MODEL` optional and **not set anywhere**                                                                                | Without Gemini the Sales Advisor uses plain wording. Support never uses a model.                            |
| In-process agents                   | **Off by default** (D-0059). The advisor, support and the other agents built into the website refuse requests and show as not connected until `AI_AGENTS_ENABLED=true` is set | Set it only when you want visitors to reach them. The scheduled agent jobs also stay off.                   |
| Gemini daily token limit            | **50,000 tokens a UTC day unless you set `GEMINI_DAILY_TOKEN_LIMIT`** (D-0059)                                                                                                | Applies whenever a key and model are set. The runtime page shows the limit and says when it is the default. |
| Gemini                              | **Never called.** Host not reachable from the build sandbox                                                                                                                   | Provider is tested only against a fake. "Run a check" on `/admin/agents` is the proof.                      |
| Email provider                      | **Not chosen.** Nothing sends email                                                                                                                                           | No agent has an email tool.                                                                                 |
| College channels, Almatar, payments | **Not built**                                                                                                                                                                 | Shown as "Not built" in integration health.                                                                 |
| Monitoring and error reporting      | **None configured**                                                                                                                                                           | Control Room shows agent runs only. Add error reporting before launch.                                      |
| Backups                             | **Unverified.** Neon offers restore; nobody has tested one                                                                                                                    | Test a restore before real users.                                                                           |
| Privacy notice and consent          | **Not built** (`docs/SECURITY.md`)                                                                                                                                            | Support cases store a person's words. Needs a notice and a retention rule.                                  |
| Seed data                           | **Illustrative.** 20 invented schools (D-0025)                                                                                                                                | Replace before launch. The advisor recommends whatever is published.                                        |
| Knowledge base                      | **Empty**                                                                                                                                                                     | Staff must write and verify public articles.                                                                |
| Retention and deletion              | **Not built** for support cases and agent events                                                                                                                              | Event log is append-only; purge needs a documented procedure.                                               |
| Legal review                        | **Not done**                                                                                                                                                                  | See below.                                                                                                  |

## Needs a qualified lawyer (not an engineering call)

- Saudi PDPL and the other target markets: lawful basis and consent for AI
  processing, support-case storage, follow-up messages.
- Minors and guardians.
- Sending personal data to a model provider abroad (Gemini), if enabled.
- The wording "not a government authority" and any visa guidance.
- Retention and deletion periods; a person's right to export and delete.

## Steps for you (beginner)

### A. Connect Gemini (optional, free tier may apply; check Google's pricing yourself)

1. Open https://aistudio.google.com/apikey and sign in with your Google account.
2. Click **Create API key**. Copy it. **This is a secret: never paste it in chat, a file in Git, or a screenshot.**
3. Choose a model name from Google's current list at https://ai.google.dev/gemini-api/docs/models. Pick one yourself; the code has no default.
4. Local: create the file `.env.local` in the project folder (it is ignored by Git) and add two lines: `GEMINI_API_KEY="..."` and `GEMINI_MODEL="..."`. Save.
5. Production: in Vercel open your project, then **Settings**, then **Environment Variables**. Add `GEMINI_API_KEY` and `GEMINI_MODEL` for Production. Mark the key **Sensitive**. Optionally add `GEMINI_DAILY_TOKEN_LIMIT` (without it, 50,000 tokens a day apply). The agents themselves stay off until you also add `AI_AGENTS_ENABLED` with the value `true` (D-0059). Redeploy.
6. Check: sign in as an admin, open `/admin/agents`, find **Google Gemini** under Integration health, press **Run a check**.
7. Success: the row says **Verified** and "The model answered (...)". If it says **Failing** with `rejected`, the key or model name is wrong; `rate_limited` means wait; `unavailable` means Google could not be reached. If it says **Not configured**, a variable is missing or you have not redeployed.

### B. Give the site a production database (needed for everything)

1. In Vercel open the project, then **Storage**, then create a **Neon** database and connect it to the project for Production (see `docs/TASKS.md`).
2. Redeploy. The build applies migrations 0009 to 0011.
3. Check: open `/api/v1/health`; then `/admin/agents` as an admin.

### C. Make an administrator

Administrators sign in at `/admin/login` with a password and an authenticator app (D-0052). Before anyone can, set `ADMIN_2FA_KEY` in Vercel (32 random bytes, base64; see `.env.example`). Without it administrator sign-in refuses on purpose.

The first administrator, no database command: register that account on the site, set `ADMIN_BOOTSTRAP_TOKEN` (32 or more random characters) in Vercel, redeploy, open `/admin/bootstrap`, enter the account's email and password and the token, set up the authenticator, save the ten recovery codes, then sign in at `/admin/login` (wait for the app to show a new code first). Delete `ADMIN_BOOTSTRAP_TOKEN` afterwards. If you are interrupted halfway (a closed tab, a phone that dies), open `/admin/bootstrap` again with the same token and the same password within 24 hours: it shows the setup again, no database command needed. After you have finished setup the token no longer works, so a leaked copy is useless. (Or run `pnpm admin:promote you@example.com` against the production database URL from your own computer: it prints a one-time enrolment code, once (it works until you finish setting up, for up to 24 hours). Open `/admin/login`, enter the password, then that code, then set up the authenticator. Keep the connection string secret.)

Make a second administrator the same way. If one loses both the authenticator and the codes, `pnpm admin:reset-2fa <email>` clears them and prints a new one-time enrolment code (database access; do this on production only with the owner's explicit approval). With a second administrator you will rarely need it.

#### C1. The two administrator settings: exact formats, and where to put them

Never paste a real value into a chat, an issue, a commit or a document. In this file `<paste-here>` stands for a value you made yourself.

**Formats (both are secrets).**

| Setting                 | What it must be                                                                                                                                             |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ADMIN_2FA_KEY`         | 32 random bytes, written as base64: exactly **44 characters, ending in `=`**. Anything shorter, longer or patterned is refused, and sign-in is unavailable. |
| `ADMIN_BOOTSTRAP_TOKEN` | **32 or more random characters.** Letters, digits and symbols such as `-` and `_` are fine; no spaces. Only needed once, for `/admin/bootstrap`.            |

**Making them with Node** (if you have it): `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` for the key, and `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` for the token.

**Making them on Windows PowerShell, without Node. UNTESTED** (this was written in a sandbox with no PowerShell; run it, check the length, and tell us if it fails). It uses the operating system's cryptographically secure generator. Do **not** use `Get-Random`: it is not secure.

```powershell
# ADMIN_2FA_KEY: 44 characters, ends with =
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)

# ADMIN_BOOTSTRAP_TOKEN: 43 characters, letters, digits, - and _
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
```

Each run prints one value: copy it straight into Vercel (next step), then close the window. Do not save it in a file.

**Putting them in Vercel.**

1. Vercel > your project > **Settings** > **Environment Variables**.
2. **Key**: `ADMIN_2FA_KEY`. **Value**: `<paste-here>`. Under **Environments** tick **Preview** (and **Development** if you want it), and **not Production**. Turn on **Sensitive** if Vercel offers it. **Save**.
3. Add `ADMIN_BOOTSTRAP_TOKEN` the same way, with its own `<paste-here>`.
4. Variables apply only to **new** deployments: **Deployments** > the latest one > the **...** menu > **Redeploy**.

**Order matters: password manager first.** Vercel does not show a Sensitive value again after you save it. Put both values in your password manager **before** you paste them into Vercel, and keep `ADMIN_2FA_KEY` there for as long as the site has administrators.

**Before merging to `main`: add the same two settings to Production.** If Preview and Production use the same database, an authenticator stored under the Preview `ADMIN_2FA_KEY` can only be read with that exact value. Add `ADMIN_2FA_KEY` to **Production** with the **same** value as Preview (and do not add `ADMIN_BOOTSTRAP_TOKEN` there unless you are creating the first administrator in production). Otherwise every administrator sees "Administrator sign-in is unavailable" on the first production deploy.

**Administrators who already exist in production** have no authenticator and no enrolment code. Each needs one run of `pnpm admin:promote <email>` against the production database from your own computer; it prints a one-time enrolment code, which works until setup is finished (24 hours at most). That is a production database command and needs the owner's explicit approval first.

**The time limits, in plain words.** After the right password you have **5 minutes** to type the code from your app. The enrolment code printed by `admin:promote` or `admin:reset-2fa` lasts **24 hours** and works until you finish setting up the authenticator, so if you are interrupted you can start again with the same code. For the first administrator made at `/admin/bootstrap`, the same token and password work again for **24 hours** until setup is finished. Too many wrong tries make the page ask you to wait: the message gives a range (up to 15 minutes for passwords, up to 10 for codes, and in rare cases up to an hour). After 20 wrong authenticator codes in a day (from anywhere) the app code is refused until the day's window ends, even a right one: sign in with one of the ten recovery codes instead.

**After the first administrator exists.** As soon as you have seen the "You are now an administrator" screen and signed in once at `/admin/login`, delete `ADMIN_BOOTSTRAP_TOKEN` in Vercel (Settings > Environment Variables > the **...** menu > Remove) and redeploy. The token is single-use anyway: using it records a keyed fingerprint (never the token), and the same token is refused afterwards even if every administrator were later deleted. A new token is a new decision and works again. Keep `ADMIN_2FA_KEY`: changing it makes every stored authenticator unreadable (run `pnpm admin:reset-2fa` for each administrator) (spent setup tokens stay spent, because a key-independent record of them is kept).

### C2. The first Production deploy: the lock on the door, step by step

Do this **only when you decide Production should exist**. Nothing here is needed for Preview.

**Settings to put in Vercel for Production** (Settings > Environment Variables, tick **Production**
only; make each one with the recipes in C1, never paste a value in a chat):

| Setting                             | Needed? | What it is                                                                                            |
| ----------------------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                      | yes     | The Production database (Storage > Neon, connected with **Production** ticked).                       |
| `SITE_ACCESS_CODE`                  | yes     | 16 or more random characters. The password for the lock on the door. Without it the site answers 503. |
| `ADMIN_2FA_KEY`                     | yes     | 44 characters ending in `=`. The same value as Preview if both use one database.                      |
| `CRON_SECRET`                       | yes     | 32 or more random characters, for the scheduler.                                                      |
| `ADMIN_BOOTSTRAP_TOKEN`             | once    | Only to create the first administrator in Production; remove it afterwards.                           |
| `SITE_INDEXING`, `SITE_ACCESS_GATE` | **no**  | Leave both unset. They are the two launch switches.                                                   |
| `ADMIN_HOST`                        | later   | The separate admin address, without `https://` (D-0075). Steps: `docs/ADMIN_HOST.md`.                 |

**What happens when you deploy, in order.**

1. **No Production database yet (the build fails, on purpose).** The build stops in the first
   step, `prepare-database`, before `next build`. In Vercel the deployment shows **Error / Build
   Failed** and the log ends with: `The production database is not set up, so this deploy was
stopped.` followed by three numbered steps and `Invalid or missing environment variables:
DATABASE_URL (...)`. Nothing is deployed: the Production address shows Vercel's own "not
   found" page (there is no earlier Production deployment to keep live). Previews are not
   affected. Fix: create the database (section B), then **Redeploy**.
2. **Database connected.** The build applies the 24 migrations and loads **no schools** (D-0054).
   The log says: `24 migrations applied; no demo schools loaded (production never loads them)`.
3. **Open the Production address.** Your browser asks for a username and password. Type anything
   as the username and `SITE_ACCESS_CODE` as the password. If you see a plain "This site is
   private and not open yet" page instead (status 503), `SITE_ACCESS_CODE` is missing or shorter
   than 16 characters: fix it and redeploy.
4. **You are in an empty catalogue**: "No schools are listed yet". That is correct until real
   schools are added.
5. **First administrator**: add `ADMIN_BOOTSTRAP_TOKEN`, redeploy, register a normal account,
   open `/admin/bootstrap` (section C), then delete the token and redeploy.

**Check it yourself, every time (one minute).** After the first deploy, open the Production
address in a private/incognito window. You must see the password prompt (or the plain "private"
page). If you see the real site without being asked for anything, stop: say so before anything else.
Also check the build log says `24 migrations applied`; if it says `Skipped: not a Vercel production
build`, Vercel is not passing its system variables to the build (Settings > Environment Variables >
tick "Automatically expose System Environment Variables").

**Rules that keep the lock honest.**

- A Preview must never use the Production database. If one ever has to, set `SITE_ACCESS_CODE` for
  **Preview** as well (a code of 16+ characters locks any environment).
- Make the code with a generator, never a word: `openssl rand -base64 24`, or the PowerShell recipe in C1.
  The lock has no attempt limit, so its strength is the code's length and randomness.
- While the lock is on, the future phone apps cannot reach Production (they sign in with a
  different header). That is intended until launch.
- `pnpm db:seed` from a computer refuses any database that is not on that computer; it needs
  `ALLOW_REMOTE_DEMO_SEED=1` said out loud, and Production refuses regardless (D-0054).

**At launch only** (a decision for you and the lawyer, not a routine step): set
`SITE_ACCESS_GATE=off` and `SITE_INDEXING=on` in Production and redeploy.

### D. Write the first support articles

Open `/admin/knowledge`, press **New article**, fill the fields, set **Public**, save, then press **Verify**. Only verified public articles are ever shown to customers.

### E. Rehearse all 24 migrations on a blank Neon branch (not Production)

Purpose: prove the migrations apply to a real, empty Neon database before Production exists. Nothing
here touches Production, and no data is involved. The button names below are from memory of Neon's and
Vercel's pages and may differ slightly; if one is missing, stop and send a screenshot.

**1. A Neon database that is not Production** (skip if you already made it).
Vercel > the project > **Storage** > **Create Database** > **Neon** > region **Europe (Frankfurt)** >
plan **Free** > name it `bridgeknowledge-nonprod` > **Create**. When it asks which environments to
connect, tick **Preview** and **Development**, and **leave Production unticked**. **Connect**.

**2. A blank branch to rehearse on.**
Storage > click that database > **Open in Neon**. In Neon: **Branches** > **New branch** > name
`rehearsal-blank`, parent `main` (a new project's `main` is empty) > **Create**.

**3. Copy the connection string, without pooling.**
On that branch click **Connect**: branch `rehearsal-blank`, the default database and role, turn
**Connection pooling OFF**, copy the string that starts with `postgresql://`. Do not paste it into a chat.

**4. Give it to Claude through the environment, not the chat.**
claude.ai/code > in this session's title bar open the cloud environment menu > **Edit**.

- Add an environment variable named `NEON_REHEARSAL_URL` with that string as its value (under
  "Network secrets" if your screen offers it). **Save**.
- **Network access**: choose **Limited** and add the allowed domain `*.neon.tech`, with
  "Allow package managers" left ticked. **Save**.
- Variables are read only by a **new** session: start a new session on this repository and say
  "Run the Neon rehearsal from docs/PRODUCTION_READINESS.md section E on claude/integration-v1".

**5. What Claude then does** (it never prints the string): apply all 24 migrations to
`rehearsal-blank`; check the migration table holds 24 rows and `pnpm db:generate` finds no drift; run the
production build step against a second blank branch with production settings to show it loads no
schools; run a few read queries. It reports the real output, including any failure.

**6. Afterwards.** Neon > Branches > `rehearsal-blank` > **Delete**; then remove `NEON_REHEARSAL_URL`
and the `*.neon.tech` entry from the environment.

## Before real users

Seed data replaced; at least ten verified articles; monitoring; a tested backup restore; privacy notice and consent; retention rules; a person watching `/admin/support` daily; legal review done.
