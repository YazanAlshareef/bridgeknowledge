# Candidate schools, batch 1

Researched 2026-11-30 (branch `daily/schools-candidates-1`). **Nothing here is loadable.** Every row is `needs-review` or
`waiting-for-price-list`; no row is `ready`, and `data/catalogue/schools.merged.json` was not touched. A Claude Code session
has to merge a row into the merged file (and a person has to read it) before it can reach the load.

`batch-1.json` has the same wrapper and row shape as `schools.merged.json` (`version`, `countries`, `cities`, `schools`), so
`pnpm catalogue:validate data/catalogue/candidates/batch-1.json` runs on it. Result on 2026-11-30: 8 rows, 0 violations, 3
row errors (all `fee-year-missing`, VanWest) and 5 warnings (`no-accreditation-evidence`).

## What the fields mean

- Same as the merged file: `slug`, `name`, `type`, `city`, `citySlug`, `region`, `country`, `websiteUrl`, `summaryEn`,
  `yearFounded`, `accreditations` / `accreditationEntries`, `courses`, `sourceUrls`, `checkedOn`, `confidence`, `loadStatus`,
  `loadStatusReason`, `notes`, `robotsAndTerms`, `provenance`.
- New on candidates (not in the merged shape): `candidate: true`, `address` (street address as printed on the school's own
  page), `agesNote` (unused, kept null), and `ageNote` inside a course (age or minimum age only where the page states it).
- `priceAmountMinor` is an integer in minor units; `priceCovers` says what the school printed, in which document, and that it
  is **reported by the school**. Prices were read only from the school's own page or its own price PDF.
- Every accreditation or registration is `UNVERIFIED`: it is what the school says. No register was read.
- `summaryAr` is absent (only ready rows need it).
- `cities` lists only the seven cities these rows need (none was in the merged file's city list).

## What is missing

| School                                   | Status                 | Missing                                                                                     |
| ---------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------- |
| ISE Hove (Hove, UK)                      | needs-review           | accreditation register read; week-range tiers (table has only 9 booking lengths)            |
| Brighton Language College (Brighton, UK) | waiting-for-price-list | price: the fee PDFs sit behind a redirect loop for automated requests (not bypassed)        |
| VanWest College (Vancouver, Canada)      | needs-review           | fee year (page prints none) and currency (page prints only `$`; CAD assumed)                |
| CISL (San Diego, USA)                    | needs-review           | CEA register check by hand (its directory disallows automated access); accommodation prices |
| Milner (Perth, Australia)                | waiting-for-price-list | any price; accreditation scheme (only CRICOS codes stated); IELTS and Cambridge pages       |
| Bridge Mills (Galway, Ireland)           | needs-review           | Eaquals and QQI register checks                                                             |
| ETC, Wellington campus (New Zealand)     | needs-review           | NZQA register check; other three campuses not separate rows                                 |
| BLI Montreal (Canada)                    | waiting-for-price-list | any price (quote and calculator only); Languages Canada list check                          |

## Owner decisions needed

1. **Brighton and Hove:** two rows (ISE Hove, Brighton Language College) share `citySlug` `brighton`; `St Giles Brighton` is
   already there. Decide whether Hove is shown as its own city.
2. **VanWest:** is a price with no year and no currency code acceptable once the school confirms both? Kelowna (second campus)
   is not a row.
3. **CISL, ETC, Bridge Mills:** 2027 prices are in PDFs; the Bridge Mills list says fees are reviewed in March, June and
   September 2027. Decide whether to store them now or wait for the schools' confirmation.
4. **Price-list emails** (template A in `data/catalogue/REQUEST_PRICE_LISTS.md`) are needed for Brighton Language College,
   Milner and BLI; the owner must approve before anything is sent.
5. **Bridge Mills** joined the International House network in 2025 (its own home page). Check how it should be named next to
   the existing International House rows.

## Not read or not used

No school was contacted. Skipped for this batch: Atlantic Language Galway (its current course list is mostly staff-training
courses), Bath Academy (sixth-form college; English is a side line), Limerick Language Centre (site in maintenance mode),
CES Dublin (robots.txt unreachable).
