# Batch A notes: United States, Canada, Ireland

Branch `claude/catalogue-research-a`. Data file: `schools.a.json` (same shape as v0, plus `region`, `siteStatus`, `notes`
and richer accreditation entries). Dates: facts read 2026-10-28 (US, Canada) and 2026-11-01 (Ireland); each fact group
carries its own `checkedOn`. Nothing here is for import before a reviewer reads it.

## Counts (real, not padded; target was up to 20 each)

| Country       | Schools | With a published price | Accreditation shown on an accreditor's own register |
| ------------- | ------: | ---------------------: | --------------------------------------------------- |
| United States |       9 |                      6 | 0 (CEA directory could not be read, see below)      |
| Canada        |       7 |                      6 | 7 (Languages Canada member list)                    |
| Ireland       |       5 |                      4 | 0                                                   |
| **Total**     |  **21** |                 **16** | 7                                                   |

Without a course price: US Georgia State, SFSU, Rennert; Canada Bayswater Vancouver (accommodation "from" prices only);
Ireland UCD pre-sessional.

## Sources used

- Official school sites and their own price-list PDFs (URLs on every row).
- Languages Canada member list, the accreditor's own PDF:
  https://www.languagescanada.ca/web/default/files/membership/languages-canada-membership-list.pdf (dated 21 Oct 2026).
  Seven rows are marked VERIFIED against it as Full members.
- Web search was used only to find official URLs. No aggregator or competitor text was used as a fact.

## Gaps and things I could not verify

- **CEA (US)**: the accredited-sites directory is an Airtable embed, and Airtable's robots.txt disallows `/embed/*`,
  so I did not fetch it. US accreditation entries are the schools' own claims, UNVERIFIED. Penn's own page shows a CEA
  period that ended in August 2026; Georgia State's shows a period to 2034, Arizona's to 2029.
- **Ireland**: no ACELS/QQI/Eaquals/IALC register page was opened. Galway and Dorset claim ACELS (QQI) and Eaquals; per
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
