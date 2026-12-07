# Plan: loading the About stories into the site

Status: plan only (2026-11-27). Nothing here is built. Written by the planner agent, read by the CEO, **not yet reviewed by a
human**. Evidence is cited as file:line on `main` at `2780b74`.

**Goal.** Each published school gets a short About story (English and Arabic) written from the school's own pages, shown near the
top of its page with the honest label "Summary based on the school's website, checked on DATE". The drafts live on branches
`daily/about-batch-N` as `data/catalogue/about-stories/batch-N.json` (fields: slug, school_name, country, website_url,
source_urls, checked_on, about_en, about_ar with U+2068/2069 isolates, about_ar_status, photos, notes).

## 1. Getting the stories into the database (no new loader)

The parser and importer already carry `descriptionEn` and `descriptionAr`: `src/server/domain/catalogue-import.ts:228-229`
and `:735-736`, written in `catalogue-import.service.ts:394-396`, selected in `school-search.service.ts:838`. Only
`schools.merged.json` rows lack them.

- `scripts/merge-catalogue.ts`: next to the `merge-fixes.json` loader (`:857-866`) also read `about-stories/batch-*.json` in
  sorted order. Each story becomes an in-memory `rowFields` entry
  (`set: {descriptionEn, descriptionAr, descriptionArStatus, descriptionCheckedOn, descriptionSourceUrls}`), reusing
  the guards that refuse to overwrite a set field (`:452-457`) and fail on an unknown slug (`:714-730`). `photos` and `notes`
  are not copied.
- `scripts/validate-catalogue.ts` (ready-row loop `:1700-1713`): generalise `summaryArProblems` (`:1623-1667`) into
  `arabicLineProblems(ar, en, field)` (keep the old name as a wrapper so its test at `validate-catalogue.test.ts:853` is
  unchanged) and run it on `descriptionAr` against `descriptionEn`. New checks: all five description fields present together;
  `descriptionArStatus` non-empty; `descriptionCheckedOn` an ISO date not in the future; every `descriptionSourceUrls` entry
  https and on the host of `websiteUrl` (ignoring `www.`); no Latin letters outside U+2068..2069, isolates balanced.
- `checkString` lives in tests (`tests/unit/arabic-style-check.ts:112`): add a unit test that runs it over every
  `descriptionAr` in the merged file.
- Known data fix: `browns-english-brisbane` English says "Level 8 of 102 Adelaide Street" and the Arabic drops the 8; the data
  PR must fix the draft (the validator would reject it).
- Load discipline is unchanged (dry run by default, `--apply`, LOAD_RUNBOOK). A new merged file means a new fingerprint and,
  per D-0067, the whole file is re-applied (it overwrites admin edits and republishes). The owner loads only after all PRs
  below are merged; PR 1 alone must not be loaded (stories would go live with no date).

## 2. Where "checked on DATE" and the sources live

- Source URLs: no migration. `school_sources` exists (`schema/catalog.ts:627-656`); add `descriptionSourceUrls` with kind
  `school_website` and `retrievedOn = descriptionCheckedOn` in `normalise` (`catalogue-import.ts:703-717`).
- The date needs a migration: `schools.checked_on` (`catalog.ts:111`) is the date of the whole row. Additive migration 0027
  (D-0064): `ALTER TABLE schools ADD COLUMN description_checked_on date;` plus
  `CHECK (description_checked_on IS NULL OR description IS NOT NULL)`. **Needs a migration owner, a new DECISIONS record, the
  CLAUDE.md migration rules and a fresh-session strong-model review.** Also parse it (`descriptionCheckedOn: isoDate.nullish()`),
  set it in `schoolValues` (`service:390-414`), select and map it (`school-search.service.ts:838` and `:1184`), add it to
  `SchoolDetailResult` (`types.ts:321`).

## 3. Rendering (after PR 75 merges)

PR 75 already moves About before Courses and the website link into the header. In `AboutContent`
(`SchoolPageSections.tsx:91`), when `descriptionCheckedOn` is set, render under the text
`Summary based on the school's website, checked on {date}` (a `<time dateTime>`; `formatDay` from
`src/components/school/PriceLine.tsx:36` already uses `ar-u-nu-latn`). Arabic proposal (native read needed, must pass
`checkString`): «ملخّص مبني على موقع المعهد، اطّلعنا عليه في {date}» (avoids «التحقق», which reads as verification). Tokens and logical
layout only. No story: the section renders as today and no label is drawn. Machine-drafted Arabic is shown without a mark as the
existing `summaryAr` is; track it in `docs/catalogue/ARABIC_REVIEW.md` (add an "About stories" table). Missing `descriptionAr`:
`SchoolProse` shows the English with its "English only" cue (`SchoolProse.tsx:39-51`).

## 4. Tests first

Unit: `merge-catalogue.test.ts` (sets fields, unknown slug fails, existing description fails, photos/notes not copied,
deterministic); `validate-catalogue.test.ts` (missing number, Latin outside isolates, off-site source URL, future date, partial
set, missing status); style test over merged `descriptionAr`; render tests with fixtures (label EN/AR with Western digits, no
label without a date, English-only fallback). Integration: `catalogue-import.test.ts` (description, date and `school_sources`
loaded; second import idempotent); `catalogue-schema.test.ts` (the 0027 CHECK). e2e: `school-page.spec.ts` shows the label.

## 5. Risks

SECURITY.md product-integrity rules (`:457-466`): the story and label must never read as verification. The fingerprint re-apply
overwrites admin edits (D-0067). Photos stay out (V2 photo policy tier 1 is city photos only). Machine Arabic goes live before a
native read, as `summaryAr` does today; the owner may prefer an English-only fallback.

## 6. PR order (no shared files)

| PR  | Contents                                                                                                                                    | Effort | Review                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------- |
| 1   | merge and validate scripts, about-stories files (from all batch branches, Browns fixed), regenerated merged file, ARABIC_REVIEW, unit tests | M      | Strong model (validation is a trust boundary) |
| 2   | `drizzle/0027_*`, schema, importer, service, types, integration tests, DECISIONS                                                            | M      | Migration owner; strong-model fresh review    |
| 3   | UI after PR 75: `SchoolPageSections.tsx`, `school-copy.ts`, `PriceLine.tsx` export, render tests, e2e                                       | S      | Normal fresh-session review                   |

Then the owner runs the load with the fingerprint.

## 7. Not determined

Whether `editorWordProblems` already covers `descriptionEn`; the next free D-number and migration number on other branches;
whether API docs or OpenAPI list `SchoolDetailResult`; whether 49 stories fit the readability of the page.
