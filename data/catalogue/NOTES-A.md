# Batch A notes: United States, Canada, Ireland

Branch `claude/catalogue-research-a`. Data file: `schools.a.json` (same shape as v0, plus `region`, `siteStatus`, `notes`
and richer accreditation entries). Dates: facts read 2026-10-28 (US, Canada) and 2026-11-01 (Ireland); each fact group
carries its own `checkedOn`. Nothing here is for import before a reviewer reads it.

## Counts (real, not padded; target was up to 20 each)

| Country       | Schools | With a published course price | Accreditation shown on an accreditor's own register |
| ------------- | ------: | ----------------------------: | --------------------------------------------------- |
| United States |      15 |                             9 | 0 (CEA directory could not be read, see below)      |
| Canada        |       9 |                             8 | 9 (Languages Canada member list)                    |
| Ireland       |      11 |                             9 | 4 (QQI TrustEd Ireland announcement, 5 Aug 2026)    |
| **Total**     |  **35** |                        **26** | 13                                                  |

First pass (2026-10-28 / 2026-11-01): 21 schools. Second pass (2026-11-01): 14 more (US 6, Canada 2, Ireland 6).

Without a course price: US Georgia State, SFSU, Rennert, Toledo, Kansas (per credit hour only), LSI Boston; Canada
Bayswater Vancouver (accommodation "from" prices only); Ireland UCD pre-sessional, UCC Language Centre (price tables
not readable in the page text; housing prices are stored).

## Sources used

- QQI news item of 5 Aug 2026 naming the first five TrustEd Ireland authorised English providers (Bridge Mills Galway
  Language Centre, Emerald Cultural Institute, International House Dublin, Liffey College, Patrick's English Academy):
  https://www.qqi.ie/news/qqi-announces-the-first-english-language-education-providers-authorised-to-use-trusted-ireland
  Four of the five are in the file (VERIFIED). Bridge Mills Galway Language Centre is not: its own site was not found
  (search returned only aggregators; guessed domains did not respond).

- Official school sites and their own price-list PDFs (URLs on every row).
- Languages Canada member list, the accreditor's own PDF:
  https://www.languagescanada.ca/web/default/files/membership/languages-canada-membership-list.pdf (dated 21 Oct 2026).
  Seven rows are marked VERIFIED against it as Full members.
- Web search was used only to find official URLs. No aggregator or competitor text was used as a fact.

## Gaps and things I could not verify

- **CEA (US)**: the accredited-sites directory is an Airtable embed, and Airtable's robots.txt disallows `/embed/*`,
  so I did not fetch it. US accreditation entries are the schools' own claims, UNVERIFIED. Penn's own page shows a CEA
  period that ended in August 2026; Georgia State's shows a period to 2034, Arizona's to 2029.
- **Ireland**: ACELS, Eaquals and IALC registers were not opened; only the QQI TrustEd announcement was. Galway and Dorset claim ACELS (QQI) and Eaquals; per
  this folder's README, ACELS recognition has been replaced by QQI's voluntary TrustEd Ireland scheme, so do not show
  these as official. DCU and Everest show ILEP, which is the list of programmes eligible for the study-and-work visa,
  not a quality accreditation. The English Education Ireland member directory is script-loaded; not read.
- **Currency not named**: Bayswater Vancouver's "$" prices are stored as CAD, marked UNVERIFIED.
- **Expired or forward-dated prices**: Galway's 2026 price list says valid until 31 Oct 2026 (expired at check time).
  Calgary's course prices sit under a "2027-2028" heading. Penn and UVic show 2027 dates.
- **Not found on pages read**: Georgia State tuition; SFSU everything but identity; Rennert amounts (fees page showed
  none); housing prices for most US university programmes; founding years for most rows (left null, never inferred).
- Global Village: one fee booklet covers Victoria and Calgary; I applied the same tuition ladder to both rows.
- Penn minimum weeks (7) is read off published session dates, not stated.
- Gulf-student suitability is not claimed for any row: no source I opened says so.

- **Second pass specifics**: Delfin's weekly prices already include a 20% promotion (valid to 30 Nov 2026), so they are not
  list prices. Emerald's prices are from its 2025 adult list (no later list found). Ole Miss and Ohio University housing
  figures are the schools' own estimates. Renison's Winter 2027 tuition (CAD 5,300) is a sum of a deposit and a remaining
  amount. `brocku.ca` returned a 403 challenge page; `ecu.edu` 403; UT Tyler, Minnesota State Mankato and Iowa did not give
  readable pages; Colorado State and Oregon cost pages were not usable. Kaplan's own price list is JavaScript-driven.
- The KU Applied English Center states fees per credit hour only, which the schema cannot hold.

## Unreachable or refused hosts (not worked around)

- `eli.ufl.edu`: TLS certificate verification failed through the proxy (not bypassed).
- No response at all: `ali.ucsd.edu`, `www.language.berkeley.edu`, `www.celop.bu.edu`, `eli.iastate.edu`, `ieibu.ku.edu`,
  `elc.uh.edu`, `iel.umn.edu`, `www.stafford-house.com`, `iep.colostate.edu`, `eli.byu.edu`, `www.cmcenglish.com`,
  `www.stmarys.ca`, `eli.dal.ca`, `www.emeraldculturalinstitute.com`, `www.delfinenglish.ie`. Several of these were
  guessed host names, so "no response" may only mean the name was wrong.
- `www.embassyenglish.com`: 403. `www.umass.edu/cie/`: 403. `dce.ie`: 429 (rate limited, not retried).
- `www.flsintl.com`: reachable but returned no readable text (script-built page).
- Emerald Cultural Institute: only a 2024 price list turned up, so it is not included.

## Not in this batch on purpose

Schools already in `schools.v0.json` (Kaplan, ILSC, EC, Atlas, Cork English College, Embassy, Impact) and ELS (excluded).
