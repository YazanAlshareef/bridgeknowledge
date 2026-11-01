# Batch D notes (Philippines, South Africa, Malaysia)

Researched 2026-11-01. Data in `schools.d.json`. Everything below is what was actually opened; nothing is filled from memory.
Status: READY_FOR_REVIEW_NOT_FOR_IMPORT. The target of 20 per country was **not** reached and was not padded.

## Counts (rows)

| Country      | Rows | Notes                                                                                                                                |
| ------------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Philippines  | 4    | 3 schools (3D Academy, Cebu International Academy, HELP English Academy = 2 campus rows). Priced: 3D, HELP.                          |
| South Africa | 13   | The 12 institutions in English South Africa's own directory, Avenue English counted per city. Priced: UCT only.                      |
| Malaysia     | 6    | Cambright (language centre), 3 university foundations (Nottingham, Heriot-Watt, UNITAR), INTI and APU English pages (identity only). |

## Sources used

- Official school sites (see `sourceUrls` per row).
- Philippines: TESDA-CAR page "Institutions in Benguet" lists HELP English Language Program among language TVIs.
  The TESDA per-school pages (`tesda.gov.ph/Tvi/sch?sch=N`) load their content with JavaScript, so nothing could be read from them.
- South Africa: English South Africa (ESA) member directory, https://englishsouthafrica.com/discover-schools/. This is an industry association, not a state register.
- Malaysia: programme codes (MQA/...) as printed on the schools' own pages.

## Accreditation is a claim, not a finding

- ESA membership = listed in ESA's directory (opened). Not an inspection report; not DHET/SAQA/Umalusi registration.
- No DHET, SAQA, Umalusi or MQA register entry was opened for any school (DHET, SAQA, Umalusi hosts did not answer; MQA/MyQuest register URLs were not found).
- English Access Gauteng (QCTO, DHET), Good Hope Studies (IALC, Eaquals), IH Cape Town ("QE accredited") are the schools' own claims as repeated by ESA or the school site; the accreditors' own lists were not checked.
- TESDA: only HELP has a TESDA-listed program (regional page, Baguio). 3D's "government accreditation" names no body.

## Unreachable or blocked (not worked around)

- Philinter (philinter.com) and PINES (pinesacademy.com): HTTP 403 Cloudflare challenge.
- SMEAG (smeag.com): TLS certificate expired; not fetched.
- CPILS: official site (cpils.jp) is Japanese only; no English facts verified, so no row.
- Easy English Centre (Pretoria), Good Hope Studies, IH Johannesburg own sites: connection failed or 503; rows rely on the ESA listing page.
- Stellenbosch University (su.ac.za) and University of Johannesburg (uj.ac.za): 403 challenge. Wits Language School URL redirected to a Wits Plus short-courses page; not read.
- Many Philippine schools (EV Academy, CBOA, Genius, JIC, Wales, others) had no official site found, only agency pages, which are not sources.

## Facts not verified

- All prices are exactly as published on the cited page on 2026-11-01; none were cross-checked.
- Philippines: 3D's Intensive ESL and other tables, CIA's fees, HELP's local-fee (peso) table, any visa/SSP details.
- Cebu/Clark/Baguio: whether any school is halal-certified or has prayer facilities. 3D's site says "Halal-friendly meals"; a search snippet said it is not halal-certified; neither was confirmed.
- South Africa: all accommodation prices (UCT lists options only), registration fee amounts, class sizes (ESA's own page for Avenue Cape Town says 12 in one place and 10 in another, so none stored).
- Malaysia: city/campus for the three foundations; whether the foundation fees' asterisks apply; no Malaysian accommodation data; INTI and APU rows are identity only.
- Gulf-student relevance is not verified for any row. Only site features were noted: Arabic pages (HELP, Cambright, UCT), Saudi Arabia in 3D's student list, an Arab-agency portal link at CIA.
- Year founded: only where a school or ESA page states it. Avenue English gives June and July 2011 in two places.

## Compliance notes

- No visa promises. Cambright's site mentions EMGS submissions; that is the school's statement only.
- No ELS. No marketing text copied; summaries are paraphrased. No images downloaded.
- robots.txt read for 3D, CIA, HELP (blogspot), UCT, Cambright; none disallow the pages read. Terms of use not read for any school.
