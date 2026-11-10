# Catalogue round 2 notes (batch B2: United Kingdom, Malta, Cyprus)

Checked 2026-11-09. Data: `schools.b2.json`, new schools only (none already in `schools.merged.json`). Built from `origin/main` (`ba4aeac`). No database, migration or `src/` change. Rows were run through `pnpm catalogue:validate` as test copies: no row error and no importer rejection; the only dataset violations are the missing `countries` and `cities` entries that the merge step adds.

## Counts

| Country | New rows | Notes                                                                                                                                      |
| ------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Malta   | 4        | Maltalingua (2026), International House Malta (2027), Gateway School of English (2027), English Path Malta (2026). Each prints a year.     |
| UK      | 5        | Lewis School of English (2026), Rose of York (effective 1 Jan 2026), University of Liverpool ELC (2026/27), Lancaster (2027), Kent (2027). |
| Cyprus  | 0        | No new school with a price printed on its own page. See below.                                                                             |

Every course row carries `feeYear`, the page or PDF it was read on, and `checkedOn`. Money is integer minor units in the school's own currency. Where a page prints totals by length, the weekly tiers are the printed totals divided by the weeks (exact only; stated in `priceCovers`). A "from" flag is used only for accommodation, where the lowest date band is stored.

## Source of the Malta licence check

The ELT Council's own list of licensed schools (eltcouncil.gov.mt, printable PDF dated 2026) names Maltalingua, International House Malta, Gateway School of English and English Path Malta. It shows no licence number or expiry, so these are recorded as register listings (VERIFIED), not as licence numbers. Wording from each school is kept as a separate claim. (The host in the v0 and batch B notes, eltcouncil.edu.mt, was the wrong domain.)

## Read from images, re-check by a person

- **Gateway School of English:** the 2027 price list PDF has no text layer. Prices were read from rendered pages 3 and 4 on 2026-11-09.
- **English Path:** the Malta page (page 10 of 16) has a jumbled text layer. Prices were read from a rendered image. Merged cells print one 24-35 and 36+ price for two courses at once; both are stored.

## Malta schools on the ELT Council list that were not recorded

- Price not printed or not readable on the school's own page: ACE English Malta (no prices on the site), GV Malta English Centre (price lists sit behind a download-manager link, not worked around), EF Malta (ef.com page 404), BSC Learners Malta, Cross College, EEC-ITIS, Ascencia, Future Focus, Unilang, London School of Commerce (no price page found or checked), English Domain (script-only page).
- Blocked or unreachable: A Class Academy (403), ETI Malta (403), Malta University Language School (403), Zeth English Malta (not reachable).
- Already in `schools.merged.json`: BELS, Cavendish, Alpha, AM, Easy, ClubClass, ESE, IELS, inlingua, Sprachcaffe, NSTS, EC, Berlitz ELA.

## UK

- Priced and dated pages found and read: the five rows above.
- Not recorded: Britannia School, Anglotec, Eurospeak (price figures not read on the school's own page this pass); University of Leeds, BCU, Strathclyde, Nottingham (pre-sessional pages exist; fees not read this pass; Nottingham's 2027/28 column read "TBC" in a search snippet only).
- Not reachable or no readable text: Studio Cambridge, Cambridge Academy, Bell, Hampstead, Wimbledon School, Frances King (no connection); King's Oxford (script-only); Concorde (403); britishcouncil.org (403, so every British Council claim stays a claim).
- Rose of York is on Oxford Street, London, not York.

## Cyprus (no new rows)

- The CYQAA list of accredited English Language Foundation programmes holds about 30 institutions. Those already in `schools.merged.json`: UNIC, Neapolis, Alexander, City Unity, UCLan, Frederick, Mesoyios, Intercollege, Casa, InterNapa, Bayswater.
- CDA College: its fees page printed no figures. Philips College and Larnaca College: no fee page found for the English foundation programme. KES, Global College and Ledra: 403. University of Limassol, American University of Cyprus, European University Cyprus (page 404), CBS, FreshArt, Limassol College, American College, Atlantis, Cyprus Academy of Art, CTL: no connection or no programme page found.
- Language schools: English Sunny School and English Study Centre Limassol: no own-site price page found (aggregator and PDF-hosting sites are not sources). Bayswater is already in the merged file.

## Not recorded on purpose

Visa-document and visa-appointment service fees (IH Malta, English Path, Kent), eco-tax notes, junior, family, teacher-training, online and one-to-one prices, and optional insurance. Promotional wording on the Lewis and Rose of York sheets is flagged in `priceCovers`; list prices are stored.
