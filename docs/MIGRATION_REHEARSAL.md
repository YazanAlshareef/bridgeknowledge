# Migration rehearsal: 0017-0023 on a copy of the real database

Why: the live database is at migration **0016**. Building the integration branch (#42) as Production would apply
**0017-0023** to it automatically. This tries exactly that on a **Neon branch** (a private copy) first. Nothing here
touches the real database.

Status labels used below: VERIFIED = a command was run and its output read; REPORTED = someone said it;
UNVERIFIED = nobody has looked.

## What the script does (`pnpm db:rehearse`, `scripts/rehearse-migrations.ts`)

1. **Refuses** unless `REHEARSAL_DATABASE_URL` is set, is a Neon (`*.neon.tech`) or local address, and is **not the same
   endpoint** as `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_URL`, `POSTGRES_URL_NON_POOLING` or
   `REHEARSAL_PRODUCTION_HOST` when any of them is set in the same environment (pooled and direct hosts count as one).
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
