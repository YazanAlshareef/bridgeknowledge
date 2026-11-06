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

## How to run it: GitHub Actions (the owner's steps)

No sandbox can reach the database, so the load runs as a GitHub Actions workflow, **started by you, by hand**. It
runs the same commands as steps 3 to 5 below. The words in quotes are the labels GitHub shows today; GitHub may word
them a little differently. On an Android phone, open GitHub in the browser with **Desktop site** switched on: the
Environment settings are hard to reach in the mobile layout.

**What is the real gate.** The words `APPROVE CATALOGUE LOAD` are a typo guard, not a security control: anyone who can
start the workflow can type them. The real gate is the Environment `catalogue-load`: **Required reviewers (you) and
"main only"**. The workflow file can be edited on any branch, so the checks written in it protect nothing unless the
Environment itself refuses every branch but `main`. Main's branch protection (a reviewed pull request for every
change) is the root of trust: whoever can change `main` can change what runs with the secrets.

### A. One-off setup (about ten minutes)

1. **Check your GitHub plan first.** Open the repository, then **Settings**, then **Environments**. Environments with
   **Required reviewers** and **Deployment branches** need a plan that offers them; a private repository on a free plan
   may not. If you cannot set both rules in steps 3 and 4, **stop: do not add the production secret** and tell the
   builder.
2. **New environment**, named exactly `catalogue-load`, then **Configure environment**.
3. Tick **Required reviewers**, add yourself, and choose **Save protection rules**. Do **not** tick "Prevent self-review"
   while you are the only reviewer: you would be locked out of your own load.
4. Under **Deployment branches and tags**, choose **Selected branches and tags**, then **Add deployment branch or tag
   rule**, type `main`, and save. This is the lock that keeps any other branch away from the secrets. It must say
   `main` and nothing else.
5. Under **Environment secrets** (the Environment's, not the repository's), choose **Add environment secret**. Never
   paste any of these into a chat, an issue, a pull request or a file. Use the **direct** (not pooled) Neon connection
   string: in Neon's **Connect** dialog, switch **Connection pooling** off before you copy it.

   | Secret name                         | What to paste                                                                                                                                                  | When                                                            |
   | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
   | `CATALOGUE_BACKUP_DATABASE_URL`     | The full direct connection string of the **backup branch** (starts with `postgresql://`, includes the password)                                                | After the backup branch exists (step 2 of "Each load")          |
   | `CATALOGUE_PRODUCTION_HOST`         | **Only the host** of the live database, for example `ep-cool-name-123456.eu-central-1.aws.neon.tech`: no `postgresql://`, no user, no password, no `/database` | With the backup secret: every run uses it to tell the two apart |
   | `CATALOGUE_PRODUCTION_DATABASE_URL` | The full direct connection string of the **live** database                                                                                                     | **Only at the production step**, deleted right after it         |

   The host secret is not a credential, so it may stay in the Environment from the first run: every run uses it to prove
   the backup is not the live database. Only the production **URL** (which holds the password) is added at the
   production step and deleted right after it.

6. **Recommended: a dedicated limited database role** (about ten minutes, once). The owner role can do anything to the
   live database; this role can only change the ten catalogue tables, so a mistake or a leaked string does far less
   damage. Do this **before** you cut the backup branch, so the backup copy contains the role too.
   1. In Neon, open your project, then **SQL Editor**. Choose the **production** branch and your database.
   2. Paste this, change only the password (long, random; keep it in your password manager, never in a chat), and run it:

      ```sql
      create role catalogue_loader login password 'CHANGE-THIS-long-random-password';
      grant usage on schema public, drizzle to catalogue_loader;
      grant select on all tables in schema public to catalogue_loader;
      grant select on drizzle.__drizzle_migrations to catalogue_loader;
      grant insert, update, delete on countries, cities, schools, courses, course_price_tiers, course_intakes,
        accommodations, school_accreditations, school_faqs, school_sources to catalogue_loader;
      ```

   3. Create it with this SQL, **not** on Neon's "Roles & Databases" page: roles made there get extra, broad rights.
   4. Build the connection string yourself: take the **direct** string from Neon's Connect dialog and replace the user
      name with `catalogue_loader` and the password with the one you chose. Use it for the backup secret and, at the
      production step, the production secret.
   5. These grants were tested on a local Postgres 16 only (dry run, apply, a second apply, `--archive-demo` and the
      post-check all ran as this role). They were **not** tried on Neon. If a run stops with "permission denied for
      table ...", do not widen the grants yourself: tell the builder. A table added by a later migration is not covered.
   6. Afterwards (section C) remove the role. If you would rather not do this, the load also works with the owner role;
      say so to the builder first.

### B. Each load, in this order

1. Migrations 0024 and 0025 are applied to the live database by the normal deployment (step 1 below).
2. In Neon, cut the backup branch from the live database (step 2 below). Paste its direct connection string into
   `CATALOGUE_BACKUP_DATABASE_URL` and the live host into `CATALOGUE_PRODUCTION_HOST`.
3. **Dry run, on the backup.** Open the **Actions** tab, choose **Catalogue load** on the left, then **Run workflow**.
   Leave the branch as `main`, and fill in:
   - **mode**: `dry-run-on-backup`
   - **data_ref**: the full 40-character commit SHA (already on `main`) that holds `data/catalogue/schools.merged.json`
     (you will be told which; a branch or tag name is refused)
   - **approval**: type exactly `APPROVE CATALOGUE LOAD` (same capitals, nothing before or after)
   - **confirm_backup_exists**: `no`

   Before you start a new run, **cancel or reject any older run still "waiting for review"** (Actions tab, open the run,
   **Cancel workflow**): a stale run would otherwise ask for your approval later, with an old commit.

   Choose **Run workflow**. A first job, **Review (no secrets)**, runs at once and prints the data commit and the file's
   **sha256** in its summary. The builder sends you the same sha256 in chat (it is not a secret): compare the two
   character by character, and **reject** the run if they differ. Then open the run and **Review deployments**:
   check that the branch shown is `main` (**reject** anything else), and approve. The second job re-reads the file and
   stops if its sha256 differs. When it finishes, open the run's **Summary** and read the importer output (steps in
   "Dry run" below say what to expect). The scrubbed output is also saved as an artifact for 14 days.

4. Optional, recommended: run it again with **mode** `apply-on-backup`. It applies to the backup and then runs the
   read-only post-check.
5. **Production.** Only when you are happy: add the secret `CATALOGUE_PRODUCTION_DATABASE_URL` now, run the workflow with
   **mode** `apply-on-production`, **approval** `APPROVE CATALOGUE LOAD`, **confirm_backup_exists** `yes`, and approve
   the run. It applies once, then runs the read-only post-check. `confirm_backup_exists` is your own statement that the
   backup branch was cut after migrations 0024 and 0025; nothing can prove it, but production mode also refuses to run
   unless the backup secret is set, points at a different host than the live one, and has both migrations recorded.
   **If the run is red after the importer, the data is already live**: go to "6. Rollback" before you do anything else.
   Then delete the production secret at once.

### C. Afterwards

1. **Settings**, **Environments**, `catalogue-load`: delete each of the three secrets with its bin icon. **Keep the
   Environment itself** with its reviewers and its main-only rule. (If you delete the Environment and someone starts the
   workflow later, GitHub creates an empty, unprotected one with the same name.)
2. If you made the limited role, remove it: in Neon's **SQL Editor** (production branch) run
   `drop owned by catalogue_loader; drop role catalogue_loader;`.
3. Delete the run: **Actions**, the run, **Delete workflow run** (this removes its logs, which otherwise stay for 90
   days, and its artifacts, which otherwise stay for 14 days).
4. In Neon, **delete the backup branch promptly** once the load is checked and you no longer need it as a rollback: it
   holds a full copy of the live database, personal data included.
5. Do **not** rotate the live database password just for this: it would break the live app until Vercel is updated too.
   If you rotate it later, change it in Neon and in Vercel together.

### What the workflow refuses

- Anything but the exact words as **approval** (a typo guard); **apply-on-production** without `confirm_backup_exists` =
  `yes`; a **data_ref** that is not a full commit SHA already on `main`.
- A backup mode whose secret points at the live database, and production mode whose secret is not the live database
  (it compares the host with `CATALOGUE_PRODUCTION_HOST`; nothing is printed). Production mode also needs the backup
  secret set, on another host, with both migrations recorded.
- A database address that is not one plain host name (a trailing dot, a list of hosts, an IP address, a `host=` option)
  or that carries any option but `sslmode=require|verify-full|verify-ca` and `channel_binding`.
- A database where migrations 0024 and 0025 are not both recorded: nothing is loaded.
- A branch other than `main`, or a fork: **only if the Environment is limited to `main` (section A, step 4)**. Without
  that rule the workflow file can be edited on a branch and these checks bypassed.

It prints no connection string, password, user name or any part of a remote host: a remote database is only ever called
"a remote database". The values GitHub was told to hide appear as `***`, and the importer log is scrubbed before it is
saved. The post-check runs on a read-only connection and in a read-only transaction, so it cannot change data; it fails
if fewer schools are published than the file's ready rows, if a demo school is still published, if an imported school is
not marked public information, or on the other violations in D-0065. If the post-check cannot connect and the message
mentions an unsupported startup parameter, use the **direct** (non-pooled) connection string.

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

In GitHub: the workflow with **mode** `dry-run-on-backup` (see "How to run it"). The command it runs is shown here for
developers only; **owners use the workflow, not these lines**:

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

In GitHub: the workflow with **mode** `apply-on-production`. The one command it runs (shown for developers only; **owners
use the workflow, not these lines**) is, with the Production `DATABASE_URL`:

```bash
export CATALOGUE_IMPORT_ALLOW_REMOTE=1
export CATALOGUE_PRODUCTION_HOST="<host only of the LIVE database>"
pnpm db:import-catalogue --file data/catalogue/schools.merged.json \
  --apply --publish --archive-demo --allow-remote-host --approval "APPROVE CATALOGUE LOAD"
```

Do not run a dry run here; the tool refuses it. The dry run was step 3.

## 6. Rollback

**A red run after `apply-on-production` means the data is already live.** The importer committed before the post-check
ran. Read the post-check's list of violations, then choose the smallest undo below. Do not re-run the workflow.

- **Just hide the new schools (prefer this):** set their `status` to `archived`. Nothing is deleted by the importer, so
  this is reversible and keeps everything written since the backup.
- **Whole load (last resort):** restore from the Neon backup branch made in step 2 (reset the Production branch to it,
  or point the app at it). This **discards everything written to Production since the backup was cut** (applications,
  shortlists, sign-ups), so use it only if archiving cannot fix the problem.
- **Bring the demo schools back:** set their `status` (and their courses' and accommodation's) back to `published`.
  Archived rows stay in the database.
- Migration 0024 itself is additive and needs no rollback; unused columns do no harm.

## What this does not do

No images, no personal data, no emails, no network calls: it reads one local file and one database. It does not make
anyone a partner (`partner_status` stays `public_information`). A school that an earlier import created and a later
file omits is **left untouched** and named in the summary; a human decides. A promotion's end date is compared as a UTC
calendar date. Arabic wording needs a native read before it ships.
