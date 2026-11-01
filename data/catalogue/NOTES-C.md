# Catalogue batch C: Australia, New Zealand, Singapore (checked 2026-10-28 to 2026-11-01)

Data: `schools.c.json` (same shape as v0, plus `accreditationClaims`, `priceNote`, `studentLife`, `gaps`).
Research only: no database, schema, `src/` or other branch touched. Nothing here is reviewed or ready to import.

## Counts (real, not padded; target was up to 20 each)

First pass 2026-10-28; second pass 2026-11-01 added the rows marked (2).

| Country     | Records | Schools                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Australia   | 17      | ILSC Sydney, Melbourne, Brisbane, Perth, Adelaide; Melbourne English College; ELSIS Sydney; Australian Institute of Language; Langports Brisbane; Univ. of Sydney Centre for English Teaching; McGill Institute; Navitas English Sydney; Griffith English Language Institute; (2) Charlton Brown Brisbane; La Trobe College Australia; UTS College (Academic English); Academia International Melbourne |
| New Zealand | 10      | Languages International, NZLC, Auckland English Academy, Bridge International College, Seafield (all Auckland); CCEL Christchurch; Mount Maunganui Language Centre; (2) Rotorua English Language Academy; University of Auckland English Language Academy; EF Auckland                                                                                                                                  |
| Singapore   | 7       | School of Language International; EF Singapore; PSB Academy (Certificate in English Proficiency); Kaplan Higher Education Academy (Diploma in Professional Business English); (2) Canadian Education College; Spring College International; Curtin Singapore (English programs)                                                                                                                         |

Five Australian rows are one group (ILSC), one per city. Impact English College (Melbourne) is already in `schools.v0.json`, so it is not repeated.

## What counts as verified

- **New Zealand accreditation: verified on the regulator's own register.** Each NZ row's `accreditations` holds the NZQA provider page (registration date, signatory to the Pastoral Care Code, latest external evaluation rating) and the school's listing in English New Zealand's June 2026 members leaflet. The NZQA ratings are dated (2022 to 2026); re-check before display.
- **Australia and Singapore accreditation: school claims only** (`accreditationClaims`, `UNVERIFIED`, `claimedBy: school`). `accreditations` is empty for every AU and SG row.
- Prices are only stored where a school page or fee sheet states them, in the school's currency, in integer minor units. Tiered or seasonal prices are `priceIsFrom: true` with the tiers in `priceNote`. Where a page read as AUD/NZD with a bare "$", the `priceCovers` text says the currency was inferred.

## Sources checked

- Australia: each school's own site (fee pages, course pages, accreditation pages); ILSC price-list pages (the pricing-tables path its robots.txt disallows was not used).
- New Zealand: English New Zealand leaflet (englishnewzealand.co.nz, PDF read), NZQA provider pages (nzqa.govt.nz/providers/details.do), school fee pages and fee PDFs (AEA, Bridge, NZLC).
- Singapore: school sites; EF's own EduTrust and student-information pages.

## Gaps and things not verified

- **NEAS and English Australia registers could not be read.** NEAS centre-directory URLs return 404 or the home page; English Australia's robots.txt disallows automated access. No AU school's NEAS or English Australia claim is verified. CRICOS codes are as printed on the schools' own pages; the CRICOS register was not fetched.
- **Singapore EduTrust:** the SSG/SWDA directory is a script-rendered page that could not be read, so EduTrust numbers and dates (EF EDU-02-2088 to 26 Jan 2029; PSB to 13 May 2030) are the schools' own statements. Kaplan shows only the wording "4-Year EduTrust Certified" with no dates. School of Language International states no accreditation at all.
- **Not used:** English Language Company (ELC), whose robots.txt disallows AI crawlers; its fee sheet was therefore not read. No Singapore EduTrust-certified English school with a published, current English price list other than SLI was found; EF's only price form found is dated 2024-25, so no EF price is recorded.
- **Unreachable or blocked:** ABC College of English (403), Otago English Language Centre (403), Auckland Institute of Studies, Rotorua English Language Academy and Worldwide School of English (no response), International House Sydney, Oxford House, CIC, UQ ICTE (proxy 502 or no response), cpe.gov.sg (no response), Griffith, Monash, La Trobe sites (403 on robots). Not researched: University of Auckland ELA (fees only in PDFs, not read), EF Auckland, Kaplan Australia (pages redirect without fees), UNSW College (fee page toggles domestic/international).
- **Conflicts left unresolved, price null:** ELSIS (AUD 400/week on a course-dates page that still shows 2024-25 dates, versus "only $200 per week" on the home page).
- **Unit/season caveats:** CCEL 2026 weekly unit is inferred from its 2027 table; Mount Maunganui page read is the 2027 list; ILSC pages carry both a 2026 and a 2027 list and the first block was read as 2026; Melbourne English College says fees "include materials" yet lists a materials fee.
- Founding years only where a school page says so (Languages International 1978, CCEL 1991, ELSIS 1991, AIL 2012, Langports 2004).
- Student-life facts are limited to what pages state (activity calendars, campus location, add-on activities). No reviews, ratings, student counts, success rates or testimonials were used.
- Arabic label text is still `AWAITING_NATIVE_READ`.

## Second pass (2026-11-01): additions and what was still not possible

- New Zealand: the remaining English New Zealand members whose sites load were added (RELA with NZQA register checked; ELA and EF Auckland). English New Zealand members still not added: ABC College of English (403), University of Otago English Language Centre (403), Auckland Institute of Studies and Worldwide School of English (no response), LSI Education (left out as a chain/agency-style site, not read). NZ rows with an NZQA page: all except the University of Auckland ELA (a university unit; English New Zealand listing only).
- Australia: Charlton Brown, La Trobe College, UTS College and Academia were added from their own fee pages. Charlton Brown's NEAS wording refers to its high-school preparation programme only; this is recorded as a narrow claim. Academia's price is a 2026 promotion (list price AUD 270). Not added: Clinton English, Smart English, Nova Institute, Albright, Acknowledge (sites did not respond); ACU and CQUniversity (403); Embassy English (403); EC Australia (no AU price rows found); Kaplan Australia; Taylors College Sydney and Monash College (foundation programmes rather than English courses, not researched).
- Singapore: Canadian Education College, Spring College International and Curtin Singapore were added. CEC and Spring publish no fees on the pages read, so prices are null. JCU Singapore's English Language Preparatory Program was not added: the site returned a bot-check page (403). EduTrust remains school claims only (the directory is not readable).
- No visa or student-pass wording is recorded; some Singapore schools advertise student-pass support, which is not stated here as a fact about approval.
- The target of 20 per country was not reached; the shortfall is real, not padded.
