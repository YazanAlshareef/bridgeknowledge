# Catalogue spot-check — 2026-11-02

**Status: VERIFIED** (each page below was fetched and its text read on 2026-11-02).

What this is: for each research batch, three schools that the merge rated `ready` had their cited fee
page fetched again, and the stored numbers were compared with the page. 15 schools, 16 pages.
Batch D has only three `ready` schools, so all three were checked.

**Result: 15 MATCH, 0 MISMATCH, 0 NOT RE-CHECKABLE.** No school was moved to `needs-review` by this step.

After this check the importer's own parser was run over the merged file and briefly demoted three of these 15 (University of Arizona CESL and both Global Village campuses) because their `hoursPerWeek` is a decimal. That concerned the importer's format, not a price mismatch; they are `ready` again (hours stored as null, nothing rounded) and their MATCH results below stand.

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

# Round 2 — the rest of the first-load set (2026-11-02)

**Status: VERIFIED** (each page fetched and read on 2026-11-02, after the round-1 pages above).

The first-load set in [VALIDATION_REPORT.md](./VALIDATION_REPORT.md) was re-picked after the importer check and the
source fixes. Of its 35 schools, 15 had been checked in round 1 (including Arizona CESL); the other **18** were checked here, and the two Global Village campuses had not been checked at that point, same rules
(robots.txt first, `curl -sS -L -m 30 -A 'Mozilla/5.0 (compatible; fact-check)'`, 3 s apart, every response HTTP 200,
no refusal to work around). Together with round 1 that is **33** schools compared with a live page. (An earlier version of this line said all 35 first-load schools had been checked. That was wrong: Global Village Victoria and Calgary had joined the set after round 1 and had not been fetched. They were fetched on 2026-11-03; see Round 3.)

**Result: 18 MATCH, 0 MISMATCH.** No school was moved to `needs-review` by this step.

Four stored figures first matched a neighbouring row and were re-read in their own row before being accepted:
Languages International homestay with private bathroom, Mount Maunganui IELTS course, Rotorua IELTS, and NZLC's
upper tiers.

| Batch | School (slug)                                                                  | Numbers compared (stored → page)                                                                                                                                    | Result |
| ----- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| A     | International House Dublin (`international-house-dublin`)                      | General English EUR 170 per week, "Prices from"                                                                                                                     | MATCH  |
| A     | Liffey College (`liffey-college-dublin`)                                       | Part-time mornings EUR 150/week, afternoons 120; Leevin Hostel shared room EUR 196 (2027, range 196–210)                                                            | MATCH  |
| A     | Dalhousie English in Canada (`dalhousie-english-in-canada`)                    | 4-week immersion CAD 4,950 (tuition and materials)                                                                                                                  | MATCH  |
| A     | University of Calgary ELP (`ucalgary-english-language-program`)                | Semester CAD 4,650; Academic Communication Certificate 4,975; 4-week intensive 2,025; application fee 200                                                           | MATCH  |
| A     | University of Ottawa (`uottawa-english-intensive-program`)                     | Fall 2026 session CAD 6,985                                                                                                                                         | MATCH  |
| A     | Pitt ELI (`pitt-english-language-institute`)                                   | Full-time USD 6,640 per term; part-time 1,328; fee 150                                                                                                              | MATCH  |
| A     | DCU International Academy (`dcu-international-academy`)                        | Short-term EUR 310/week; IELTS prep 2,480; pre-sessional (June 2027) 3,800; Work & Study 5,750; registration/materials 165; host family 294/week; DCU residence 322 | MATCH  |
| B     | Oxford School of English (`oxford-school-of-english`)                          | Morning 15 GBP 355/week; Morning 20 421; Intensive 30 526; Standard IELTS 750/week                                                                                  | MATCH  |
| v0/B  | EC Malta (`ec-english-malta`)                                                  | "Prices start at" EUR 300 / 410 / 495, and 5,760 for the Academic Year                                                                                              | MATCH  |
| B     | ESE Malta (`ese-european-school-of-english-malta`)                             | EUR 250 "starting price per week"                                                                                                                                   | MATCH  |
| C     | Bridge International College (`bridge-international-college`)                  | NZD 7,800 and 8,400 per course (25 h/week); enrolment 260                                                                                                           | MATCH  |
| C     | Languages International Auckland (`languages-international-auckland`)          | NZD 495/week full-time and 395 part-time (2026); registration 275; homestay 400 and 425 (private bathroom); Quest on Eden "from" 1,270                              | MATCH  |
| C     | Mount Maunganui Language Centre (`mount-maunganui-language-centre`)            | NZD 455/week (standard season); part-time 395; IELTS preparation 495/week; registration 275                                                                         | MATCH  |
| C     | NZLC Auckland (`nzlc-auckland`)                                                | NZD 480 (1–11 wk) / 470 (12–23) / 460 (24–35) / 450 (36+) per week                                                                                                  | MATCH  |
| C     | Rotorua English Language Academy (`rotorua-english-language-academy`)          | NZD 460 / 440 / 410 (intensive) and 430 / 410 / 390 (Mon–Thu); part-time mornings 345; enrolment 250; homestay 320                                                  | MATCH  |
| C     | Seafield School of English (`seafield-school-of-english`)                      | NZD 390/week daytime; admin fee 250 (page prints "$"; NZD inferred, as the row says)                                                                                | MATCH  |
| C     | University of Auckland ELA (`university-of-auckland-english-language-academy`) | NZD 515/week (2–11 wk); registration 320; Academic English 10 weeks 6,200; homestay 406                                                                             | MATCH  |
| C     | ILSC Sydney (`ilsc-sydney`)                                                    | AUD 460 / 440 / 420 per week by length; afternoon 380; part-time 400; registration 250; homestay half board 415                                                     | MATCH  |

The length tiers added to the merged dataset (`merge-fixes.json`) were read against the pages as follows. Every tier
was seen for Dorset, CCEL, NZLC and Rotorua. For UCT only the first and last tiers were seen on the page; the three
middle tiers come from the row's own text. For the University of Auckland only the first tier (NZD 515, 2–11 weeks) was
seen; its 12+ week tier (505) comes from the row's own text. Griffith's two tiers (AUD 470 up to 25 weeks, 440 from 26)
also come from the row's own text and were not re-fetched; Griffith is not in the first-load set.

# Round 3 — the data audit re-checks (2026-11-03)

**Status: VERIFIED** (each page fetched and read on 2026-11-03; robots.txt read first, 3 s apart, every response HTTP 200, no refusal worked around). These pages were re-read to settle findings of the independent data audit of PR #46.

| School (slug)                                                                             | Page                                                                                       | What the page says (stored → page)                                                                                                                                        | Result and consequence                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Charlton Brown (`charlton-brown-brisbane`)                                                | charltonbrown.edu.au/course/general-english/                                               | International tuition $280 a week in 12-week blocks; "Additional Fees: Enrolment Fee: $250" in the Brisbane campus table (page prints "$"; AUD inferred, as the row says) | MATCH on tuition. The enrolment fee was **missing** from the row; stored now as 25,000 minor units and re-checked. The row stays ready.                                                                                                                                                                   |
| Global Village Victoria and Calgary (`global-village-victoria`, `global-village-calgary`) | gvenglish.com fee booklet PDF ("2026", updated 14 Apr 2026, one booklet for both campuses) | Weekly tuition for 20 / 25 / 30 lessons: 1–11 weeks $395 / 415 / 440; 12–23 weeks $375 / 390 / 415; 24+ weeks $355 / 375 / 395; registration fee $175                     | MATCH on every number. **Demoted**: the booklet is the 2026 list and says registrations for 2027 studies received on or before 31 Oct 2026 are charged 2026 fees; that date has passed and no 2027 list is on the page. The "from" flag no longer sits on the highest tier (tiers recorded; exact basis). |
| CU Boulder IEC (`cu-boulder-international-english-center`)                                | colorado.edu/center/iec/dates-prices-2026-2027                                             | 8-week session tuition $4,270; mandatory charges $130 (page total $4,400)                                                                                                 | MATCH. `minWeeks` corrected from 4 to 8 because the page labels this price an 8-week session. Stays ready.                                                                                                                                                                                                |
| Ohio University OPIE (`ohio-university-opie`)                                             | ohio.edu/cas/opie/programs-courses/english-only/costs                                      | "2025-26 Estimated Instruction Fees": class tuition $6,750 (15 weeks), $1,800 (4 weeks); "check OPIE by July 15 for the latest information for 2025-2026"                 | Numbers MATCH, but the page is the 2025-26 estimate. **Demoted** as stale.                                                                                                                                                                                                                                |
| Wilkes ELC (`wilkes-university-english-language-center`)                                  | wilkes.edu English Language Center programme page                                          | "$5,200 per semester, plus fees"; 15 weeks (fall and spring), 10 weeks (summer)                                                                                           | Number MATCHES. **Demoted**: the semester length varies and the fees were not read.                                                                                                                                                                                                                       |
| UTS College (`uts-college-academic-english`)                                              | utscollege.edu.au/how-to-apply/program-fees                                                | Academic English A$640 a week (2026) and A$660 (2027)                                                                                                                     | MATCH. **Demoted**: the stored 2026 fee is superseded by a published 2027 fee.                                                                                                                                                                                                                            |
| ILSC Perth (`ilsc-perth`)                                                                 | ilsc.com/language-schools/price-list/perth                                                 | 2026 full-time morning: $460 (1–11 weeks), $440 (12–23), $420 (24+); a 2027 list on the same page; 2026 fees valid for registrations received 1 Jan–31 Dec 2026           | MATCH on the morning ladder (evening not read). **Demoted** with the other four ILSC campuses, Languages International and CCEL, whose stored 2026 fees sit beside a published 2027 list.                                                                                                                 |
| HELP English Academy, Clark and Baguio                                                    | helpenglish.org/p/tuition-and-fees.html                                                    | Local fees are set by the Philippine government, paid in cash at the school office, shown in pesos (e.g. "1,410 PHP") and calculated by length of stay                    | The row note said "pesos" but not the code or the basis; both are now stated.                                                                                                                                                                                                                             |

Not re-fetched in this round: Curtin Singapore and EC Malta (demoted from what their own price text and the round-2 read already show: a per-unit price before GST, and "Prices start at" with no unit). **Georgia State** `iep.gsu.edu` answered a Cloudflare challenge (HTTP 403) even for robots.txt, so its "Program Costs" lead could not be followed; nothing was worked around and the school stays waiting for a price list.
