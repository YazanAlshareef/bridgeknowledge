# School page v2: what it uses, and what is still missing

**Update (PR #45, migrations 0024 and 0025, on main):** the catalogue now carries a price
basis, source and checked-on date, price tiers and promotions, start dates (`intakes`, with an
`intakeNote`), and structured requirements (`requirements`: note in both languages, placement
test, documents). The school page shows start dates, placement test, documents and the note
when a school published them, and says "not published by the school" when it did not. Items 1,
2 and 3 below are therefore provided; the rest are still missing.

No migration is written here. This is the list for whoever writes 0024, in the
order the school page would use each field. Everything below the line "Missing"
is shown today as "Not published by the school" or "None yet", never invented.

## Used today (existing fields)

| Section                        | Fields                                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Header, fact strip, sticky bar | `schools.name`, city, country, `yearFounded`, lowest prices (currency + unit), lessons, weeks, level |
| Courses and fees               | `courses.*`: name, type, lessons, min/max weeks, price amount + currency + unit, enrolment fee       |
| Accommodation                  | `accommodations.*`: type, price + unit, female/male only                                             |
| Entry requirements             | `courses.minEnglishLevel`, `minAge`, `maxAge`                                                        |
| Accreditation (a CLAIM)        | `schools.accreditations[]`, shown as "Reported by the school"                                        |
| Links                          | `schools.websiteUrl` (checked by `safeWebsiteUrl`)                                                   |
| Gallery                        | `school_images` (url, alt NOT NULL, caption, position); tier-2 photos only with written permission   |
| City photo                     | `src/lib/city-photos.ts` (a data file, not the database)                                             |

## Missing (needed for a complete page)

1. **Price last checked.** `courses.price_checked_at timestamptz` (and the same on
   accommodation). The page would print "Prices checked on 3 Nov 2026". Today it
   cannot, so it says prices are the school's own and may change.
2. **Start dates (intakes).** A `course_intakes` table: `course_id`, `starts_on date`,
   optional `ends_on`, `weekdays_only boolean`, `places_note text`. Today: "Start
   dates are not published by the school yet."
3. **Structured entry requirements beyond level and age.** `courses.requirements_note_en/ar text`
   (documents, placement test, minimum weeks for a visa). Today only CEFR level and age.
4. **Accreditation as three states.** `school_accreditations` rows replacing the
   text array: `body_name`, `status` enum (`claimed`, `verified`), `verified_on date`,
   `verified_by_user_id`, `source_url`, and a separate `registration_number` +
   `registration_register` (for example CRICOS) for government registers. The page
   already has the three labelled slots; only the first is filled.
5. **Campus and location.** `schools.address_text`, `latitude`, `longitude`
   (a map is optional, an address line is not), `campus_description_en/ar`, and
   `distance_to_centre_km`. Today the page only has the city.
6. **School-specific FAQ.** `school_faqs` (`school_id`, `question_en/ar`, `answer_en/ar`,
   `position`). Today the four questions are about how the platform works.
7. **Sources.** `school_sources` (`school_id`, `label`, `url`, `kind`, `retrieved_on`)
   so each fact can link to where it came from, beyond the school's website.
8. **Opening hours or contact for questions** (`contact_email`, `contact_hours`), only
   if the school agrees to publish them.
9. **Arabic text for school fields.** `schools.summary_ar`, `description_ar`,
   `courses.name_ar`, `description_ar`, `accommodations.*_ar`. Today school text is
   shown in the language the school wrote it, isolated with `<bdi>`.
10. **Photo permission record.** `school_images.permission_reference text` and
    `permission_on date`, so a tier-2 photo cannot be inserted without a recorded
    written permission.

## Not collected, on purpose

International-student counts, ratings, reviews, "recommended" badges and partner
claims: nothing we can verify, so nothing we show (AGENTS.md product rules).
