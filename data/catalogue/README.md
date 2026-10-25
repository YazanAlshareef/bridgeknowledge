# Catalogue v0 research (Part 1)

Status labels: **VERIFIED** = fetched or run and output read. **REPORTED** = someone said it.
**UNVERIFIED** = nobody checked.

## Honest state: no school facts were collected

This session's network blocked every host on the owner's list (22 of 22 refused at the
proxy with `CONNECT 403`, checked 2026-10-25 with `curl`). A second fetch route also failed
(`getaddrinfo ENOTFOUND www.bellerbys.com`). The allow-list appears not to have reached this
session (it was probably started before the change). **VERIFIED:** the refusals.
**Cause: UNVERIFIED** (assumed stale session).

So `schools.v0.json` holds **candidates only**: names and the official-site URL the owner
allowed, with every fact group empty and UNVERIFIED. Nothing may be imported from it.
No price, accreditation, founding year or description was written from memory.

Hosts reachable: none. Hosts to allow again (start a NEW session after saving):
commons.wikimedia.org, upload.wikimedia.org, creativecommons.org, www.britishcouncil.org,
www.englishuk.com, www.languagescanada.ca, www.englishaustralia.com.au, www.neas.org.au,
www.mei.ie, www.qqi.ie, www.feltom.com, www.eltcouncil.edu.mt, www.cea-accredit.org,
www.bellerbys.com, www.embassyenglish.com, www.kaplaninternational.com,
www.atlaslanguageschool.com, www.corkenglishcollege.ie, www.ecenglish.com, www.ilac.com,
www.ilsc.com, www.els.edu. Also likely needed (not on the list): the schools' own
`robots.txt` is on the same hosts, fine; a school's price pages may sit on a sub-host
(e.g. a `book.` or `apply.` host). Record those if a fetch redirects there.

## Candidate schools (choice is from general knowledge, UNVERIFIED; picked because the owner allowed their host)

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
