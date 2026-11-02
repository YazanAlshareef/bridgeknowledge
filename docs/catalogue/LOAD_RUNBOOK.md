# Catalogue load runbook (for the owner)

Replaces the 20 invented demo schools with real ones. Nothing here loads anything by itself.
**A Production load needs the owner's exact words: `APPROVE CATALOGUE LOAD`.** Without them, stop.

Read first: `docs/DECISIONS.md` D-0064. The importer is `pnpm db:import-catalogue`; it is a **dry run unless `--apply`
is given**.

## 0. Before anything

- The pull request that adds migration 0024 and the importer is merged, and its reviewer was a fresh session.
- `data/catalogue/schools.merged.json` is the file a reviewer has read and signed off. Only rows with
  `loadStatus: "ready"` load; ELS never loads.
- The migration has been applied to **Preview** first (Preview database, never Production first). 0024 only adds
  things, so it is safe on a populated table.

## 1. Back up (Neon backup branch)

In the Neon console, make a branch of the Production database named `before-catalogue-<date>`. Write down its
connection host (host only). **Do not continue until the branch exists.** This is the rollback.

## 2. Dry run on the backup branch, then on Preview

Point `DATABASE_URL` at the backup branch (or Preview). The tool refuses a non-local host unless you say so out loud:

```bash
export DATABASE_URL="<connection string of the BACKUP BRANCH>"
export CATALOGUE_IMPORT_ALLOW_REMOTE=1
export CATALOGUE_PRODUCTION_HOST="<host only of the LIVE database>"
pnpm db:import-catalogue --file data/catalogue/schools.merged.json --archive-demo --allow-remote-host
```

Read the output. It prints `MODE: DRY-RUN (nothing was written)`, every `CREATE` / `UPDATE` / `ARCHIVE` line, totals,
skipped rows with reasons, and warnings (inferred currencies and units, missing enrolment fees, accommodation with no
price). Expect: new schools `CREATE ... (draft)`, 20 `ARCHIVE demo school` lines on a database that holds the demo
schools (0 on one that never loaded them), and **no** `REMOVE school` or deletes of any kind. If anything surprises
you, stop.

**Countries.** If the file lists countries the database lacks (for example `sg`, `ph`, `za`), they appear as
`CREATE country xx`. An existing country is never renamed or changed. A ready school whose country is neither in the
database nor in the file's `countries` block stops the run with a clear error before any write.

## 3. Apply on the backup branch or Preview, and check

Add `--apply` (and `--publish` if the schools should be visible at once; without it they load as drafts):

```bash
pnpm db:import-catalogue --file data/catalogue/schools.merged.json --archive-demo --allow-remote-host --apply --publish
```

Run it a second time: it must print `Changes: (none)` (idempotent). Then check in the Preview site:

- `/api/v1/schools` lists the real schools and none of the 20 demo schools.
- A school page shows its checked date, source, accreditation kinds (a registration number is not "accredited"), and
  the label "public information, not a partner".
- Applications and shortlists that referenced a demo school still exist.

## 4. Production (only after the owner's exact words)

The owner writes, in these words: **`APPROVE CATALOGUE LOAD`**. Then, with the Production `DATABASE_URL`:

```bash
export CATALOGUE_IMPORT_ALLOW_REMOTE=1
export CATALOGUE_PRODUCTION_HOST="<host only of the LIVE database>"
pnpm db:import-catalogue --file data/catalogue/schools.merged.json --archive-demo --allow-remote-host \
  --approval "APPROVE CATALOGUE LOAD"           # dry run on Production first
pnpm db:import-catalogue ... --approval "APPROVE CATALOGUE LOAD" --apply --publish
```

The tool refuses the live host without that exact phrase, even for a dry run (near-misses such as lower case or a
trailing full stop are refused). It never prints a password.

## 5. Rollback

- **Whole load:** restore from the Neon backup branch made in step 1 (reset the Production branch to it, or point the
  app at it). This is the only full undo.
- **Just hide the new schools:** set their `status` to `archived`. Nothing is deleted by the importer, so this is
  reversible.
- **Bring the demo schools back:** set their `status` (and their courses' and accommodation's) back to `published`.
  Archived rows stay in the database.
- Migration 0024 itself is additive and needs no rollback; unused columns do no harm.

## What this does not do

No images, no personal data, no emails, no network calls: it reads one local file and one database. It does not make
anyone a partner (`partner_status` stays `public_information`). Arabic wording needs a native read before it ships.
