# Candidate schools, batch 1

Researched 2026-11-30 (branch `daily/schools-candidates-1`). **Nothing here is loadable.** Every row is `needs-review` or
`waiting-for-price-list`; no row is `ready`, and `data/catalogue/schools.merged.json` was not touched. A Claude Code session
has to merge a row into the merged file (and a person has to read it) before it can reach the load.

`batch-1.json` has the same wrapper and row shape as `schools.merged.json` (`version`, `countries`, `cities`, `schools`), so
`pnpm catalogue:validate data/catalogue/candidates/batch-1.json` runs on it. Result on 2026-11-30: 8 rows, 0 violations, 3
row errors (`fee-year-missing`, VanWest), 1 row error (`identity-unverified`, BLI) and 8 warnings (`no-accreditation-evidence`, every row).

## What the fields mean

- Same as the merged file: `slug`, `name`, `type`, `city`, `citySlug`, `region`, `country`, `websiteUrl`, `summaryEn`,
  `yearFounded`, `accreditations` / `accreditationEntries`, `courses`, `sourceUrls`, `checkedOn`, `confidence`, `loadStatus`,
  `loadStatusReason`, `notes`, `robotsAndTerms`, `provenance`.
- New on candidates (not in the merged shape): `candidate: true`, and `ageNote` inside a course (age wording only where the
  page states it; `ageMin` is set beside it when a number is printed). The street address is in `addressText`, the name the
  importer reads. `candidate` and `ageNote` are silently dropped by the importer (see "Before any of these can be merged").
- `priceAmountMinor` is an integer in minor units; `priceCovers` says what the school printed, in which document, and that it
  is **reported by the school**. Prices were read only from the school's own page or its own price PDF.
- Every accreditation or registration is `UNVERIFIED`: it is what the school says. No register was read.
- `summaryAr` is absent (only ready rows need it).
- `cities` lists only the five cities these rows need that are not already in `schools.merged.json` (Brighton, Vancouver,
  San Diego, Wellington, Montreal). Perth and Galway are already in main's cities list and are not repeated.

## What is missing

| School                                   | Status                 | Missing                                                                                                                                                                                             |
| ---------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ISE Hove (Hove, UK)                      | needs-review           | accreditation register read; week-range tiers (table has only 9 booking lengths); the IELTS page (id=145) returned 502 on re-check, so the IELTS course rests on the home page only                 |
| Brighton Language College (Brighton, UK) | waiting-for-price-list | price: the 2026 and 2027 fee PDFs sit behind a cookie redirect loop, were not read and carry no prices here (not bypassed)                                                                          |
| VanWest College (Vancouver, Canada)      | needs-review           | fee year (page prints none) and currency (page prints only `$`; CAD assumed)                                                                                                                        |
| CISL (San Diego, USA)                    | needs-review           | CEA register check by hand (its directory disallows automated access); accommodation prices                                                                                                         |
| Milner (Perth, Australia)                | waiting-for-price-list | any price; accreditation scheme (only CRICOS codes stated); IELTS and Cambridge pages                                                                                                               |
| Bridge Mills (Galway, Ireland)           | needs-review           | Eaquals and QQI register checks                                                                                                                                                                     |
| ETC, Wellington campus (New Zealand)     | needs-review           | NZQA register check; other three campuses not separate rows                                                                                                                                         |
| BLI Montreal (Canada)                    | waiting-for-price-list | **UNVERIFIED, site unreachable on 2026-11-30 (an independent checker got 502 on every request): re-check before any use.** Also: any price (quote and calculator only); Languages Canada list check |

## Owner decisions needed

1. **Brighton and Hove:** two rows (ISE Hove, Brighton Language College) share `citySlug` `brighton`; `St Giles Brighton` is
   already there. Decide whether Hove is shown as its own city.
2. **VanWest:** is a price with no year and no currency code acceptable once the school confirms both? Kelowna (second campus)
   is not a row.
3. **CISL, ETC, Bridge Mills:** 2027 prices are in PDFs; the Bridge Mills list says fees get a further review during 2027
   (March, June, September). CISL's 2026 archive price list goes offline after 30 November 2026, so its 2027 list is the
   current one. Decide whether to store them now or wait for the schools' confirmation.
4. **Price-list emails** (template A in `data/catalogue/REQUEST_PRICE_LISTS.md`) are needed for Brighton Language College,
   Milner and BLI; the owner must approve before anything is sent.
5. **Bridge Mills naming:** its own home page says it joined the International House World Organisation in 2025 and trades as
   Bridge Mills Galway Language Centre / International House Galway. The row keeps the name Bridge Mills, lists the
   membership as a school claim and never calls the school independent. Decide how it is named next to the existing
   International House rows.

## Before any of these can be merged

Checked with `parseCatalogueFile` (`src/server/domain/catalogue-import.ts`) on 2026-11-30:

- As shipped, the importer reads 0 rows (none is `ready`) and reports no file problem.
- The importer's row and course schemas are not strict: unknown fields are **silently dropped**. `candidate` and the course
  `ageNote` are dropped; `ageMin`/`ageMax` are what the importer keeps for ages. When a row is merged, remove `candidate` and
  keep the age wording in a note or in `ageMin`. The street address is already stored as `addressText`, which the importer keeps.
- With every row forced to `ready` (what a merge would do), 4 rows parse (VanWest, CISL, Bridge Mills, ETC) and 4 are rejected
  (ISE Hove, Brighton Language College, Milner, BLI). The cause is one rule: a course with `null` price, currency or unit fails
  `courseSchema`. **Unpriced courses must be dropped from a row before it can go ready**, and a row with no priced course is not
  ready (ISE keeps its priced General English course only; Brighton, Milner and BLI have none).
- Milner's course `minWeeks` is null for full-time (the page states the one-week minimum only for part-time). The importer
  stores null as 1 (`minWeeks ?? 1`), so set it deliberately when merging.
- Validator on the file: 8 rows, 0 violations, 3 row errors (`fee-year-missing`, VanWest), 1 row error (`identity-unverified`,
  BLI, deliberate: the site was unreachable on re-check) and 8 warnings (`no-accreditation-evidence`, every row).

## Not read or not used

No school was contacted. Skipped for this batch: Atlantic Language Galway (its current course list is mostly staff-training
courses), Bath Academy (sixth-form college; English is a side line), Limerick Language Centre (site in maintenance mode),
CES Dublin (robots.txt unreachable).
