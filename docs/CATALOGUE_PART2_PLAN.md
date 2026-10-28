# Catalogue Part 2: schema and importer plan

Written 2026-10-28 on branch `claude/pilot-and-catalogue-plans` (based on `claude/integration-v1` at `ceb9404`).
Docs only. No migration file, no code, no database was touched. Labels: **VERIFIED** = I read it in the repo or ran
it and read the output. **REPORTED** = someone said it. **UNVERIFIED** = nobody checked.

## TL;DR

1. Goal: replace the 20 invented demo schools with 4 real ones (Cork, Atlas, EC Malta, Impact), each labelled "from
   the school's website, not yet a partner", without deleting anything.
2. The schema needs one new migration, **0024**. It may be created **only after #42 is merged**. One migration owner
   at a time. The SQL below is a draft in this document, **not** a file under `drizzle/`.
3. The importer is a script that **does nothing by default** (dry-run), checks the file with zod, refuses any
   database that is local or not on an allow-list, writes everything in **one transaction**, and can be run twice
   safely.
4. Load order: Preview first, always. **Production load needs the owner's exact words `APPROVE CATALOGUE LOAD`.**
   ELS stays out.
5. Demo schools are **archived** (`schools.status = 'archived'`), never deleted: deleting would fail on applications
   and silently destroy shortlists and messages. VERIFIED from the schema.

## 1. What I read

- Research branch `claude/catalogue-v0-research`: `data/catalogue/README.md`, `BRIEF_PART1.md`, `schools.v0.json`
  (status `READY_FOR_REVIEW_NOT_FOR_IMPORT`, generated 2026-10-25). VERIFIED (fetched and parsed; 10 school rows).
- Current schema `src/server/db/schema/catalog.ts`, `enums.ts`; the seed and its guard (`scripts/seed-catalogue.ts`,
  `scripts/seed-guard.ts`, `scripts/prepare-database.ts`); the search mapper `school-search.service.ts` and types.
  VERIFIED. Last migration on this branch is `0023_agent_org_control_plane` (journal `idx` 23). VERIFIED.
- The data file is a **reviewer's draft**. Every fact in it is the research session's claim; I did not re-fetch any
  school site. **UNVERIFIED by me.**

### The data, by school (from `schools.v0.json`, `loadStatus`)

| Slug                     | City (seeded?)    | Courses       | Accommodation               | Accreditation (as the file records it)               | Load status                                                             |
| ------------------------ | ----------------- | ------------- | --------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------- |
| `cork-english-college`   | Cork (yes)        | 4, EUR/week   | 1+ homestay with price      | Eaquals listing VERIFIED; ACELS claim unverified     | ready                                                                   |
| `atlas-language-school`  | Dublin (yes)      | 1, EUR/week   | none (page shows no prices) | Eaquals listing VERIFIED; ACELS claim unverified     | ready                                                                   |
| `ec-english-malta`       | St Julian's (yes) | 4, "from" EUR | none                        | FELTOM members list VERIFIED                         | ready                                                                   |
| `impact-english-college` | Melbourne (yes)   | 3, AUD/week   | homestay with price         | none; CRICOS code 02995B is a registration, REPORTED | ready (owner confirms)                                                  |
| `els-language-centers`   | none matches      | 3             | n/a                         | n/a                                                  | **excluded: stays OUT** (no-reuse and no-linking terms; owner decision) |
| Kaplan, ILSC, Embassy    | n/a               | 0             | n/a                         | n/a                                                  | waiting for price list                                                  |
| Bellerbys, ILAC          | n/a               | 0             | n/a                         | n/a                                                  | excluded                                                                |

All four "ready" cities already exist in the seed (Dublin, Cork, St Julian's `st-julians`, Melbourne). VERIFIED in
`scripts/seed-catalogue.ts`. **On a database where the seed never ran (Production, per D-0054), the cities and
countries may not exist.** The importer must upsert the 4 country rows and 4 city rows it needs, or refuse. See 4.6.

## 2. Schema: what is missing and the proposed fields

Why the current schema is not enough (VERIFIED): `courses.price_amount_minor` and `accommodations.price_amount_minor`
are `integer NOT NULL` with no "from" flag, no note, no tiers, no source, no check date; `schools.accreditations` is a
`text[]` of names only; there is no partner status and no provenance. The search types list columns explicitly, so a
new column is **not returned** until the type and mapper are changed (see 6).

### 2.1 New fields

| Where                       | Field                                                                                                    | Type and rule                                                                                                                                                                     | Why                                                                                                                                      |
| --------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `schools`                   | `partner_status`                                                                                         | `text NOT NULL DEFAULT 'not_partner'`, CHECK in (`not_partner`, `invited`, `partner`)                                                                                             | The label text and any "official partner" claim come from this, nothing else.                                                            |
| `schools`                   | `source_url`, `checked_on`                                                                               | `text`, `date`, both nullable; CHECK `source_url IS NULL OR checked_on IS NOT NULL`                                                                                               | The label needs "checked on <date>".                                                                                                     |
| `courses`                   | `price_is_from`                                                                                          | `boolean NOT NULL DEFAULT false`                                                                                                                                                  | Search must not show a "from" price as exact.                                                                                            |
| `courses`                   | `price_note`                                                                                             | `text`                                                                                                                                                                            | What the price covers; fee list; "unit not stated by the school".                                                                        |
| `courses`                   | `source_url`, `checked_on`                                                                               | as above                                                                                                                                                                          | Per-course provenance.                                                                                                                   |
| `courses`                   | `hours_per_week`                                                                                         | `integer`, CHECK `> 0` when set                                                                                                                                                   | Cork publishes hours; the schema has `lessons_per_week` only. Not the same thing.                                                        |
| `courses`                   | `promo_price_minor`, `promo_ends_on`, `promo_note`                                                       | `integer`, `date`, `text`. CHECK: both price and end date set together; promo price `>= 0` and `< price_amount_minor`                                                             | Atlas shows 10% off until 2026-12-31. A promo without an end date is a lie later.                                                        |
| new `course_price_tiers`    | `course_id`, `from_weeks`, `to_weeks`, `price_minor`                                                     | FK to `courses` ON DELETE CASCADE; `from_weeks >= 1`; `to_weeks` null = "and more", else `>= from_weeks`; `price_minor >= 0`; UNIQUE (`course_id`, `from_weeks`)                  | Weekly price tiers (Cork has five, Atlas three). A table, not jsonb, so the database enforces the shape.                                 |
| `accommodations`            | `price_amount_minor` becomes **nullable**; add `price_note`, `price_is_from`, `source_url`, `checked_on` | CHECK `price_amount_minor IS NOT NULL OR price_note IS NOT NULL` (an unknown price must say why)                                                                                  | Atlas and EC Malta publish no accommodation prices. We must not invent 0. Today the column is NOT NULL.                                  |
| new `school_accreditations` | `school_id`, `body`, `kind`, `register_url`, `register_shows`, `checked_on`, `confidence`                | `kind` CHECK in (`accreditation`, `registration`, `school_claim`); `confidence` CHECK in (`verified`, `reported`, `unverified`); UNIQUE (`school_id`, `body`, `kind`); FK CASCADE | `accreditationKind`. Impact's CRICOS code is a **registration**, not an accreditation. ACELS is a **school claim**. Never one flat list. |

Rule that keeps the old column honest: `schools.accreditations` (text[]) keeps working for existing screens. The
importer fills it **only** from rows with `kind = 'accreditation'` and `confidence = 'verified'`. Registrations and
school claims go only to `school_accreditations`, and the UI must label them differently. (Why: README Finding 1,
Irish schools' ACELS claims must not display as official.)

Money stays integer minor units in the school's own currency, exactly as published, no conversion. VERIFIED rule from
`AGENTS.md` section 5 and the research brief.

### 2.2 What is deliberately not in this migration

- `school_images` licence/author fields. The research file records image candidates, but no image is approved.
  Separate migration, later.
- Arabic text columns on `schools`. The label's Arabic is in the i18n files (4.5). The school summary has no Arabic
  column today; the importer imports the English summary only. Owner decision.
- Any admin screen to edit the new fields. Search and detail read them; editing is a later task.

### 2.3 Search consequences (flagged, not designed here)

- `school-search.service.ts` computes the lowest price with `min(courses.price_amount_minor)` and filters
  `minPrice`/`maxPrice` on the same column. With tiers, **which price is "the price"** is a decision:
  Cork's page headline says "From EUR 295/week" yet the tier table falls to EUR 195. Proposal: the column holds the
  **list (shortest-stay) price**; tiers are shown on the course page; search never reads tiers. Owner to confirm.
- The `prices[]` summary ("lowest price per currency and unit") must carry `priceIsFrom` so "from" is never shown as
  exact (README, API-shape section).
- EC Malta's unit is inferred (the page does not state per week). The note travels in `price_note` and the UI must
  show "from EUR 300" without "/week" until the school confirms. That needs a nullable unit or a display rule;
  the draft keeps the unit column as is and relies on `price_note` plus the display rule. Owner/UI decision.

## 3. Archiving the 20 demo schools

- The 20 demo slugs are in `scripts/seed-catalogue.ts` (`SCHOOLS`, 20 entries: `thames-language-institute` to
  `kauri-park-english-school`). VERIFIED by count.
- Method: set `schools.status = 'archived'` for exactly those 20 slugs, and set their `courses.status` and
  `accommodations.status` to `archived`. Search returns only `published` (README, VERIFIED by the search service
  conditions I read). **Never `DELETE`**:
  `applications.school_id` is ON DELETE RESTRICT (the delete would fail), and `shortlist_items`, `conversations`,
  `school_memberships`, `courses`, `accommodations`, `school_images` cascade (a delete would silently destroy saved
  shortlists and messages). VERIFIED in the research README; I re-read the `schools`/`courses`/`accommodations` FKs
  in `catalog.ts` and they agree for courses and accommodations. I did not re-read `applications.ts`.
- Identify demo rows **by the hard-coded slug list**, not by "everything not in the file", so a school a real partner
  created later is never archived by accident.
- **Production likely has none.** `prepare-database.ts` states production "never loads them" (D-0054). So on
  Production the archive step is expected to report `0`. Whether the actual Production database is empty: UNVERIFIED.
- Re-seed trap: the seed uses `onConflictDoNothing` (VERIFIED, lines 384 to 544), so a re-run does not republish
  archived rows. The research README asks that this be confirmed in a real run: **UNVERIFIED**, include it in the
  test plan (7, integration test I-6).
- Reversible: archived rows stay. Setting them back to `published` brings them back.

## 4. Importer design

### 4.1 Where the code lives (follows `CLAUDE.md`)

| Piece                     | Location                                                         | Notes                                                                                |
| ------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| zod schema and pure rules | `src/server/domain/catalogue-import.ts`                          | No I/O. Parses the JSON, normalises, rejects. Unit-testable without a database.      |
| Database writer           | `src/server/services/catalogue-import.service.ts`                | Takes an `Actor` first (a `systemActor("catalogue-import")`). Throws `AppError`.     |
| Host guard                | `scripts/catalogue-import-guard.ts`                              | Pure function, same pattern as `scripts/seed-guard.ts` (takes `env` as an argument). |
| Thin command              | `scripts/import-catalogue.ts`, script `pnpm db:import-catalogue` | Parses flags, calls guard, reads the file, calls the service, prints the report.     |

`process.env` must be read only in `src/lib/env.ts` (ESLint, `AGENTS.md`). `scripts/seed.ts` passes `process.env` into
the guard as an argument. Whether the lint rule covers `scripts/`: UNVERIFIED. Follow the `seed.ts` pattern exactly and
run `pnpm lint`.

### 4.2 Behaviour

1. **Dry-run is the default.** Writing needs the explicit flag `--apply`. No flag, no write.
2. **zod validates the whole file first** and prints every problem (not just the first). Rules:
   - `version` equals the version this importer knows; `status` must not be `READY_FOR_REVIEW_NOT_FOR_IMPORT` once a
     reviewer has changed it to a named value such as `APPROVED_FOR_IMPORT` (reviewer's sign-off lives in the file:
     `reviewedBy`, `reviewedOn`).
   - Only rows with `loadStatus === "ready"` are imported; every other row is reported as **skipped** with its reason.
     `els-language-centers` is `excluded` and also hard-listed in an `IMPORT_DENYLIST` constant in the domain file, so
     a mistaken edit of the data file cannot load it.
   - Money fields are integers; currency is a 3-letter ISO 4217 code; a course with `priceAmountMinor = null` is
     **rejected** (courses cannot hold an unknown price); an accommodation with a null price must have a note.
   - Every fact group has `sourceUrl` and `checkedOn` (the research TODO already asks for this).
   - `accreditations[]` entries have a `kind`; a `school_claim` can never be marked `verified`.
   - Promo has both price and end date; tier ranges do not overlap and are in order.
   - Country and city exist or are listed in the file's `cities` block (4.6).
3. **Host guard** (before any connection is opened). Refuse and exit non-zero if:
   - the database host is in the local/test set (`localhost`, `127.0.0.1`, `[::1]`, `postgres`, `db`, the same set as
     `LOCAL_HOSTS` in `seed-guard.ts`); **or**
   - the host is not named in the env var `CATALOGUE_IMPORT_ALLOWED_HOSTS` (comma-separated exact hostnames, no
     wildcards); **or** that variable is unset or blank (an unset list allows nothing).
   - A second variable `CATALOGUE_IMPORT_PRODUCTION_HOSTS` lists which of the allowed hosts are Production. For those,
     `--apply` additionally needs `--approval "APPROVE CATALOGUE LOAD"` (see 5).
   - Never print the password. Print the host only (the same rule as `remoteSeedProblem`).
   - Consequence to say plainly: because local hosts are refused, the **CLI cannot be pointed at a laptop database**.
     The integration tests call the service directly with the test database, not the CLI. The guard itself is unit
     tested. Owner can overrule this: it only exists because the brief asked for it.
4. **One transaction.** Everything for all schools runs in a single `db.transaction`. Any error rolls the whole load
   back. **Dry-run runs the same code inside the same transaction and ends with a rollback**, so the database's own
   constraints are exercised without leaving a row. (A dry-run that skips the database proves less.)
5. **Idempotent.** Natural keys: `schools.slug`; `courses (school_id, slug)` where the slug is derived
   deterministically from the title; `accommodations (school_id, name)` (already unique); `course_price_tiers
(course_id, from_weeks)`; `school_accreditations (school_id, body, kind)`. Run twice: the second run reports
   everything as `unchanged`. A course that disappears from the file for an imported school is set to `archived`
   (never deleted); its tiers stay.
6. **Report** (printed, and returned as an object for tests): counts of schools, courses, tiers, accommodations,
   accreditations as `created / updated / unchanged / skipped / archived`; demo schools archived; cities and
   countries created; list of skipped rows with reasons; warnings (for example "price unit inferred", "currency
   inferred"); host name; mode (`DRY-RUN` or `APPLIED`); the file's `generatedOn`; and the approval phrase **presence**
   (yes/no), never the secret. Exit code 0 only on success.
7. **Publication.** Imported rows load as `draft` unless `--publish` is passed. Preview run uses `--publish`.
   Production uses what the owner says in the approval. A published school with no published course is reported as a
   warning.
8. **No images, no personal data, no email, no network calls.** The importer reads one local file and one database.

### 4.3 Flags (all optional except `--file`)

`--file <path>`, `--apply`, `--publish`, `--archive-demo`, `--approval "<phrase>"`. Unknown flags are an error.

### 4.4 Data corrections the importer must carry, not hide

- **Impact:** currency was shown as "$" on the school page; "AUD" is inferred (the file says so). Warning in the
  report and in `price_note`.
- **EC Malta:** unit inferred; "from" prices; `enrolment_fee_minor` is null in the file but the column is NOT NULL
  default 0 ⇒ the importer writes `0` **and** a `price_note` "enrolment fee not published". Owner/UI decision (0 vs
  "not published" matters for a total-cost display).
- **Cork:** headline "from" price is the highest tier. See 2.3.
- **Atlas:** ten-percent promotion to 2026-12-31; after that date the promo must stop showing. Display logic must
  compare `promo_ends_on` to today (task C7).

### 4.5 Provenance label, EN and AR

Rendered from `partner_status` and `checked_on` in the copy files, **not** stored per row.

- EN (from the research brief, owner-set wording): "Information from the school's website, checked on <date>. Not yet
  an official partner."
- AR: **`AWAITING_NATIVE_READ`** in the data file. I will not write final Arabic. A draft for the native reader, marked
  as a draft only:
  "معلومات من موقع المدرسة الرسمي، تم التحقق منها بتاريخ <التاريخ>. المدرسة ليست شريكاً رسمياً بعد."
  **Not approved. A native Arabic reader must confirm before it ships.**
- Where it goes: the school page header and the course page, next to prices (`SchoolDetailHeader.tsx`,
  `CourseDetailHeader.tsx`, copy in `src/components/discovery/search-copy.ts`; these are the files that render
  accreditations today, VERIFIED by grep). The label must never be hidden when `partner_status = 'not_partner'`. When
  `partner_status = 'partner'` the label changes; the wording for that case is the owner's.
- No "official", "approved", "recommended" or "verified by Bridge Knowledge" anywhere on these rows
  (`AGENTS.md` section 4: Bridge Knowledge is not an authority).

### 4.6 Countries and cities on a database the seed never touched

If a Production database is fresh, `countries`/`cities` may be empty. Two options; **recommendation: A**.

- **A. The data file carries a `places` block** (country code, English and Arabic city name, slug); the importer
  upserts those 4 + 4 rows inside the same transaction. Arabic city names need a native read too (the demo seed
  already has them: Dublin دبلن, Cork كورك, Melbourne and St Julian's exist there; reuse those exact strings).
- B. Refuse and ask a human to seed places. Safer, slower.

## 5. Load order and the Production rule

1. **Order inside a run:** Cork English College, Atlas Language School, EC Malta, Impact English College (Cork, Atlas,
   EC Malta, Impact first, as asked). Order does not change the result because it is one transaction; it fixes the
   report order and the review order.
2. **ELS stays OUT.** `loadStatus: excluded`, plus the denylist in 4.2. Reasons from the research file: no city
   match; Terms of Use allow personal non-commercial use only and forbid linking without written permission. Written
   permission is the owner's to obtain.
3. **Preview first, always.** Steps:
   1. #42 merged. Migration 0024 created, reviewed by a fresh session, merged. Preview deploy applies it
      (how migrations reach Preview: the owner's docs say the Preview database was renamed from the rehearsal branch
      and is "already at migration 0023", `docs/` commit `5df9e90`; I did not verify how 0024 gets applied there).
   2. Reviewer reads `schools.v0.json` and signs it off in the file.
   3. Dry-run against Preview. Read the report.
   4. `--apply --publish --archive-demo` against Preview.
   5. Look at the Preview site in a browser, EN and AR, phone and desktop: search, school page, course page, label,
      tiers, "from" prices, promo, no demo schools visible, shortlist and application flows still open.
   6. Run it a second time: report must say everything `unchanged`.
4. **Production needs the owner's exact words: `APPROVE CATALOGUE LOAD`.**
   - The builder may pass `--approval "APPROVE CATALOGUE LOAD"` only if the owner's message in that session contains
     those exact words, and must quote the message in its report.
   - "Go ahead", "yes", "load it", "approved" and similar are **not** approval. Ask again.
   - The guard also refuses a Production `--apply` without that string. This check cannot prove who typed it; it is a
     speed bump and an audit record, not authentication. The real control is the owner's words plus the PR review.
   - Production steps: dry-run first and show the owner the report; the owner writes the phrase; apply; verify on the
     live site; report. Anything else on Production (migrating, deploying) follows the deployment procedure and
     `CLAUDE.md` rule 8, not this document.
5. Rollback for the data: re-run with a file that marks the same schools `archived`, or set `status = 'archived'` by
   hand. No delete. The 0024 migration itself is additive except the accommodation price becoming nullable; reverting
   it needs a new migration, not an edit.

## 6. Code tasks after #42 (for a later builder; small and ordered)

| #   | Task                                                                                                                                                                              | Files                                                                                                                                                                              | Size |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| C1  | Edit schema; run `pnpm db:generate`; check the generated SQL matches the draft in section 8; add schema-constraint tests                                                          | `src/server/db/schema/catalog.ts`, new `school-accreditations`/`course-price-tiers` tables (in `catalog.ts`), `drizzle/0024_*.sql`, `tests/integration/schema-constraints.test.ts` | M    |
| C2  | Domain: zod schema, deny-list, normalisers, report type                                                                                                                           | `src/server/domain/catalogue-import.ts`, `tests/unit/catalogue-import.test.ts`                                                                                                     | M    |
| C3  | Service: transactional upsert, archive-missing, archive-demo, places upsert                                                                                                       | `src/server/services/catalogue-import.service.ts`, `tests/integration/catalogue-import.test.ts`                                                                                    | L    |
| C4  | Guard and command; `package.json` script `db:import-catalogue`                                                                                                                    | `scripts/catalogue-import-guard.ts`, `scripts/import-catalogue.ts`, `package.json`, `tests/unit/catalogue-import-guard.test.ts`                                                    | S    |
| C5  | Search types and mapper return the new fields (`partnerStatus`, `checkedOn`, `priceIsFrom`, `priceNote`, tiers, promo, accreditation kind); never present a "from" price as exact | `src/server/services/school-search.types.ts`, `school-search.service.ts`, API route tests                                                                                          | M    |
| C6  | Nullable accommodation price end to end (type, mapper, comparison table, cards)                                                                                                   | `school-search.types.ts`, `school-search.service.ts`, `ComparisonTable.tsx`, `SchoolCard.tsx`, copy files                                                                          | M    |
| C7  | Provenance label, tiers table, promo with end-date check, accreditation kinds, EN and AR copy (Arabic after a native read)                                                        | `SchoolDetailHeader.tsx`, `CourseDetailHeader.tsx`, `accreditation-list.tsx`, `search-copy.ts`                                                                                     | M    |
| C8  | `pnpm test:e2e` update if headings or journeys change (CLAUDE.md requires it when `src/app/` changes)                                                                             | `tests/e2e/`                                                                                                                                                                       | S    |
| C9  | Docs: `docs/DATABASE.md`, `docs/DECISIONS.md` (new record; never edit an old one), `docs/PROJECT_STATE.md`, handoff files                                                         | docs                                                                                                                                                                               | S    |

Ownership rules that apply: one migration owner at a time; renumber the branch that is not yet merged, never a number
already in a committed migration (`CLAUDE.md` rule 10). The brief says 0024; if #42 or any other branch lands a
migration first, renumber.

## 7. Test plan

**Unit (no database; `pnpm test`)**

- U-1 The real `schools.v0.json` parses; every `ready` row passes; every non-ready row is skipped with its reason.
- U-2 Rejections, one test each: float money; negative money; missing currency or non-ISO currency; course with null
  price; accommodation with null price and no note; missing `sourceUrl` or `checkedOn`; `school_claim` marked
  verified; overlapping tiers; promo with a price but no end date; unknown `loadStatus`; ELS slug (deny-list) even if
  mislabelled `ready`.
- U-3 Course slug derivation is deterministic and unique within a school.
- U-4 Guard: refuses `localhost`, `127.0.0.1`, `[::1]`, `postgres`, `db`; refuses when the allow-list is unset, blank
  or lacks the host; accepts an allowed host; refuses a Production host without the exact phrase; refuses near-miss
  phrases (`approve catalogue load`, `APPROVE CATALOGUE LOAD.`, trailing space, `yes`); never puts the password in its
  message.
- U-5 Flag parser: no `--apply` means dry-run; unknown flags are errors.

**Integration (real PostgreSQL 15+; `pnpm test:integration`)**

- I-1 **Constraints:** each new CHECK/UNIQUE/FK in 0024 is hit and fails with the constraint name on the cause chain
  (use the helper in `tests/integration/schema-constraints.test.ts`): tier overlap key, tier range, promo pair,
  promo below price, accommodation null price without note, accreditation kind, partner status, source/checked pair.
- I-2 **Dry-run writes nothing:** row counts identical before and after; the report shows what would change.
- I-3 **Apply creates:** 4 schools, expected courses, the price tiers as in the file (Cork 5 each on two courses, Atlas 3), Atlas promo, Impact
  registration under `kind = 'registration'`, Cork/Atlas ACELS as `school_claim`, `schools.accreditations` containing
  only verified accreditations.
- I-4 **Idempotent:** second apply reports all `unchanged`; row counts and `updated_at` unchanged.
- I-5 **One transaction:** inject a failure on the last school (for example a violated CHECK) and prove no earlier
  school was written.
- I-6 **Archive demo:** seed the 20 demo schools, add a shortlist item and an application to one, run the importer
  with `--archive-demo`; the 20 are `archived` with their courses and accommodations; **nothing deleted**; the
  application and shortlist rows still exist; search returns none of them; re-running the demo seed does not
  republish them.
- I-7 **Search after import:** `GET /api/v1/schools` returns the 4 schools with the new fields; a "from" price is
  flagged; Atlas with no accommodation returns an empty accommodation list; EC Malta accommodation with a null price
  does not break the comparison.
- I-8 **Skipped and denied rows** are never written (Kaplan, ILSC, Embassy, Bellerbys, ILAC, ELS).
- I-9 A course removed from the file is archived on the next run, not deleted.

**Not automatable here:** Arabic wording (native read), visual check of the label, and the Preview browser pass in
5.3.5. The `rtl-a11y-reviewer` agent exists for the browser pass.

## 8. Draft SQL for migration 0024 (in this document only)

Draft only. **Not a file under `drizzle/`.** The real file must come from `pnpm db:generate` after the schema change
(CI fails on drift) and may differ in names and ordering; this block shows the intended result. Created only after #42
is merged.

```sql
-- schools: partner status and provenance
ALTER TABLE "schools" ADD COLUMN "partner_status" text DEFAULT 'not_partner' NOT NULL;
ALTER TABLE "schools" ADD COLUMN "source_url" text;
ALTER TABLE "schools" ADD COLUMN "checked_on" date;
ALTER TABLE "schools" ADD CONSTRAINT "schools_partner_status_valid"
  CHECK ("schools"."partner_status" in ('not_partner', 'invited', 'partner'));
ALTER TABLE "schools" ADD CONSTRAINT "schools_source_needs_checked_on"
  CHECK ("schools"."source_url" is null or "schools"."checked_on" is not null);

-- courses: "from" prices, notes, provenance, hours, promotion
ALTER TABLE "courses" ADD COLUMN "price_is_from" boolean DEFAULT false NOT NULL;
ALTER TABLE "courses" ADD COLUMN "price_note" text;
ALTER TABLE "courses" ADD COLUMN "source_url" text;
ALTER TABLE "courses" ADD COLUMN "checked_on" date;
ALTER TABLE "courses" ADD COLUMN "hours_per_week" integer;
ALTER TABLE "courses" ADD COLUMN "promo_price_minor" integer;
ALTER TABLE "courses" ADD COLUMN "promo_ends_on" date;
ALTER TABLE "courses" ADD COLUMN "promo_note" text;
ALTER TABLE "courses" ADD CONSTRAINT "courses_hours_positive"
  CHECK ("courses"."hours_per_week" is null or "courses"."hours_per_week" > 0);
ALTER TABLE "courses" ADD CONSTRAINT "courses_source_needs_checked_on"
  CHECK ("courses"."source_url" is null or "courses"."checked_on" is not null);
ALTER TABLE "courses" ADD CONSTRAINT "courses_promo_complete"
  CHECK (("courses"."promo_price_minor" is null) = ("courses"."promo_ends_on" is null));
ALTER TABLE "courses" ADD CONSTRAINT "courses_promo_below_price"
  CHECK ("courses"."promo_price_minor" is null
    or ("courses"."promo_price_minor" >= 0 and "courses"."promo_price_minor" < "courses"."price_amount_minor"));

-- weekly price tiers
CREATE TABLE "course_price_tiers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "course_id" uuid NOT NULL,
  "from_weeks" integer NOT NULL,
  "to_weeks" integer,
  "price_minor" integer NOT NULL,
  CONSTRAINT "course_price_tiers_course_id_courses_id_fk"
    FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade,
  CONSTRAINT "course_price_tiers_range_valid"
    CHECK ("from_weeks" >= 1 and ("to_weeks" is null or "to_weeks" >= "from_weeks")),
  CONSTRAINT "course_price_tiers_price_non_negative" CHECK ("price_minor" >= 0)
);
CREATE UNIQUE INDEX "course_price_tiers_course_from_unique"
  ON "course_price_tiers" USING btree ("course_id", "from_weeks");

-- accommodations: an unknown price is allowed, but must say why
ALTER TABLE "accommodations" ALTER COLUMN "price_amount_minor" DROP NOT NULL;
ALTER TABLE "accommodations" ADD COLUMN "price_note" text;
ALTER TABLE "accommodations" ADD COLUMN "price_is_from" boolean DEFAULT false NOT NULL;
ALTER TABLE "accommodations" ADD COLUMN "source_url" text;
ALTER TABLE "accommodations" ADD COLUMN "checked_on" date;
ALTER TABLE "accommodations" ADD CONSTRAINT "accommodations_unknown_price_needs_note"
  CHECK ("accommodations"."price_amount_minor" is not null or "accommodations"."price_note" is not null);
ALTER TABLE "accommodations" ADD CONSTRAINT "accommodations_source_needs_checked_on"
  CHECK ("accommodations"."source_url" is null or "accommodations"."checked_on" is not null);

-- accreditation, registration and unverified claim are different things
CREATE TABLE "school_accreditations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "school_id" uuid NOT NULL,
  "body" text NOT NULL,
  "kind" text NOT NULL,
  "register_url" text,
  "register_shows" text,
  "checked_on" date,
  "confidence" text DEFAULT 'unverified' NOT NULL,
  CONSTRAINT "school_accreditations_school_id_schools_id_fk"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade,
  CONSTRAINT "school_accreditations_kind_valid"
    CHECK ("kind" in ('accreditation', 'registration', 'school_claim')),
  CONSTRAINT "school_accreditations_confidence_valid"
    CHECK ("confidence" in ('verified', 'reported', 'unverified')),
  CONSTRAINT "school_accreditations_claim_not_verified"
    CHECK ("kind" <> 'school_claim' or "confidence" <> 'verified'),
  CONSTRAINT "school_accreditations_verified_needs_source"
    CHECK ("confidence" <> 'verified' or ("register_url" is not null and "checked_on" is not null))
);
CREATE UNIQUE INDEX "school_accreditations_unique"
  ON "school_accreditations" USING btree ("school_id", "body", "kind");
CREATE INDEX "school_accreditations_school_idx" ON "school_accreditations" USING btree ("school_id");
```

SQL check (VERIFIED, 2026-10-28): I applied migrations 0000 to 0023 from this branch to a throwaway PostgreSQL 16.15
database, then this block. It applied without error. I confirmed `accommodations.price_amount_minor` became nullable,
that the new named constraints exist, and that one probe (an accommodation with a null price and no note) was
rejected by `accommodations_unknown_price_needs_note`. I did **not** probe every constraint, and I did **not** run
`pnpm db:generate`, so the Drizzle-generated SQL may differ. The scratch database was deleted afterwards.

## Owner decisions needed

1. **Which price is "the price"** in search and filters for tiered courses: the shortest-stay list price (proposal),
   or the cheapest tier?
2. EC Malta: show "from EUR 300" with no "/week" until the school confirms (proposal), and show the enrolment fee as
   "not published" rather than 0?
3. Impact: confirm it is in the first load (the file says "owner to confirm") and that "AUD" is acceptable as an
   inferred currency, shown with a note.
4. Arabic label: who does the native read? The draft in 4.5 is not approved.
5. Arabic summaries for the four schools, or English only for now?
6. Places (4.6): option A (importer creates the 4 cities and countries) or B (refuse)?
7. Do you accept that the CLI refuses local databases (the brief's rule), so testing is through the service in the
   integration suite only?
8. Load as `draft` first and publish in a second step on Production, or publish at once after approval?
9. Written permission from ELS, if you ever want it in. Until then it stays out.
10. Who reviews `schools.v0.json` and signs it off, since nothing may be imported until a reviewer has read it?
11. Production load: the exact words **`APPROVE CATALOGUE LOAD`**, only after Preview is checked.

## Not verified

- Any fact about any school (prices, courses, accreditations, founding years, terms, robots). I took them from the
  research file and re-checked nothing on the school sites or registers.
- The Arabic label wording. It is my draft; it is not approved.
- That `pnpm db:generate` would produce this exact SQL, and that every constraint in it behaves as intended. The block
  did apply to a scratch PostgreSQL 16 on top of 0000 to 0023 (section 8), and only one constraint was probed.
- That the search UI and API render the new fields, because they do not exist yet. I read the mapper only.
- That `scripts/` is exempt from the "no `process.env` outside `src/lib/env.ts`" lint rule, how migrations reach
  Preview, and whether the Production database is empty.
- That re-running the demo seed leaves archived rows archived. I read `onConflictDoNothing` in the seed; I did not run it.
- I did not re-read `applications.ts` for the foreign key; I relied on the research README and the catalogue tables.
- #42's content and whether it changes `catalog.ts` or the migration number.
