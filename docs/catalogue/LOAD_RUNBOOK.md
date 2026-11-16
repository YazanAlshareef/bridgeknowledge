# Catalogue load runbook (for the owner)

Replaces the 20 invented demo schools with real ones. Nothing here loads anything by itself.
**A Production load needs the owner's exact words: `APPROVE CATALOGUE LOAD`.** Without them, stop.

**Status (10 Nov 2026):** the first load ran on Production on 2026-11-10 (REPORTED by the prompt writer: file sha256
`967cfdce2d0f96b2b3f9676ef41c8835db2900405e0508dd6c1d88cb2dcc93cb` at `main` `b81cf9b`; Published 42, Archived 20, demo
schools still published 0, post-check clean). This runbook is now mainly for the **next** load: see "The next load, short
path" below.

**Status (11 Nov 2026):** the second load ran on Production on 2026-11-11 (REPORTED by the prompt writer, from the owner:
file sha256 `ac7e1f4cb36176a5ced73200a44d6d77ef0b3c1440bed3e8c3004de35b9c2f6b` at `main` `1f52aec`, PR #53; `MODE:
APPLIED`, post-check clean, 42 published, 20 archived, 0 draft or demo; both variables deleted). The fingerprint is VERIFIED
from the git blob. A redeploy of that file now skips. Nothing is waiting to be loaded; the next load needs new reviewed
data and a new fingerprint.

**Status (16 Nov 2026):** the third load ran on Production (REPORTED by the prompt writer: file sha256
`f52c9d7f4cb9f669817088a11d4503f4d2013e8bc63015917c402fa4a06f52d7` at `main` `ec6a049` / `90f0abc`, PR #59; `MODE: APPLIED`, 7 new schools created and published, 49 published, 81 UPDATE
lines, 1 ARCHIVE (the Cork summer apartment), 0 demo schools archived, post-check clean, load variables deleted). The
fingerprint is VERIFIED from the git blob at both commits. A redeploy of that file now skips. Nothing is waiting to be
loaded. The data file's header `status` still reads `LOADED_2026-11-10_42...`; it records what the first load was and was
left unchanged on purpose.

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

**It is one-shot.** The first time it loads a given file, it writes down that file's fingerprint in the same
all-or-nothing step as the data. A later deploy that finds the fingerprint already written does nothing and prints
`catalogue load skipped (this exact file is already loaded)`. So a variable left behind **cannot** publish schools
again, overwrite anything an administrator edited, or undo a rollback. You should still delete both variables as soon as
the build finishes (step 6), because a _changed_ data file has a new fingerprint and would load again.

**Approving a NEW fingerprint re-applies the WHOLE file.** Every school, course and accommodation row the file lists is
set back to `published`, any field that differs from the file is overwritten (including edits an administrator made
since), and the demo schools are archived again. So a school you archived yourself is **republished** if a later
reviewed file still lists it. Going back to an _earlier_ fingerprint that was already loaded (A, then B, then A again) is
skipped as already loaded: it does not undo B.

**What it does when both are right.** After the normal migrations, in one all-or-nothing step: it loads the real schools,
publishes them, archives the 20 invented demo schools (nothing is deleted), then reads the result back and checks it. It
never runs on a Preview or Development deploy, and never touches a dry run on the live database (there is none on this
route; the rehearsals were done on scratch databases).

### Before you start

1. The pull request with this change is merged and the latest **Production** deployment shows **Ready**.
2. In Neon the backup branch (`before-catalogue-1106`) exists. It is your way back (see "6. Rollback").
3. The builder has sent you, in chat, the exact words and the 64-character fingerprint (sha256).
4. Vercel has the **direct** (not pooled) database address for Production: the Neon integration sets it as
   `DATABASE_URL_UNPOOLED`. If the build waits ten minutes and then says "Another deploy has held the setup lock for too
   long", that is what is wrong (a pooled address leaves the lock behind). Tell the builder; do not keep redeploying.

### A. Start the load (about five minutes)

1. Open **Vercel**, then your project, then **Settings**, then **Environment Variables**.
2. Choose **Add**. **Key:** `CATALOGUE_LOAD_APPROVAL`. **Value:** `APPROVE CATALOGUE LOAD` (same capitals, nothing before or
   after). Under **Environments** tick **Production only**: untick Preview and Development. Choose **Save**.
3. Choose **Add** again. **Key:** `CATALOGUE_LOAD_SHA256`. **Value:** the 64 characters from the builder's message (the
   builder computes them from the exact commit that will be deployed). Compare them character by character.
   **Production only** again. **Save**.
4. Go to **Deployments**. Find the latest deployment marked **Production**. Choose its **...** menu, then **Redeploy**,
   then confirm. (You do not need to change any option in the dialog.)
5. Watch it until it finishes. Then **open the build log** (Deployments, the deployment, **Build Logs**).
   - **If it says "the data is already live"**: go to "6. Rollback" and **do not redeploy**.
   - **Otherwise nothing changed.** If the deployment says **Error**, your site is still on the last working version and
     the data step is all-or-nothing, so nothing was half-loaded: send the builder the last 30 lines of the log (it
     contains no passwords or addresses).
   - If it says **Canceled**, do not redeploy yet: ask the builder to check `/api/v1/health` (the `catalogue` counts) and
     the build log first, because a cancel can land after the data was saved.
6. **As soon as the build has finished, whatever the result, and before any rollback step, delete both variables:**
   **Settings**, **Environment Variables**, the **...** menu next to each, **Remove**. (A variable left behind is not
   dangerous for the same file, see "It is one-shot" above, but a changed file would load again, and a rollback should
   not be done with the variables still there.)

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

On a later deploy while the variables are still set, you should see
`catalogue load skipped (this exact file is already loaded)` followed by the read-only post-check printed as lines that
start with `warning:`. Those are only information: they never fail the build, but read them. A `warning: VIOLATION: ...`
means something no longer matches the loaded file (for example a school was archived), which is yours to decide.

The builder can also check the result without a login: `/api/v1/health` shows `catalogue.publishedSchools` and
`catalogue.archivedSchools` (whole numbers only).

### What makes the deploy FAIL (and what that means)

- The importer cannot finish (a bad file, fewer than 10 ready schools, a database error): the build fails, the data step
  is rolled back and nothing is written down as loaded, the last working site stays live. Nothing changed. Fix the cause
  and redeploy.
- The post-check finds a problem **after** the data was saved: the build fails loudly with "the data is already live". Go
  to "6. Rollback". Do not redeploy first.
- Two production builds at once take turns (one waits for the other); the second one finds the written-down fingerprint
  and skips.

**For the builder.** Compute the fingerprint from the git blob of the commit that will be deployed, not from a working
copy: `git show <commit>:data/catalogue/schools.merged.json | sha256sum`. The reviewed value is in D-0067. **Never run
`vercel build --prod` (or any production build) on a laptop while the two variables exist**: it would load into the live
database from there.

### The next load (short path)

For when there is new, reviewed data. Five steps; the tap-by-tap detail is in A above.

1. **Merge the reviewed data into `main`** by a normal pull request (the file is `data/catalogue/schools.merged.json`).
   Wait until the Production deployment of that merge is **Ready**. It will say `catalogue load skipped (not requested)`:
   that is correct, nothing is loaded yet.
2. **The builder computes the fingerprint from the git blob** of the commit that is deployed, not from a working copy:
   `git show <commit>:data/catalogue/schools.merged.json | sha256sum`. It is sent to the owner in chat, with the exact
   words. (It changes whenever the data file changes.)
3. **Owner: add the two Production-only variables** `CATALOGUE_LOAD_APPROVAL` and `CATALOGUE_LOAD_SHA256` (A, steps 2 and 3),
   then **Redeploy** the latest Production deployment (A, step 4).
4. **Read the build log** (A, step 5 and B): `catalogue load starting`, `MODE: APPLIED`, `Post-check clean`. "The data is
   already live" means Rollback (section 6), no redeploy.
5. **Delete both variables as soon as the build has finished, whatever the result** (A, step 6).

Before step 3, remember what a new fingerprint does: it **re-applies the whole file**. Everything the file lists is set back
to `published`, fields that differ are overwritten (including edits an administrator made since), and a school you archived
by hand is republished if the file still lists it. Tell the builder about any change made by hand first. The same file
twice is skipped (it is one-shot).

**The `status` field in the data file is informational.** The header of `data/catalogue/schools.merged.json` has a
`"status"` line (today it still says `MERGED_NOT_LOADED`). The loader reads it but never uses it (VERIFIED in
`src/server/domain/catalogue-import.ts`): it is **not part of the gate**. What decides what loads is each row's own
`loadStatus` (only `ready` rows load), the exact words, and the fingerprint. Editing that line still changes the file's
fingerprint, like any other edit, so change it only together with a real data change and compute a new fingerprint.

**The 1 January 2027 re-read.** Rows stored from a 2026 price list must be read again on or after 1 January 2027, because a
school that publishes a 2027 list changes the price. The list of those rows is `docs/catalogue/NEXT_BATCH.md`, section D
("Re-read on 1 January 2027"). That re-read is research work that ends in a new reviewed data file and then this short path.

## 0. Before anything

- The pull request that adds migration 0024 and the importer is merged, and its reviewer was a fresh session.
- `data/catalogue/schools.merged.json` is the file a reviewer has read and signed off.
- Migrations 0024 and 0025 have been applied to **Preview** first (never Production first); they only add things.

## 1. Apply migrations 0024 AND 0025 to Production first

Both only add columns and tables (nothing is dropped, renamed or tightened), so they are safe on the populated database.
Apply them by the normal deployment procedure and confirm both are recorded (`0024_catalogue_provenance` and
`0025_enrolment_fee_published`). **Do this before the backup**, so the backup branch is a copy that already has the new
tables and the dry run in step 3 tests the real schema. Migration 0026 (the small `catalogue_loads` table that makes the
load one-shot) is applied by the same Production deploy that loads, just before the load.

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

First, **delete both Vercel variables** (step 6 of "A. Start the load") if they are still there. Then find your case:

- **The build said "the data is already live"** (or the site shows wrong schools after a Ready deploy). The load committed
  before the check ran. Do not redeploy. Read the post-check's list of problems in the build log, then choose the
  smallest undo below.
- **The build said Error with no such sentence.** Nothing changed: the data step is all-or-nothing and nothing is written
  down as loaded. Fix the cause and redeploy.
- **The build said Canceled.** It may have been cancelled before or after the data was saved. Before you redeploy, ask the
  builder to check `/api/v1/health` (`catalogue.publishedSchools` and `archivedSchools`) and the build log. If the new
  schools are there, the load is done and a redeploy would only skip it; if not, redeploy.

The undos, smallest first:

- **Just hide the new schools (prefer this):** set their `status` to `archived`. Nothing is deleted by the importer, so
  this is reversible and keeps everything written since the backup. A redeploy with the same file will **not** undo it
  (the load is one-shot), but delete the variables first anyway.
- **Whole load (last resort):** restore from the Neon backup branch (`before-catalogue-1106`; reset the Production branch
  to it, or point the app at it). This **discards everything written to Production since the backup was cut**
  (applications, shortlists, sign-ups), so use it only if archiving cannot fix the problem. The restore also removes the
  written-down fingerprint, so the same file could load again if the variables were still set: delete them first.
- **Bring the demo schools back:** set their `status` (and their courses' and accommodation's) back to `published`.
  Archived rows stay in the database.
- Migrations 0024 to 0026 only add things and need no rollback; unused columns and tables do no harm.

## The GitHub Actions route is gone

An earlier design ran the load as a GitHub Actions workflow (D-0066). It needed a protected GitHub Environment that this
repository's plan does not offer, so it has been **removed** (D-0067). **Do not add any database secret to GitHub.** The
empty `catalogue-load` Environment the owner created in GitHub (Settings, Environments) is harmless now that the workflow
is gone; you may delete it.

## What this does not do

No images, no personal data, no emails, no network calls: it reads one local file and one database. It does not make
anyone a partner (`partner_status` stays `public_information`). A school that an earlier import created and a later
file omits is **left untouched** and named in the summary; a human decides. A promotion's end date is compared as a UTC
calendar date. Arabic wording needs a native read before it ships.

## The `priceVariesBySeason` flag (developers and the data chat)

`priceVariesBySeason: true` on a course or accommodation row forces the price basis to `estimate`: the quote is indicative and the card shows "(estimate)". `estimate` therefore has two meanings, an inferred currency or unit and a price that varies by season, and the database cannot tell them apart.
