# Catalogue v0 research (Part 1)

## Summary (10 lines, 2026-10-25)

1. Nothing in `schools.v0.json` may be imported until a reviewer has read it; `loadStatus` marks each school.
2. **First load (ready):** Cork English College, Atlas Dublin, EC Malta. Impact Melbourne is also ready, owner to confirm.
3. EC Malta has "from" prices only; Atlas and EC have no accommodation prices.
4. Irish schools: Eaquals listing verified; their ACELS claims are NOT shown as official (QQI's voluntary TrustEd Ireland scheme; neither school is among the first five authorised, decisions on more applications expected Q4 2026).
5. **ELS: excluded for now** (owner): 10 campuses, none match seeded cities, no-reuse and no-linking terms.
6. **Waiting for a written price list:** Kaplan, ILSC, Embassy English. Drafts are in `REQUEST_PRICE_LISTS.md` (EN, AR awaiting native read).
7. **Excluded:** ILAC (ceased operations), Bellerbys (now a foundation-programme provider, no fees).
8. UK has no priced school; Canada has verified accreditation (ILSC, Kaplan) but no prices.
9. Money is integer minor units in each school's own currency; "from", tiers and promotions are noted in the row.
10. Skipped and recorded as TODO: validation script, mapper re-check, media candidates.

Status labels: **VERIFIED** = fetched or run and output read. **REPORTED** = someone said it.
**UNVERIFIED** = nobody checked.

## Honest state (updated 2026-10-25, second session)

The first session could not reach any host. After the owner opened Network access, hosts were
retested (VERIFIED). **Answered:** commons.wikimedia.org, upload.wikimedia.org, creativecommons.org,
www.englishuk.com, www.languagescanada.ca (302), www.englishaustralia.com.au, www.neas.org.au, www.qqi.ie,
www.feltom.com, www.bellerbys.com, www.kaplaninternational.com, www.atlaslanguageschool.com,
www.corkenglishcollege.ie, www.ecenglish.com, www.ilac.com, www.ilsc.com, www.els.edu.
**Did not answer / blocked:** www.mei.ie (403), www.cea-accredit.org (403), www.embassyenglish.com (403),
www.britishcouncil.org (no response), www.eltcouncil.edu.mt (no response). A 403 means the site
refuses automated requests; it was not worked around, so MEI, CEA, Embassy English, British Council
and ELT Council facts are UNVERIFIED.

**Researched with prices:** Cork English College, Atlas Language School (Dublin), EC Malta ("from" prices), ELS Language Centers (USD, 10 campuses, city decision needed). **Identity and accreditation only, no prices:** Kaplan London (prices load by script), ILSC Toronto (prices only on a path its robots.txt disallows; Languages Canada membership VERIFIED), Bellerbys Global (now a university-foundation provider; recommend dropping). **Blocked:** Embassy English (403). English Australia's robots.txt disallows all automated access, so Australian accreditation was not checked and no Australian school has verified data. Each row has
source URLs, a check date and a VERIFIED/UNVERIFIED mark per fact group. **Excluded:** ILAC (its own
site says it ceased operations). Site terms of use were not read for any school;
robots.txt was read and respected (ILSC disallows its pricing-tables path, which is not fetched).

### Findings that change the plan

1. **Irish accreditation has changed.** Both Irish schools say on their own sites that they are
   ACELS-recognised. QQI's announcement of 5 Aug 2026 describes TrustEd Ireland as a voluntary scheme
   that English language providers are invited to apply to. Its first five authorised English providers do not include either school; QQI says further applications are under review, with decisions expected in Q4 2026.
   Their ACELS claims are recorded as claims, UNVERIFIED. What IS verified is their listing on
   Eaquals' own accredited-members page. Do not label them "state recognised".
2. **Prices have more structure than the schema holds.** Cork prices fall with course length
   (tiers) and Atlas shows a 10% promotion beside a list price. The schema has one price per
   course. Suggested import: one `courses` row per school-published course at the list price
   with `price_is_from = true` where tiers exist, tiers kept in `price_note`.
3. **Several schools publish only "prices start at"** (EC Malta) or no accommodation prices at all
   (Atlas, EC Malta). Those are stored as "from" or left empty, never guessed.
4. **One company, several cities.** Atlas and EC are chains. Rows are per city school.
5. **Founding years** are stated on the sites for all three (Cork 1978, Atlas 2003, EC Malta 1991);
   Cork's comes from its price list wording "since 1978".

### Added in the third pass (2026-10-25)

- **Impact English College (Melbourne), Australia:** AUD price list read on its own site; CRICOS
  provider code 02995B is REPORTED (the school's own pages only; the CRICOS register page is disallowed by its
  robots.txt and was fetched once in error, see the data file). It is a registration to enrol international
  students, not a quality accreditation. NEAS / English Australia UNVERIFIED (NEAS directory pages
  returned 404; English Australia disallows automated access).
- **Terms and robots notes** are stored per school under `robotsAndTerms`. **ELS has a no-reuse clause**:
  its Terms of Use allow personal, non-commercial use only and forbid linking to its sites without
  written permission. We use facts in our own words, but get ELS's written permission before showing
  that row or linking to ELS. Kaplan, ILSC and Bellerbys terms were not read.
- **UK:** no priced UK school yet. Five UK sites tried quickly were unreachable or showed no fees.
  This is a gap, not a finding about those schools.
- **Recommended first load (priced and checked):** Cork English College, Atlas Dublin, EC Malta,
  Impact Melbourne, then ELS only after written permission. Ask Kaplan, ILSC and a UK school for
  price lists in writing to reach 8.

## Candidate schools (choice from general knowledge; see the status above for which are now researched)

| Slug                  | Destination(s)             | Type                               | Why a candidate                                                                       |
| --------------------- | -------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------- |
| bellerbys             | UK                         | pathway college                    | Pathway/foundation focus gives a second school type; UK accreditor registers allowed. |
| embassy-english       | UK, USA, Australia         | language school                    | Multi-country chain; UK and US registers allowed.                                     |
| kaplan-international  | UK, USA, Australia, Canada | language school                    | Large chain; several registers allowed.                                               |
| atlas-language-school | Ireland                    | language school                    | Irish school; MEI and QQI registers allowed.                                          |
| cork-english-college  | Ireland                    | language school                    | Second Irish school, different city (Cork already seeded).                            |
| ec-english            | Malta, UK, USA             | language school                    | Only Malta candidate; ELT Council and FELTOM allowed.                                 |
| ilac                  | Canada                     | language school                    | Languages Canada register allowed.                                                    |
| ilsc                  | Canada, Australia          | language school                    | Adds Australia; NEAS and English Australia allowed.                                   |
| els-language-centers  | USA                        | university-pathway language centre | US accreditor CEA allowed; second school type.                                        |

Destinations covered: UK, Ireland, Malta, Canada, Australia, USA (6). Types: language school,
pathway college, university-pathway centre. "Clearly published prices" is **not checked**.
Drop any candidate whose prices or register entry cannot be verified.

## Schema fit (src/server/db/schema/catalog.ts, read 2026-10-25, VERIFIED)

| Research field                                                  | Where it goes                                                                                               | Fits?                                                                                                                                                                                                                                            |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| slug, name, websiteUrl, yearFounded                             | `schools.slug/name/website_url/year_founded`                                                                | Yes                                                                                                                                                                                                                                              |
| summaryEn                                                       | `schools.summary`                                                                                           | Yes (Arabic: `description` is one text column, no AR column on schools)                                                                                                                                                                          |
| city, country                                                   | `cities` (+`countries`), `schools.city_id`                                                                  | Yes if the city is seeded. Seeded: London, Manchester, Brighton, Edinburgh, Oxford, Dublin, Cork, Galway, Toronto, Vancouver, Montreal, Sydney, Melbourne, Brisbane, Sliema, St Julians, Boston, San Diego, New York. Others need a `cities` row |
| accreditation name                                              | `schools.accreditations text[]`                                                                             | Name only                                                                                                                                                                                                                                        |
| accreditation register URL, what the register shows, check date | none                                                                                                        | **No**                                                                                                                                                                                                                                           |
| sourceUrls, checkedOn, confidence                               | none                                                                                                        | **No**                                                                                                                                                                                                                                           |
| "Not yet an official partner" label                             | none                                                                                                        | **No**                                                                                                                                                                                                                                           |
| course title, type                                              | `courses.name`, `course_type` (enum of 8)                                                                   | Yes; every course needs one enum value                                                                                                                                                                                                           |
| CEFR level                                                      | `courses.min_english_level`                                                                                 | Partly (one minimum level, no range)                                                                                                                                                                                                             |
| hours/week                                                      | `courses.lessons_per_week`                                                                                  | **No** (lessons, not hours)                                                                                                                                                                                                                      |
| duration range                                                  | `min_weeks`, `max_weeks`                                                                                    | Yes                                                                                                                                                                                                                                              |
| price + currency + unit                                         | `price_amount_minor` (integer NOT NULL), `price_currency`, `price_unit` (per_week / per_course / per_night) | Yes when the price is clear                                                                                                                                                                                                                      |
| unclear / "from" price                                          | `price_amount_minor` is NOT NULL                                                                            | **No**: no "unknown", no "from" flag                                                                                                                                                                                                             |
| what the price covers / conditions                              | none                                                                                                        | **No**                                                                                                                                                                                                                                           |
| enrolment fee                                                   | `enrolment_fee_minor`                                                                                       | Yes                                                                                                                                                                                                                                              |
| accommodation                                                   | `accommodations` (same price columns, same gaps)                                                            | Partly                                                                                                                                                                                                                                           |
| image URL, alt, caption                                         | `school_images.url/alt/caption`, `schools.cover_image_url/alt`                                              | Yes                                                                                                                                                                                                                                              |
| image author, licence, licence URL, attribution, source page    | none                                                                                                        | **No**                                                                                                                                                                                                                                           |
| city (destination) photo                                        | `school_images` is per school                                                                               | **No** home; cities has no image                                                                                                                                                                                                                 |

## Smallest schema change (proposal only, NO migration made)

1. `schools`: add `provenance jsonb` (sourceUrls, checkedOn, per-group confidence,
   accreditation evidence list with register URL) and `partner_status text not null default 'not_partner'`
   with a CHECK. The label text is rendered from `partner_status` + `checked_on` in the i18n files,
   not stored per row. Put `checked_on date` as its own column since the label needs it.
2. `courses` and `accommodations`: add `price_is_from boolean not null default false`,
   `price_note text`, `source_url text`, `checked_on date`. Add `hours_per_week integer` on `courses`.
3. `school_images`: add `author`, `licence`, `licence_url`, `attribution`, `source_url` (nullable, all
   required together when licence is set by a CHECK). Only needed if media candidates are used.
4. No schema change for unclear prices: **do not import** a course whose price is unclear.

## API shape (src/app/api/v1/schools, src/server/services/school-search.types.ts, VERIFIED)

`GET /api/v1/schools` returns `SchoolSearchResult`; the detail route returns `SchoolDetailResult`
(`courses`, `accommodations`, `images`, `accreditations: string[]`). The types list fields
explicitly, so **new columns are not returned until added to the types and the mapper** in
`school-search.service.ts`. Mapping if the change above is made: `partnerStatus` and `checkedOn`
on school summary and detail; `provenance` and image `licence/author/attribution` on detail only;
`priceIsFrom`, `priceNote`, `hoursPerWeek` on `CourseSummary`/`AccommodationSummary`. The existing
`prices[]` ("lowest price per currency and unit") must not present a "from" price as an exact one.

## The 20 demo schools and foreign keys (VERIFIED by reading the schema)

- `applications.school_id` is **ON DELETE RESTRICT**: deleting a school with any application fails.
  `admissions.ts` also references schools with no cascade (default: restrict).
- `shortlist_items`, `conversations`, `school_memberships`, `courses`, `accommodations`,
  `school_images` are **CASCADE**: a hard delete silently destroys saved shortlists and messages.
- Recommendation: **archive, never delete.** Existing field: `schools.status`
  (`publication_status`: `draft | published | archived`). Search only returns `published`.
  Set demo schools to `archived`, and their courses/accommodations to `archived`.
- Trap to check in Part 2: `prepare-database.ts` runs the demo seed only on an empty catalogue
  and uses `onConflictDoNothing`, so archived rows are not re-published; confirm in a real run.

## Not verified / blocked

Everything about the nine schools: prices, courses, accreditations, founding years, descriptions,
robots.txt and terms, and whether any site blocks fetching. No Wikimedia Commons image checked.
No site was seen to block fetching; none could be reached at all.

## Draft email (not sent; the owner sends it)

Subject: Permission to use your school's photos on Bridge Knowledge

Dear [Name],

Thank you for agreeing to work with Bridge Knowledge. We would like to show your school's own
photographs on your page on our website and app, next to your published course information.

Could you confirm in writing that we may use the photographs and logo you send us (or that you
point us to), for the purpose of presenting your school on Bridge Knowledge, in the web and
mobile versions? Please tell us who should be credited, whether there are images we must not use
(for example photos of students under 18), and whether permission can be withdrawn by written notice.

We will not use any image until we have your reply.

Kind regards,
[Name], Bridge Knowledge
