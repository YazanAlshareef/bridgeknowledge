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
connection host (host only). **Do not continue until the branch exists.** This is the rollback, and it is where the
dry run happens.

## 3. Dry run, on the BACKUP BRANCH only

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

The owner writes, in these words: **`APPROVE CATALOGUE LOAD`**. Then, with the Production `DATABASE_URL`, ONE command:

```bash
export CATALOGUE_IMPORT_ALLOW_REMOTE=1
export CATALOGUE_PRODUCTION_HOST="<host only of the LIVE database>"
pnpm db:import-catalogue --file data/catalogue/schools.merged.json \
  --apply --publish --archive-demo --allow-remote-host --approval "APPROVE CATALOGUE LOAD"
```

Do not run a dry run here; the tool refuses it. The dry run was step 2.

## 6. Rollback

- **Whole load:** restore from the Neon backup branch made in step 1 (reset the Production branch to it, or point the
  app at it). This is the only full undo.
- **Just hide the new schools:** set their `status` to `archived`. Nothing is deleted by the importer, so this is
  reversible.
- **Bring the demo schools back:** set their `status` (and their courses' and accommodation's) back to `published`.
  Archived rows stay in the database.
- Migration 0024 itself is additive and needs no rollback; unused columns do no harm.

## What this does not do

No images, no personal data, no emails, no network calls: it reads one local file and one database. It does not make
anyone a partner (`partner_status` stays `public_information`). A school that an earlier import created and a later
file omits is **left untouched** and named in the summary; a human decides. A promotion's end date is compared as a UTC
calendar date. Arabic wording needs a native read before it ships.
