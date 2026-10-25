# Migration rehearsal: 0017-0023 on a copy of the real database

Why: the live database is at migration **0016**. Building the integration branch (#42) as Production would apply
**0017-0023** to it automatically. This tries exactly that on a **Neon branch** (a private copy) first. Nothing here
touches the real database.

Status labels used below: VERIFIED = a command was run and its output read; REPORTED = someone said it;
UNVERIFIED = nobody has looked.

## What the script does (`pnpm db:rehearse`, `scripts/rehearse-migrations.ts`)

1. **Refuses** unless `REHEARSAL_DATABASE_URL` is set, is a Neon (`*.neon.tech`) or local address, and is **not the same
   endpoint** as `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_URL` or `POSTGRES_URL_NON_POOLING` when any of them is
   set in the same environment (pooled and direct hosts count as one). **For any Neon host it also refuses unless
   `REHEARSAL_PRODUCTION_HOST` is set** (fail closed): the live database is also at exactly migrations 0000-0016, and in
   GitHub Actions there is no `DATABASE_URL` to compare with, so only the named live host tells the copy from the real
   thing. It accepts only a host (no user, password, scheme or path), and refuses if the rehearsal host is that endpoint
   (pooled and direct count as one). This check runs before any connection is opened. A local database needs no such name.
2. **Refuses** unless the branch's migration history is exactly the first part of this code's history (a copy of the real
   database at 0016) and the first migration to apply is 0017. An empty database, a different history, or one that is
   already migrated stops it.
3. Prints the **migration journal before** and **after**, and the **row count of every table before and after**.
4. Applies the pending migrations (0017-0023) **in one transaction**: if one fails, none of them stays.
5. Runs the **smoke checks**: the database answers; all 24 migrations are recorded; no existing table lost or gained
   rows; the new tables exist; the 13 rule triggers exist (append-only histories, task and hierarchy guards);
   running the migrator again changes nothing; the catalogue is still readable.
6. **Never prints the connection string, user or password.** It shows only a masked host (`ep-bran…1.aws.neon.tech`)
   to compare with Neon's page. An error text is scrubbed of the address, user, password and host before it is printed.

## Steps for the owner (about 10 minutes, no commands)

1. **Neon** (console.neon.tech) > your project > **Branches** > **Create branch**. Parent: the main (production) branch.
   Name: `rehearsal-0017-0023`. Create it.
2. On that branch click **Connect**. Choose the branch you just made, the database `neondb`, and **turn pooling OFF**
   (the "Direct connection" string). Copy the string. **Put it in your password manager first.** Never paste it in chat.
3. Open the **cloud environment's settings** in the Claude app (the environment menu in the session's title bar >
   **Edit**): add an environment variable `REHEARSAL_DATABASE_URL` with that string; and under **Network access** allow the
   Neon host (`*.neon.tech`, or the branch's own `ep-...neon.tech` host). Save.
4. **Start a NEW session.** A session started before the change does not have the variable.
5. Tell the session: "run the migration rehearsal". It checks the variable exists without printing it, then runs
   `pnpm db:rehearse` and reports the output.
6. After the result is read, **delete the branch** in Neon (Branches > the branch > Delete) and remove
   `REHEARSAL_DATABASE_URL` from the environment's settings.

## Running it in GitHub Actions (the route that works)

The Claude sandbox carries HTTPS only. A first attempt from a session reached the guard (the variable was set and
accepted, the host resolved) and then the connection to the Neon database timed out (UNVERIFIED reason: no raw Postgres
connections through the proxy). GitHub Actions has normal networking, so the same script runs there:
`.github/workflows/migration-rehearsal.yml` on the branch `claude/migration-rehearsal`.

What it does and does not do:

- Runs `pnpm db:rehearse` with `permissions: contents: read`, a 15 minute limit, pinned actions as in `ci.yml`, no
  artifacts, no other network calls than the install and the database.
- Runs only for the repository `YazanAlshareef/bridgeknowledge` on the branch `claude/migration-rehearsal`.
- The database settings it uses are the secret `REHEARSAL_DATABASE_URL` and the **required** repository variable
  `REHEARSAL_PRODUCTION_HOST` (not a secret: only the HOST of the live database). Without the variable the run is refused
  (`REFUSED-BY-GUARD`, exit 2) before any connection. It also refuses a branch that is not exactly migrations 0000-0016,
  so a second run after a success is refused by design.
- The job summary shows: the verdict (`PASS`, `REFUSED-BY-GUARD`, `FAILED`, `not-run`), the guard's message, the journal
  before and after, the row counts before and after, the 7 smoke checks. If the log ever contained something that looks
  like a connection string, the summary withholds it.

**Which trigger the owner uses.** The "Run workflow" button (`workflow_dispatch`) only appears for workflows that exist
on the default branch (`main`); this file does not, so you cannot use that button. The workflow starts when the workflow
file or the rehearsal scripts change on the branch: **tell the session the secret is added and it will push the one-line
change that starts the run.** Afterwards, "Re-run all jobs" on that run in the Actions tab also works.

Click by click:

1. In Neon, with the rehearsal branch selected, **Connect**, **direct** (pooling off) string, copy it. Password manager first.
2. GitHub > the repository **bridgeknowledge** > **Settings** > **Secrets and variables** > **Actions** > **New repository
   secret**. Name: `REHEARSAL_DATABASE_URL`. Secret: paste the string. **Add secret**. (Never paste it in a chat.)
3. Same page, the **Variables** tab > **New repository variable**. Name: `REHEARSAL_PRODUCTION_HOST`. Value: **only the host
   part** of the LIVE database's connection string (the part after the `@` and before the next `/`, like
   `ep-something-123456.eu-central-1.aws.neon.tech`; pooled or direct, either works). It is not a secret, but never type a
   user name or password there: the guard refuses a value that has one.
4. Tell the session: "the rehearsal secret and variable are added". It pushes the change that starts the workflow and
   reads the result.
5. **Actions** tab > **Migration rehearsal** > the newest run > the summary at the bottom of the run page. Read the verdict.
6. When the result is read, **delete all of these**: the GitHub secret `REHEARSAL_DATABASE_URL` and the variable
   `REHEARSAL_PRODUCTION_HOST` (Settings > Secrets and variables > Actions > the three dots > **Delete**), the
   `REHEARSAL_DATABASE_URL` entry in the Claude cloud environment's settings, and the rehearsal branch in Neon.

Stronger, optional: create a GitHub **Environment** called `rehearsal` with you as a required reviewer and move the secret
there, so a run waits for your click. It needs one change to the workflow (`environment: rehearsal`); not done unless you ask.

**Two cautions.**

- Anyone who can push to `claude/migration-rehearsal` can change the workflow and read the secret while it exists, so keep
  the secret there only for the time of the run.
- A Neon branch inherits its parent's database roles, so the user name and password in the rehearsal branch's connection
  string may also work against the **live** endpoint (UNVERIFIED: check Neon's documentation for roles on branches). Treat
  the secret as a credential for the live database. Before any real user data exists, **rotate that role's password in
  Neon and update it in Vercel**, in addition to deleting the copies above.

## Reading the result

- `RESULT: PASS` with every smoke check `PASS`: 0017-0023 apply cleanly to a copy of the real database.
- Anything `FAIL`, or a line starting `Refusing`: stop, tell the session the exact text. Do not retry blindly.
- "Refusing ... same endpoint as DATABASE_URL" means the string you put in `REHEARSAL_DATABASE_URL` is the **real**
  database's. Make a new branch and use ITS string.
- A PASS on a copy proves the migrations apply to the data as it was when the branch was made. It does not prove
  anything about the running site, a real authenticator app, or data added after the branch was made.

## Rollback note (read before any Production deploy of #42)

- **A migration that fails** (the build log of a Production deploy shows `[prepare-database] Failed`): the migrator runs
  them in one transaction, so none of 0017-0023 stays. The build stops, Vercel keeps the **last working Production
  deployment** live, and nothing new is shown. Fix, then redeploy.
- **Vercel instant rollback** (Deployments > the last good Production deployment > the **...** menu > **Instant
  Rollback**) swaps the **code** back in seconds. It does **not** undo the database.
- **After 0017-0023 have succeeded, the database is forward-only.** Old code (#30) keeps working on the new schema because
  the new tables are additive and ignored by it; one trigger, `users_role_change_revokes_sessions`, also ends a user's
  sessions when their role changes, which old code does not expect but which is harmless to it. Removing the new tables
  needs a deliberate database action and the owner's written approval.
- **To get the database itself back** use Neon's own history/restore for the main branch (the restore window depends on
  the plan: UNVERIFIED which window this project has; check it in Neon before relying on it) or the branch made before
  the deploy.
- Safest order: make a fresh Neon branch of Production **right before** the real deploy and keep it until the site has
  been used for a day, then delete it.

## Shared database warning

Preview and Development currently share the Neon database that Production used. Do **not** point a Preview of #42 at
the real database and migrate it "to see": that changes the database the live site reads. Give Preview its own Neon
branch first.

## What I could and could not verify

- VERIFIED (local, not CI): the script on a scratch local Postgres taken to migration 0016 with the demo catalogue:
  24 of 24 recorded, all smoke checks PASS, the refusal when the address equals `DATABASE_URL`, no password in a failed
  connection's message. The guard's unit tests (11) pass.
- UNVERIFIED: any run against Neon. The first one happens in a new session with the real variable.
