# Batch A2 notes (round 2): United States, Canada, Ireland

Branch `claude/catalogue-research-a2`, cut from `origin/main` at `ba4aeac`. Data: `schools.a2.json` (row shape as in
`data/catalogue/sources/schools.a.json`, plus per-course `feeYear` / `feeYearNote` and a per-school `readiness` block).
Everything was read on 2026-11-09. Only schools not in `schools.merged.json` (any status) are included, and none of
ELS, ILAC, Bellerbys, Embassy. Nothing has been run through `scripts/validate-catalogue.ts`; the readiness flag below is
my own reading of its rules, not its output.

## Counts

| Country       | Rows | Candidate ready | Not ready (reason)                                                |
| ------------- | ---: | --------------: | ----------------------------------------------------------------- |
| United States |    6 |               2 | 4: no price year printed (3), year only implied by session names  |
| Canada        |    3 |               2 | 1: fee table is for Fall 2025 and the programme is being replaced |
| Ireland       |    3 |               2 | 1: fee tables print no year                                       |
| **Total**     |   12 |           **6** | 6                                                                 |

Ready candidates: Temple TCALC, FIU ELI (both print 2026-2027), English Path Toronto (valid 1 Jan to 31 Dec 2026),
TMU English Boost (2026 intake), IBAT College Dublin (2026 intakes), University of Galway pre-sessional (2027 dates,
offer holders only). Each still lacks something (see each row's `readiness.reason`), usually an enrolment fee label,
hours per week or accommodation prices.

Not ready, and why: UT Austin (year implied only by session names), Florida Atlantic, Colorado State (labelled
"estimated expenses"), West Florida, Centennial ELL (Fall 2025), ISI Dublin (no year on adult tables).

Far fewer than 12 per country: most schools I could reach either print no price, print no year, or were already in the
merged file. I did not pad.

## What I could not read, and why

- **Blocked or refused (not worked around):** George Brown College (403 "Access Denied"), Brock University (403 challenge
  page, first pass), `eli.ufl.edu` (TLS verification failed through the proxy), Embassy (excluded by brief).
- **No response:** `international.unt.edu` (UNT tuition page; a search listing exists but the host did not answer),
  `uttyler.edu`, `mnsu.edu`.
- **Price on a page I could read but no price year:** the four US rows and ISI Dublin above.
- **Not opened:** Bridge Mills Galway Language Centre (no official site found); Mount Royal University LEAP (fee schedule
  is per course for degree students, not clearly an English programme price); SAIT, MacEwan and NAIT English programmes
  (only domestic fees or other programmes surfaced); Kaplan and EC (prices load by script; already in merged anyway).
- **Accreditation:** no register was opened for any row. CEA's directory is an Airtable embed whose robots.txt disallows
  `/embed/*`. Languages Canada membership is VERIFIED for English Path, TMU and Centennial against the member list dated
  21 Oct 2026 (the PDF from my batch A work). Colorado State's CEA statement is the school's claim. No row says
  "official" or "recognised".
- **Politeness:** every request in this round went through a helper that waits 3 seconds before fetching. I read
  `robots.txt` for ibat.ie, englishpath.com, universityofgalway.ie, studyinireland.ie and the CEA site; not for every host.
  The helper never retries a refused host.
- **Interpretation risks:** English Path's homestay table lost its column headings in text extraction, so its homestay
  price is "from" and UNVERIFIED. ISI's morning/afternoon columns were checked by arithmetic against the printed
  extra-week prices. TMU's weekly hours are the midpoint of a printed 25 to 30 range. IBAT's list is the overseas/first
  visa list only.
- No photos, ratings, rankings or testimonials were recorded; summaries are my own words.
