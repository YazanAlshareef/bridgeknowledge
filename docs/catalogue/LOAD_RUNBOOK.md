# Catalogue load runbook (for the owner)

Replaces the 20 invented demo schools with real ones. Nothing here loads anything by itself.
**A Production load needs the owner's exact words: `APPROVE CATALOGUE LOAD`.** Without them, stop.

Read first: `docs/DECISIONS.md` D-0064. The importer is `pnpm db:import-catalogue`; it is a **dry run unless `--apply`
is given**.

## What a dry run really is (read this)

A dry run is not a read-only check. It executes every write inside one transaction and then **rolls back**, so the
database's own constraints are exercised. That means it **needs write permissions and takes locks while it runs**.
Therefore:

- the dry run is run **first, on the Neon BACKUP BRANCH** (a copy of Production), never on Production;
- the tool **refuses a dry run on the live database**;
- only after the dry run has been read and approved is `--apply` run on Production.

## Rules the tool enforces

- A local database (`localhost`, `127.0.0.1`, `::1`) needs no ceremony.
- **Any other host** (the backup branch included) needs all of: `--allow-remote-host`, the environment variable
  `CATALOGUE_IMPORT_ALLOW_REMOTE=1`, `CATALOGUE_PRODUCTION_HOST` naming the live host (host only), **and**
  `--approval "APPROVE CATALOGUE LOAD"` (exact words; near-misses such as lower case or a trailing full stop are refused).
- `--archive-demo` is refused unless the same run also has `--publish` and the file has at least `--min-published`
  ready rows (default 10). A file with no ready rows is refused.
- ELS, ILAC, Bellerbys and Embassy are never loaded (by slug, by name or by website host), whatever the file says.
- It never prints a password.

## How to run it: on Vercel (the owner's steps)

The load runs **inside the Vercel Production deploy**, which already holds the live database address. **No database
secret is ever put into GitHub.** You ask for the load by setting two Vercel variables, redeploy once, and delete the
variables. Why this route and what it gives up: `docs/DECISIONS.md` D-0067.

**What the two variables are.** `CATALOGUE_LOAD_APPROVAL` is your exact words. `CATALOGUE_LOAD_SHA256` is the
fingerprint of the data file in the deployed commit, which the builder pastes to you in chat: it makes sure the file that
loads is the file that was reviewed. If either is missing or wrong, the deploy **skips** the load, prints one line
saying why, and carries on as normal. A skip never breaks a deploy.

**What it does when both are right.** After the normal migrations, in one all-or-nothing step: it loads the real schools,
publishes them, archives the 20 invented demo schools (nothing is deleted), then reads the result back and checks it. It
never runs on a Preview or Development deploy, and never touches a dry run on the live database (there is none on this
route; the rehearsals were done on scratch databases).

### Before you start

1. The pull request with this change is merged and the latest **Production** deployment shows **Ready**.
2. In Neon the backup branch (`before-catalogue-1106`) exists. It is your way back (see "6. Rollback").
3. The builder has sent you, in chat, the exact words and the 64-character fingerprint (sha256).

### A. Start the load (about five minutes)

1. Open **Vercel**, then your project, then **Settings**, then **Environment Variables**.
2. Choose **Add**. **Key:** `CATALOGUE_LOAD_APPROVAL`. **Value:** `APPROVE CATALOGUE LOAD` (same capitals, nothing before or
   after). Under **Environments** tick **Production only**: untick Preview and Development. Choose **Save**.
3. Choose **Add** again. **Key:** `CATALOGUE_LOAD_SHA256`. **Value:** the 64 characters from the builder's message. Compare
   them character by character. **Production only** again. **Save**.
4. Go to **Deployments**. Find the latest deployment marked **Production**. Choose its **...** menu, then **Redeploy**,
   then confirm. (You do not need to change any option in the dialog.)
5. Watch it until it says **Ready**. If it says **Error**: your site is still on the last working version, and the data
   step is all-or-nothing, so nothing half-loaded. Send the builder the last 30 lines of the build log (it contains no
   passwords or addresses).
6. **When it is Ready, delete both variables:** **Settings**, **Environment Variables**, the **...** menu next to each,
   **Remove**. If they stay, every later deploy tries again (harmless: it would print "Changes: (none)"), but they should
   not stay.

### B. Read what it did

Open **Deployments**, choose the Production deployment, then **Build Logs** (the log of the build). Use the search box
and type `catalogue load`. You should see, in this order:

- `catalogue load starting (one transaction: all or nothing)`
- `MODE: APPLIED`, then a `Changes:` list: `CREATE school ... (published)` lines for the new schools, and 20
  `ARCHIVE demo school ...` lines.
- A `Totals` table, `Demo archived: 20 schools`, `Skipped (...)` rows with reasons (schools that are not ready or are on the
  never-load list), and `Warnings (...)`.
- The post-check: `Published schools: 19`, `Archived schools: 20`, `Demo schools still published: 0`, and finally
  `Post-check clean: no violations.`

If instead you see `catalogue load skipped (...)`, the reason is in the brackets: for example the words are not exact, the
fingerprint is missing, or it does not match the data file in this deploy. Fix the variable and redeploy.

On a second deploy while the variables are still set, you should see `Changes:` followed by `(none)`.

The builder can also check the result without a login: `/api/v1/health` shows `catalogue.publishedSchools` and
`catalogue.archivedSchools` (whole numbers only).

### What makes the deploy FAIL (and what that means)

- The importer cannot finish (a bad file, fewer than 10 ready schools, a database error): the build fails, the data step
  is rolled back, the last working site stays live. Nothing changed.
- The post-check finds a problem **after** the data was saved: the build fails loudly with "the data is already live". Go
  to "6. Rollback". Do not redeploy first.

## 0. Before anything

- The pull request that adds migration 0024 and the importer is merged, and its reviewer was a fresh session.
- `data/catalogue/schools.merged.json` is the file a reviewer has read and signed off.
- Migrations 0024 and 0025 have been applied to **Preview** first (never Production first); they only add things.

## 1. Apply migrations 0024 AND 0025 to Production first

Both only add columns and tables (nothing is dropped, renamed or tightened), so they are safe on the populated database.
Apply them by the normal deployment procedure and confirm both are recorded (`0024_catalogue_provenance` and
`0025_enrolment_fee_published`). **Do this before the backup**, so the backup branch is a copy that already has the new
tables and the dry run in step 3 tests the real schema.

## 2. Back up (Neon backup branch)

After step 1, in the Neon console, make a branch of the Production database named `before-catalogue-<date>`. Write down its
connection host (host only). **Do not continue until the branch exists.** This is the rollback.

## 3. Dry run, on the BACKUP BRANCH only

**Developers and reviewers only; owners do not run this.** The Vercel route (see "How to run it") has no dry run on the
live database, so the dry run is done beforehand on a scratch Postgres or on the Neon backup branch with these lines:

```bash
export DATABASE_URL="<connection string of the BACKUP BRANCH>"
export CATALOGUE_IMPORT_ALLOW_REMOTE=1
export CATALOGUE_PRODUCTION_HOST="<host only of the LIVE database>"
pnpm db:import-catalogue --file data/catalogue/schools.merged.json \
  --publish --archive-demo --allow-remote-host --approval "APPROVE CATALOGUE LOAD"
```

Read the output. It prints `MODE: DRY-RUN (nothing was written)`, every `CREATE` / `UPDATE` / `ARCHIVE` line, totals,
skipped rows with reasons, schools from an earlier import that the file no longer lists (left untouched), and warnings
(inferred currencies and units, missing enrolment fees, accommodation with no price). Countries the database lacks
appear as `CREATE country xx`; an existing country is never renamed or changed, and a school whose country is neither
in the database nor in the file's `countries` block stops the run before any write. Expect: new schools
`CREATE ... (published)`, 20 `ARCHIVE demo school` lines on a database that holds the demo schools (0 on one that never
loaded them), and **no** deletes of any kind. If anything surprises you, stop.

## 4. Check on the backup branch (optional but recommended)

Run the same command with `--apply` added, then run it a second time: it must print `Changes: (none)` (idempotent).
Point a Preview at the branch and check:

- `/api/v1/schools` lists the real schools and none of the 20 demo schools.
- A school page shows its checked date, source, accreditation kinds (a registration number is not "accredited"), a
  price ladder as "From X to Y / week", and the label "public information, not a partner".
- Applications and shortlists that referenced a demo school still exist (a saved demo school shows "No longer listed").

## 5. Production (only after the owner's exact words)

The owner starts this by setting the two Vercel variables (see "How to run it"); the Production deploy then does the
equivalent of the one command below. The lines are shown for developers only; **owners do not run them**:

```bash
export CATALOGUE_IMPORT_ALLOW_REMOTE=1
export CATALOGUE_PRODUCTION_HOST="<host only of the LIVE database>"
pnpm db:import-catalogue --file data/catalogue/schools.merged.json \
  --apply --publish --archive-demo --allow-remote-host --approval "APPROVE CATALOGUE LOAD"
```

Do not run a dry run on the live database; the tool refuses it. The dry run was step 3.

## 6. Rollback

**A red run after `apply-on-production` means the data is already live.** The importer committed before the post-check
ran. Read the post-check's list of violations, then choose the smallest undo below. Do not redeploy first.

- **Just hide the new schools (prefer this):** set their `status` to `archived`. Nothing is deleted by the importer, so
  this is reversible and keeps everything written since the backup.
- **Whole load (last resort):** restore from the Neon backup branch made in step 2 (reset the Production branch to it,
  or point the app at it). This **discards everything written to Production since the backup was cut** (applications,
  shortlists, sign-ups), so use it only if archiving cannot fix the problem.
- **Bring the demo schools back:** set their `status` (and their courses' and accommodation's) back to `published`.
  Archived rows stay in the database.
- Migration 0024 itself is additive and needs no rollback; unused columns do no harm.

## The GitHub Actions workflow is not the owner's route

`.github/workflows/catalogue-load.yml` (D-0066) is kept for now but **must not hold production secrets**: it is safe only
if its GitHub Environment has Required reviewers and a "main only" Deployment-branch rule, and those are not available on
this repository's plan (private repository, no Enterprise). Its first run on `main` failed closed with empty secrets and
touched nothing. **Do not add any database secret to GitHub.** Use the Vercel route above (D-0067).

## What this does not do

No images, no personal data, no emails, no network calls: it reads one local file and one database. It does not make
anyone a partner (`partner_status` stays `public_information`). A school that an earlier import created and a later
file omits is **left untouched** and named in the summary; a human decides. A promotion's end date is compared as a UTC
calendar date. Arabic wording needs a native read before it ships.
