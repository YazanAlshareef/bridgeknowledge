# Catalogue batch C2: Australia, New Zealand, Singapore (checked 2026-11-11 to 2026-11-15)

Data: `schools.c2.json`. Research only: no database, schema or `src/` touched. Nothing here is reviewed. New schools only (none of these slugs are in `schools.merged.json`).

## Counts (real, not padded)

| Country | Rows | Candidate-ready | Not ready |
| --- | --- | --- | --- |
| Australia | 7 | 6 | 1 |
| New Zealand | 2 | 2 | 0 |
| Singapore | 1 | 0 | 1 |
| **Total** | **10** | **8** | **2** |

Rows: BROWNS Melbourne, Brisbane, Gold Coast (one group, one row per city; adult price lists for 2026 and 2027, every length tier, homestay); TAFE SA English Language Centre (Adelaide); Adelaide University English Language Centre; RMIT University Pathways English Language (Melbourne); SCU College General English (Gold Coast); Massey University College English (Auckland); University of Waikato College English (Hamilton); LSBF Singapore Weekly General English.

"Candidate-ready" means: a price, a printed year or date, a currency, and a length basis, as far as reading the page can tell. `pnpm catalogue:validate` was run on this file (2026-11-15) as a source file: its only errors are the merge-stage fields a source file lacks (`loadStatus`, numeric `version`) plus `fee-year-missing` on LSBF (not ready, as stated). The first run's `accommodation-fee-year-mismatch` and `enrolment-fee-zero` findings were fixed (2027 accommodation rows dropped, TAFE SA 'no enrolment fee' stored as null with its label). Warnings left: no-accreditation-evidence, campus-clone (BROWNS), inferred-price-basis, promotional-price (TAFE SA). The merge step still has to assign `loadStatus`. Extra fields used: `priceTiers`, `enrolmentFeeLabel`, `priceEffective`, `seasonalPrices`, `mandatoryFees`, `included`, `startDates`, `candidateReady`, `notReadyReason`; the importer may reject unknown keys, strip them first if so.

## Not ready (listed, not hidden)

- SCU College (Gold Coast): the 2026 price is stated only for "15 weeks or less" (AUD 460 a week; currency "$" only, AUD inferred); the 16+ week line on the page is a 2025 figure ($420), so the lowest 2026 tier is unknown.
- LSBF Singapore: SGD 650 (incl. GST) for one week, but the page prints no year or date and no application fee amount. A search snippet had shown SGD 545 earlier, so the figure has changed; check again before use.

## Facts to know when reading rows

- Currency: where a page prints only "$" the row says AUD is inferred (TAFE SA, SCU). RMIT prints "AU$", Browns "Australian dollars", Adelaide "AUD$", NZ pages "NZ$".
- TAFE SA's AUD 325 a week is a promotion for applications up to Term 4 2027; the page states the published rate as $415.
- Seasonal (low/high) prices: none stated on any page read. Browns prices step down by length, not season.
- Accreditation: no register was read. TAFE SA's "only government-owned English Language Centre in South Australia" is its own claim. No NEAS/English Australia/English New Zealand claims were recorded because none were found on the pages read. CRICOS codes are as printed by the schools, unchecked.
- Browns accommodation: homestay stored for 2026 and 2027; the many student-apartment lists were not stored.
- Hours per week are not printed for Browns, Adelaide or Massey General English (null).

## What could not be read, and why

- University of Otago English Language Centre: 403 on robots.txt and fee page. Skipped.
- Nelson English Centre: its robots.txt blocks AI crawlers (ClaudeBot, anthropic-ai and others). Skipped; one fee page was fetched before the robots file was read and nothing from it is stored.
- Ara (Christchurch) 2026 international fees PDF: the URL returned an HTML error page, not a PDF. Not read.
- British Council Singapore: connection errors (502/empty reply). Not read.
- Tasmanian College of English (Hobart): proxy 502. Not read.
- SAIS Foundational Academic English (Singapore): the page returned 404 and it is a school-programme, not a language school. Skipped.
- University of Canberra College: its English page returned a PDF, not read.
- Victoria University (Melbourne) English: page 404. Wintec, UCOL, Whitireia: English certificates priced as whole-course totals in PDFs or listings, not a weekly price on their own site; not added.
- Shafston: fee sheet found only as a Q1 2026 agent PDF "effective until 31 Mar 2026" (outdated); not added. Signet, Box Hill, Elizabeth Institute and LIHE appear only on a third-party aggregator; not used.
- Singapore: no further EduTrust language school with a current own-site price list was found beyond LSBF, so the country is far below the 12-row ceiling. The shortfall is real.

## Conduct

robots.txt read before each site (results in each row's `robotsAndTerms`); at least 3 seconds between requests; no blocks worked around; no marketing text copied.
