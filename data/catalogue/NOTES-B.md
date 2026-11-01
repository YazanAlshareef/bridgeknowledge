# Catalogue batch B notes (United Kingdom, Malta, Cyprus)

Checked 2026-10-28 to 2026-11-01. Data: `schools.b.json` (same shape as v0 plus `officialSiteFetch`, `notes`).
Nothing here is for import until a reviewer reads it. No database, migration, `src/` or other branch was touched.

## Counts (real, not padded; the target was up to 20 per country)

| Country | Records | Notes                                                                                                                                   |
| ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Malta   | 13 + EC | EC Malta included by reference to v0 only. 13 new = all other FELTOM members (14 listed, incl. EC). Not 20: FELTOM lists only 14.       |
| UK      | 10      | Limited by time and by sites that block automated fetching; many more English UK / Accreditation UK centres exist and were not studied. |
| Cyprus  | 7       | 6 English Language Foundation programmes (CYQAA list) + 1 language school. Few Cyprus language schools have a readable official site.   |

## Sources checked

- Malta: FELTOM members list and member pages (feltom.com); Eaquals accredited-members page (eaquals.org); each school's own site where reachable.
- UK: English UK course-finder profiles (englishuk.com); school sites (kensingtonacademy.com, londonschool.com, ihlondon.com, nacelesl.co.uk, cavendishschool.com, stgiles-international.com, ilcentres.com); Eaquals list.
- Cyprus: CYQAA public list of accredited English Language Foundation programmes (dipae.ac.cy); university/college programme pages; bayswater.ac.

## Priced (from the school's own page)

Kensington Academy (courses + accommodation, GBP), The London School of English (2027 weekly fees), IH London (2027 weekly fees), Cavendish Valletta (apartment rooms only), ESE Malta (one "starting price per week"), City Unity College Nicosia (annual tuition). Everything else has no price recorded.

## Sites that blocked or failed (not worked around)

- HTTP 403: britishcouncil.org (Accreditation UK list not checkable, so every British Council claim is UNVERIFIED), alphaschoolmalta.com (Cloudflare), amlanguage.com, easysl.com, regents.ac.uk, kescollege.ac.cy, concorde-uk.com, embassyenglish.com.
- Unreachable: eltcouncil.edu.mt, englishcentres.co.uk (Twin), letslearnenglish.org (Islington), several Cyprus language-school domains.
- euc.ac.cy foundation page returned 404; European University Cyprus is on the CYQAA list but not recorded.
- englishstudycentre.com (Limassol) answered but returned no readable text.

## Could not verify

- All "British Council accredited" claims; all claims of IALC, Quality English, Oxford Quality, FDSV, DIN CERTCO, RALSA.
- Founding years that come only from FELTOM-page text (Clubclass 1999, NSTS 1963, Alpha 1991, AM 1987) are school claims.
- Malta: ELT Council licences (host unreachable). Cavendish Malta start year. Course lists and prices for Berlitz ELA, IELS, inlingua, Sprachcaffe, Clubclass, NSTS.
- English UK profile data (class size, ages, fee bands) has no date shown; fee bands were NOT recorded as prices.
- A search-engine snippet claimed a UCLan Cyprus fee of EUR 6,500; not on the page opened, not recorded.
- Gulf-student suitability is not established by any source; none is claimed.

## Rules followed

Own-words summaries; no ratings, reviews, success rates or student counts; no visa or approval wording; no ELS; no images downloaded.

## Second pass (2026-11-01)

New blocked or empty sites: ul.ac.cy, auc.ac.cy, ctleurocollege, cbs.ac.cy, freshart, limassolcollege, americancollege, atlantis and cyprusacademyofart (no connection); globalcollege.ac.cy and ledra.ac.cy (403); ukla.co.uk, ucl.ac.uk language centre and ox.ac.uk (403); kingsoxford.com and oxfordhouse.com answered with no readable text; studiocambridge, cambridgeacademy, Bell, Hampstead, Wimbledon, Frances King and several others did not connect.
LSI was not used (named as a non-source in the v0 brief). Oxford School of English accommodation weekly prices are in its PDF price list but the labels did not extract, so none are recorded. Casa College's EUR 5,000 has no stated unit or inclusions.
Cyprus CYQAA list still holds institutions not recorded: European University, University of Limassol, American University of Cyprus, CDA, Larnaca College, Philips, KES, Global, Ledra, City Unity (recorded), and others whose pages were unreachable or did not show programme details.
