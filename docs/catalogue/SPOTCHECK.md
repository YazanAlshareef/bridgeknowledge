# Catalogue spot-check — 2026-11-02

**Status: VERIFIED** (each page below was fetched and its text read on 2026-11-02).

What this is: for each research batch, three schools that the merge rated `ready` had their cited fee
page fetched again, and the stored numbers were compared with the page. 15 schools, 16 pages.
Batch D has only three `ready` schools, so all three were checked.

**Result: 15 MATCH, 0 MISMATCH, 0 NOT RE-CHECKABLE.** No school was moved to `needs-review` by this step.

After this check the importer's own parser was run over the merged file and demoted three of these 15 (University of Arizona CESL and both Global Village campuses) to `needs-review` because their `hoursPerWeek` is a decimal. That is about the importer's format, not a price mismatch; their MATCH results below stand.

## How it was done

- `robots.txt` of each host was fetched first and the page path was tested against the `*` rules.
  All 16 pages were allowed. Dorset's host has no robots.txt (404), which is treated as no restriction.
- `curl -sS -L -m 30 -A 'Mozilla/5.0 (compatible; fact-check)'`, at least 3 seconds between requests
  (robots.txt requests included). Every response was HTTP 200; no 403 or other refusal occurred, so there was
  nothing to work around.
- The page was turned into text (HTML stripped; `pdftotext -layout` for the two PDFs) and each stored number was
  looked up with its surrounding words, so a number only counts when it sits in the right row or column.
  A bare string hit was never accepted. Four stored figures first matched the wrong line, or not at all, and were
  re-read in their own table before being accepted: Cork's IELTS price and apartment prices, Kensington's Urbanest
  price, and UCT's weekly prices (the page writes "R 4 390" with a space as thousands separator).
- Raw page text was kept outside the repository. Only the comparison is recorded here.

## What this does not cover

- Only the price and fee pages the row cites, at most three per school. Accreditation registers, founding years,
  summaries and course descriptions were **not** re-checked in this step.
- "MATCH" means the page says what the row says today. It does not show the stored row chose the right figure from
  a tiered table; where a row stores the lowest tier as a "from" price, that is noted below.
- Some rows hold very few priced numbers, so fewer than four could be compared: Arizona (2), Auckland English
  Academy (2), La Trobe (2). That is everything those rows store, not a shortcut in the check.
- A re-fetch proves the school's page still says this today. It does not prove the school will charge it.

## Results

| Batch | School (slug)                                                       | Page fetched                                                            | Numbers compared (stored → page)                                                                                                                                                                             | Result |
| ----- | ------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| v0    | Atlas Language School, Dublin (`atlas-language-school`)             | atlaslanguageschool.com/course-fees/                                    | GE20 list price EUR 335 (1–8 wk), 305 (9–16), 275 (17+); 10% sale prices 300 / 275 / 250 shown beside them                                                                                                   | MATCH  |
| v0    | Cork English College (`cork-english-college`)                       | corkenglishcollege.com/…/CEC-Cork-English-College-2026-Price-List-2.pdf | General English 20h EUR 295 (1–4 wk, first of five tiers); Intensive 26h 360; IELTS 295; Business English 300; registration fee 75; host family 280; apartment single/private bath 300 (summer) and 330      | MATCH  |
| v0    | Impact English College, Melbourne (`impact-english-college`)        | impactenglish.edu.au/2026-intake-dates--fees.html                       | Tuition AUD 410/week; application fee 200; homestay single 410 / double 780; Iglu Flagstaff 500, Iglu City 550 (currency printed as "$"; AUD inferred, as the row says)                                      | MATCH  |
| A     | UVic English Language Centre (`uvic-english-language-centre`)       | continuingstudies.uvic.ca/elc/fees-dates                                | ELPI 12 wk CAD 4,680; summer ELPI 10 wk 3,900; Language & Culture 4 wk 1,925; application fee 150; homestay 12 wk 4,005; dorm 4 wk 2,495                                                                     | MATCH  |
| A     | Dorset College Dublin (`dorset-college-dublin`)                     | english.dorset.ie/price-list/                                           | General English morning EUR 185 (shortest tier; stored as "from"); afternoon 165; Business morning 210; registration 65; host family single 295; residence en-suite 275                                      | MATCH  |
| A     | University of Arizona CESL (`university-of-arizona-cesl`)           | cesl.arizona.edu/learn-english/intensive-english-program                | USD 3,710 per 8-week session; application fee 120                                                                                                                                                            | MATCH  |
| B     | Kensington Academy, London (`kensington-academy-of-english-london`) | kensingtonacademy.com/course-fees/ and /accommodation-fees/             | GE15 GBP 290 (1–3 wk); GE21 365; GE25 405; Penywern standard single "from" 200; homestay half-board "from" 285; Urbanest City "from" 375 (table says "Price from"; weekly unit not printed, as the row says) | MATCH  |
| B     | The London School of English (`london-school-of-english`)           | londonschool.com/information/fees/                                      | 2027 General English 24h GBP 720 (1–4 wk; the 2026 column shows 695); 5–12 wk 685; 12h mornings 495                                                                                                          | MATCH  |
| B     | International House London (`international-house-london`)           | ihlondon.com/new-price-list/                                            | 2027 table: Learn English 24 GBP 555 / 532 / 458 / 430; Learn English 20 463 / 444; Learn English 15 396 (the page also carries a 2026 table with different figures; the row correctly uses 2027)            | MATCH  |
| C     | Auckland English Academy (`auckland-english-academy`)               | english.co.nz/wp-content/uploads/2026/07/AEA-2026-Course-Fees_v2_c.pdf  | NZD 485/week (both courses); enrolment 260 one-off                                                                                                                                                           | MATCH  |
| C     | CCEL Christchurch (`ccel-christchurch`)                             | ccel.co.nz/courses/fees/                                                | General English full-time NZD 466 (2–12 wk) and 444 (13+; stored lowest as "from"); EAP1 5,592 and EAP2 6,262 per 12-week course; enrolment 265; homestay 385; residence "from" 357                          | MATCH  |
| C     | La Trobe College Australia (`la-trobe-college-australia`)           | latrobecollegeaustralia.edu.au/study-options/english/general-english/   | AUD 515/week (2026); enrolment fee 220                                                                                                                                                                       | MATCH  |
| D     | HELP English Academy, Clark (`help-english-academy-clark`)          | helpenglish.org/p/tuition-and-fees.html                                 | Tuition per 4 weeks USD 900 / 1,040 / 1,050; dorm per 4 weeks quad 600, triple 680, double 780, single 1,030                                                                                                 | MATCH  |
| D     | HELP English Academy, Baguio (`help-english-academy-baguio`)        | helpenglish.org/p/tuition-and-fees.html (same page as Clark)            | Same figures as Clark. One page serves both campuses, so this check confirms the page, not a Baguio-specific price                                                                                           | MATCH  |
| D     | UCT English Language Centre (`uct-english-language-centre`)         | uctlanguagecentre.com/enroll/booking-and-payment/price-list             | Per week, ZAR: 20 lessons 5 950 (1–3 wk) down to 4 390 (24+); 25 lessons 7 080 down to 5 100; 30 lessons 8 080 down to 5 950                                                                                 | MATCH  |

## Things the check surfaced (not mismatches)

1. **HELP Baguio and HELP Clark share one price page**, so their rows carry the same figures. If the two campuses
   differ in practice, the page does not say so.
2. **"From" is not used the same way across batches.** Cork stores EUR 295, its 1–4 week rate, with
   `priceIsFrom: true`; the school's own headline says "From EUR 295/week" but its list falls to EUR 195 for 36+
   weeks (all five tiers are stored in `priceTiers`). Dorset's EUR 185 is likewise the shortest-booking rate
   flagged "from". Batch C does the opposite and stores the lowest tier as "from" (CCEL 444). The amounts match the
   pages; the meaning of the flag differs. The validator now warns where tiers make it detectable
   (`from-price-not-lowest`), and the report lists it as a problem for the importer to resolve.
3. **Atlas shows a promotion beside the list price** (10% to 31 Dec 2026). The row stores the list price and keeps the
   sale tiers; the page agrees with both.
4. **IH London and LSE pages carry two years.** Both rows use the 2027 table, which the page confirms.
