import { relations, sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  ACCREDITATION_KINDS,
  CONFIDENCE_LEVELS,
  HTTPS_URL_PATTERN,
  PARTNER_STATUSES,
  PRICE_BASES,
  SOURCE_KINDS,
} from "@/server/domain/catalogue";

import {
  accommodationTypeEnum,
  cefrLevelEnum,
  courseTypeEnum,
  priceUnitEnum,
  publicationStatusEnum,
} from "./enums";
import { users } from "./identity";

const httpsPattern = sql.raw(`'${HTTPS_URL_PATTERN}'`);

/** `('a','b')` for a CHECK ... IN list, built from a vocabulary array. */
const inList = (values: readonly string[]) =>
  sql.raw(`(${values.map((v) => `'${v}'`).join(", ")})`);

/** `column is null or column ~ https pattern`. */
const httpsOrNull = (column: unknown) =>
  sql`(${column} is null or ${column} ~ ${httpsPattern})`;

/** Study destinations. Seeded reference data, not user-generated. */
export const countries = pgTable("countries", {
  /** ISO 3166-1 alpha-2, lowercase. */
  code: char("code", { length: 2 }).primaryKey(),
  nameEn: text("name_en").notNull(),
  nameAr: text("name_ar"),
  slug: text("slug").notNull().unique(),
  isStudyDestination: boolean("is_study_destination").notNull().default(true),
});

export const cities = pgTable(
  "cities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryCode: char("country_code", { length: 2 })
      .notNull()
      .references(() => countries.code, { onDelete: "restrict" }),
    nameEn: text("name_en").notNull(),
    nameAr: text("name_ar"),
    slug: text("slug").notNull(),
  },
  (table) => [
    uniqueIndex("cities_country_slug_unique").on(table.countryCode, table.slug),
    index("cities_country_idx").on(table.countryCode),
  ],
);

/** A language school or college listed on the platform. */
export const schools = pgTable(
  "schools",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    cityId: uuid("city_id")
      .notNull()
      .references(() => cities.id, { onDelete: "restrict" }),
    summary: text("summary"),
    description: text("description"),
    websiteUrl: text("website_url"),
    /** Accreditation bodies, e.g. British Council, IALC. Claims, not proof. */
    accreditations: text("accreditations").array().notNull().default([]),
    yearFounded: integer("year_founded"),
    /**
     * The single lead photograph, denormalised onto the school so that a list
     * of sixty search results needs no join to the gallery. "Exactly one" is a
     * column; a `is_cover` flag on `school_images` would need a partial unique
     * index to say the same thing and could still be satisfied by zero rows.
     */
    coverImageUrl: text("cover_image_url"),
    /** Alt text for the cover. Required whenever a cover is set — see the check. */
    coverImageAlt: text("cover_image_alt"),
    /** Arabic text for the school, written or checked by a native reader. */
    summaryAr: text("summary_ar"),
    descriptionAr: text("description_ar"),
    /**
     * Bridge Knowledge's relationship to the school (D-0072). Defaults to
     * `public_information`: the page was built from what the school publishes.
     * The importer never changes it on an existing school.
     */
    partnerStatus: text("partner_status")
      .notNull()
      .default("public_information"),
    /** Provenance of the school record as a whole. */
    sourceUrl: text("source_url"),
    checkedOn: date("checked_on", { mode: "string" }),
    confidence: text("confidence"),
    /** Street address as the school prints it. A map is optional, this is not. */
    addressText: text("address_text"),
    mapUrl: text("map_url"),
    latitude: numeric("latitude", { precision: 9, scale: 6 }),
    longitude: numeric("longitude", { precision: 9, scale: 6 }),
    /** Contact the school agreed to publish. Business contact only. */
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    contactNote: text("contact_note"),
    status: publicationStatusEnum("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("schools_city_idx").on(table.cityId),
    check(
      "schools_partner_status_valid",
      sql`${table.partnerStatus} in ${inList(PARTNER_STATUSES)}`,
    ),
    check(
      "schools_confidence_valid",
      sql`${table.confidence} is null or ${table.confidence} in ${inList(CONFIDENCE_LEVELS)}`,
    ),
    check("schools_source_url_https", httpsOrNull(table.sourceUrl)),
    check(
      "schools_source_needs_checked_on",
      sql`${table.sourceUrl} is null or ${table.checkedOn} is not null`,
    ),
    check(
      "schools_verified_needs_source",
      sql`${table.confidence} is distinct from 'verified' or ${table.sourceUrl} is not null`,
    ),
    check("schools_map_url_https", httpsOrNull(table.mapUrl)),
    check(
      "schools_coordinates_valid",
      sql`(${table.latitude} is null) = (${table.longitude} is null) and (${table.latitude} is null or (${table.latitude} between -90 and 90 and ${table.longitude} between -180 and 180))`,
    ),
    check(
      "schools_contact_email_shape",
      sql`${table.contactEmail} is null or ${table.contactEmail} ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'`,
    ),
    check(
      "schools_arabic_not_blank",
      sql`(${table.summaryAr} is null or length(btrim(${table.summaryAr})) > 0) and (${table.descriptionAr} is null or length(btrim(${table.descriptionAr})) > 0)`,
    ),
    index("schools_status_idx").on(table.status),
    // An image a screen reader cannot announce is not an accessible image, and
    // alt text that is optional is alt text that does not get written. The
    // database, not a form validator, is what makes that non-negotiable.
    check(
      "schools_cover_image_alt_required",
      // `cover_image_alt is not null` is not redundant. A CHECK passes when its
      // expression evaluates to NULL, and `length(btrim(null)) > 0` is NULL —
      // so without the explicit null test a cover with no alt text slips
      // straight through. Verified by tests/integration/schema-constraints.
      sql`(${table.coverImageUrl} is null and ${table.coverImageAlt} is null) or (${table.coverImageUrl} is not null and ${table.coverImageAlt} is not null and length(btrim(${table.coverImageAlt})) > 0)`,
    ),
  ],
);

/**
 * A school's photo gallery.
 *
 * ## Why a table rather than a jsonb column on `schools`
 *
 * A gallery entry is a record with structure — a URL, alt text, a caption and
 * a place in an order — not an opaque blob, and four things follow from that:
 *
 * 1. **Invariants are enforceable.** `alt` can be NOT NULL and non-blank. The
 *    equivalent inside a jsonb array is a trigger or nothing, and in practice
 *    it is nothing (see the review checklist: invariants belong in the
 *    database, not only in TypeScript).
 * 2. **One image changes with one UPDATE.** Reordering or re-captioning inside
 *    a jsonb array means reading the whole array, editing it in the
 *    application and writing it back — a lost update the moment two school
 *    staff edit the gallery at once.
 * 3. **It matches every other one-to-many here.** Courses and accommodation
 *    are tables. A gallery that is a column would be the odd one out for no
 *    gain.
 * 4. **Images grow attributes.** Credit and licence for a photographer's work,
 *    a moderation status, dimensions for layout stability. Each of those is a
 *    column here and a migration script over every row there.
 *
 * The cost is one join on the detail page, which is why the cover image — the
 * only image a *list* needs — stays denormalised on `schools`.
 */
export const schoolImages = pgTable(
  "school_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    /** Describes the photograph for screen readers. Never blank. */
    alt: text("alt").notNull(),
    /** Visible caption. Optional — unlike alt text, it is decoration. */
    caption: text("caption"),
    /**
     * Ascending display order. Deliberately NOT unique per school: a unique
     * constraint would make reordering a gallery impossible without deferring
     * it, since the swap passes through a duplicate. Ties break on `id`.
     */
    position: integer("position").notNull().default(0),
    /**
     * Permission record. A photograph the school did not give us in writing
     * does not belong here; when one is recorded, the reference, licence and
     * date travel together (see the check). Legacy rows have none.
     */
    permissionReference: text("permission_reference"),
    licence: text("licence"),
    attribution: text("attribution"),
    permissionOn: date("permission_on", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "school_images_permission_complete",
      sql`${table.permissionReference} is null or (length(btrim(${table.permissionReference})) > 0 and ${table.licence} is not null and length(btrim(${table.licence})) > 0 and ${table.permissionOn} is not null)`,
    ),
    index("school_images_school_position_idx").on(
      table.schoolId,
      table.position,
    ),
    // A school cannot list the same photograph twice; also what makes the
    // image seed idempotent, matching the accommodations convention.
    uniqueIndex("school_images_school_url_unique").on(
      table.schoolId,
      table.url,
    ),
    check("school_images_alt_not_blank", sql`length(btrim(${table.alt})) > 0`),
    check("school_images_position_non_negative", sql`${table.position} >= 0`),
  ],
);

/**
 * Links a school-role user account to the school it may administer.
 *
 * A school user has no authority over any school it is not a member of; this
 * table is the authorisation basis for every school-side write.
 */
export const schoolMemberships = pgTable(
  "school_memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** `owner` may manage members; `staff` may only handle applications. */
    membershipRole: text("membership_role").notNull().default("staff"),
    /**
     * A claim grants nothing until an administrator approves it (D-0022).
     * `pending` on registration; `active` once approved; `rejected` stays as
     * a record so the same account cannot silently re-claim.
     */
    status: text("status").notNull().default("pending"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedByUserId: uuid("decided_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("school_memberships_unique").on(table.schoolId, table.userId),
    index("school_memberships_user_idx").on(table.userId),
    check(
      "school_memberships_role_valid",
      sql`${table.membershipRole} in ('owner', 'staff')`,
    ),
    check(
      "school_memberships_status_valid",
      sql`${table.status} in ('pending', 'active', 'rejected')`,
    ),
    index("school_memberships_status_idx").on(table.status),
  ],
);

/**
 * A course offered by a school.
 *
 * Money is stored as an integer in the currency's minor unit (e.g. fils,
 * pence, cents) alongside an ISO 4217 code. Never use floating point for
 * prices — see docs/DECISIONS.md D-0005.
 */
export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    courseType: courseTypeEnum("course_type").notNull(),
    description: text("description"),
    lessonsPerWeek: integer("lessons_per_week"),
    minWeeks: integer("min_weeks").notNull().default(1),
    maxWeeks: integer("max_weeks"),
    minAge: integer("min_age"),
    maxAge: integer("max_age"),
    minEnglishLevel: cefrLevelEnum("min_english_level"),
    priceAmountMinor: integer("price_amount_minor").notNull(),
    priceCurrency: char("price_currency", { length: 3 }).notNull(),
    priceUnit: priceUnitEnum("price_unit").notNull().default("per_week"),
    /** One-off enrolment fee, charged in the same currency. */
    enrolmentFeeMinor: integer("enrolment_fee_minor").notNull().default(0),
    /**
     * False when the school has not published an enrolment fee. The fee is then
     * stored as 0 (so old arithmetic still works) but it is NOT "free": every
     * display and every quote must say "not published" (see the check).
     */
    enrolmentFeePublished: boolean("enrolment_fee_published")
      .notNull()
      .default(true),
    /**
     * What the stored price means (`exact`, `from`, `estimate`); null on rows
     * that predate provenance. A row that declares a basis must also say where
     * the price came from and when it was checked (see the check).
     */
    priceBasis: text("price_basis"),
    priceNote: text("price_note"),
    priceSourceUrl: text("price_source_url"),
    priceCheckedOn: date("price_checked_on", { mode: "string" }),
    priceConfidence: text("price_confidence"),
    /** Timetabled hours per week, when the school publishes hours not lessons. */
    hoursPerWeek: integer("hours_per_week"),
    /** A time-limited reduced price. Both the price and its end date, always. */
    promoPriceMinor: integer("promo_price_minor"),
    promoEndsOn: date("promo_ends_on", { mode: "string" }),
    promoNote: text("promo_note"),
    /** Free text about start dates ("every Monday") beside `course_intakes`. */
    intakeNote: text("intake_note"),
    requirementsNoteEn: text("requirements_note_en"),
    requirementsNoteAr: text("requirements_note_ar"),
    /** Null = the school does not say. */
    requiresPlacementTest: boolean("requires_placement_test"),
    requiredDocuments: text("required_documents").array().notNull().default([]),
    status: publicationStatusEnum("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("courses_school_slug_unique").on(table.schoolId, table.slug),
    index("courses_type_idx").on(table.courseType),
    index("courses_price_idx").on(table.priceCurrency, table.priceAmountMinor),
    check(
      "courses_price_non_negative",
      sql`${table.priceAmountMinor} >= 0 and ${table.enrolmentFeeMinor} >= 0`,
    ),
    check(
      "courses_week_range_valid",
      sql`${table.minWeeks} >= 1 and (${table.maxWeeks} is null or ${table.maxWeeks} >= ${table.minWeeks})`,
    ),
    check(
      "courses_unpublished_fee_is_zero",
      sql`${table.enrolmentFeePublished} or ${table.enrolmentFeeMinor} = 0`,
    ),
    check(
      "courses_price_basis_valid",
      sql`${table.priceBasis} is null or ${table.priceBasis} in ${inList(PRICE_BASES)}`,
    ),
    check(
      "courses_price_confidence_valid",
      sql`${table.priceConfidence} is null or ${table.priceConfidence} in ${inList(CONFIDENCE_LEVELS)}`,
    ),
    check(
      "courses_price_basis_needs_provenance",
      sql`${table.priceBasis} is null or (${table.priceSourceUrl} is not null and ${table.priceCheckedOn} is not null)`,
    ),
    check("courses_price_source_https", httpsOrNull(table.priceSourceUrl)),
    check(
      "courses_hours_positive",
      sql`${table.hoursPerWeek} is null or ${table.hoursPerWeek} > 0`,
    ),
    check(
      "courses_promo_complete",
      sql`(${table.promoPriceMinor} is null) = (${table.promoEndsOn} is null)`,
    ),
    check(
      "courses_promo_below_price",
      sql`${table.promoPriceMinor} is null or (${table.promoPriceMinor} >= 0 and ${table.promoPriceMinor} < ${table.priceAmountMinor})`,
    ),
  ],
);

/**
 * Weekly price ladder for a course. A tier applies from `from_weeks` up to the
 * week before the next tier starts, so tiers cannot overlap or leave a gap by
 * construction. The course's own price column stays the list price; search
 * never reads tiers (D-0072).
 */
export const coursePriceTiers = pgTable(
  "course_price_tiers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    fromWeeks: integer("from_weeks").notNull(),
    priceMinor: integer("price_minor").notNull(),
  },
  (table) => [
    uniqueIndex("course_price_tiers_course_from_unique").on(
      table.courseId,
      table.fromWeeks,
    ),
    check(
      "course_price_tiers_from_weeks_positive",
      sql`${table.fromWeeks} >= 1`,
    ),
    check(
      "course_price_tiers_price_non_negative",
      sql`${table.priceMinor} >= 0`,
    ),
  ],
);

/** A date a course starts on. */
export const courseIntakes = pgTable(
  "course_intakes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    endsOn: date("ends_on", { mode: "string" }),
    placesNote: text("places_note"),
  },
  (table) => [
    uniqueIndex("course_intakes_course_starts_unique").on(
      table.courseId,
      table.startsOn,
    ),
    check(
      "course_intakes_end_after_start",
      sql`${table.endsOn} is null or ${table.endsOn} >= ${table.startsOn}`,
    ),
  ],
);

/** Accommodation options a school can arrange. */
export const accommodations = pgTable(
  "accommodations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    accommodationType: accommodationTypeEnum("accommodation_type").notNull(),
    description: text("description"),
    /** Meals, curfew, distance to campus, etc. Free-form for now. */
    priceAmountMinor: integer("price_amount_minor").notNull(),
    priceCurrency: char("price_currency", { length: 3 }).notNull(),
    priceUnit: priceUnitEnum("price_unit").notNull().default("per_week"),
    isFemaleOnly: boolean("is_female_only").notNull().default(false),
    isMaleOnly: boolean("is_male_only").notNull().default(false),
    /** As on `courses`: the meaning, source and date of the stored price. */
    priceBasis: text("price_basis"),
    priceNote: text("price_note"),
    priceSourceUrl: text("price_source_url"),
    priceCheckedOn: date("price_checked_on", { mode: "string" }),
    priceConfidence: text("price_confidence"),
    status: publicationStatusEnum("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("accommodations_school_idx").on(table.schoolId),
    // A school cannot list the same option twice; also makes seeding idempotent.
    uniqueIndex("accommodations_school_name_unique").on(
      table.schoolId,
      table.name,
    ),
    check(
      "accommodations_price_non_negative",
      sql`${table.priceAmountMinor} >= 0`,
    ),
    check(
      "accommodations_gender_exclusive",
      sql`not (${table.isFemaleOnly} and ${table.isMaleOnly})`,
    ),
    check(
      "accommodations_price_basis_valid",
      sql`${table.priceBasis} is null or ${table.priceBasis} in ${inList(PRICE_BASES)}`,
    ),
    check(
      "accommodations_price_confidence_valid",
      sql`${table.priceConfidence} is null or ${table.priceConfidence} in ${inList(CONFIDENCE_LEVELS)}`,
    ),
    check(
      "accommodations_price_basis_needs_provenance",
      sql`${table.priceBasis} is null or (${table.priceSourceUrl} is not null and ${table.priceCheckedOn} is not null)`,
    ),
    check(
      "accommodations_price_source_https",
      httpsOrNull(table.priceSourceUrl),
    ),
  ],
);

/**
 * What a school is accredited by, registered with, or merely says. Three kinds
 * on purpose (see `ACCREDITATION_KINDS`): a CRICOS number is a registration,
 * and a claim nobody checked is never shown as official.
 */
export const schoolAccreditations = pgTable(
  "school_accreditations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    kind: text("kind").notNull(),
    /** Required when `kind` is `registration`. */
    registrationNumber: text("registration_number"),
    registerUrl: text("register_url"),
    /** What the register page showed, in words. */
    registerShows: text("register_shows"),
    checkedOn: date("checked_on", { mode: "string" }),
    confidence: text("confidence").notNull().default("unverified"),
  },
  (table) => [
    uniqueIndex("school_accreditations_unique").on(
      table.schoolId,
      table.body,
      table.kind,
    ),
    index("school_accreditations_school_idx").on(table.schoolId),
    check(
      "school_accreditations_body_not_blank",
      sql`length(btrim(${table.body})) > 0`,
    ),
    check(
      "school_accreditations_kind_valid",
      sql`${table.kind} in ${inList(ACCREDITATION_KINDS)}`,
    ),
    check(
      "school_accreditations_confidence_valid",
      sql`${table.confidence} in ${inList(CONFIDENCE_LEVELS)}`,
    ),
    check(
      "school_accreditations_claim_not_verified",
      sql`${table.kind} <> 'claim_unverified' or ${table.confidence} <> 'verified'`,
    ),
    check(
      "school_accreditations_registration_needs_number",
      sql`${table.kind} <> 'registration' or (${table.registrationNumber} is not null and length(btrim(${table.registrationNumber})) > 0)`,
    ),
    check(
      "school_accreditations_verified_needs_source",
      sql`${table.confidence} <> 'verified' or (${table.registerUrl} is not null and ${table.checkedOn} is not null)`,
    ),
    check(
      "school_accreditations_register_url_https",
      httpsOrNull(table.registerUrl),
    ),
  ],
);

/** A question a student asks about THIS school, with the school's answer. */
export const schoolFaqs = pgTable(
  "school_faqs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    questionEn: text("question_en").notNull(),
    answerEn: text("answer_en").notNull(),
    questionAr: text("question_ar"),
    answerAr: text("answer_ar"),
  },
  (table) => [
    uniqueIndex("school_faqs_school_question_unique").on(
      table.schoolId,
      table.questionEn,
    ),
    index("school_faqs_school_position_idx").on(table.schoolId, table.position),
    check(
      "school_faqs_text_not_blank",
      sql`length(btrim(${table.questionEn})) > 0 and length(btrim(${table.answerEn})) > 0`,
    ),
    check(
      "school_faqs_arabic_pair",
      sql`(${table.questionAr} is null) = (${table.answerAr} is null)`,
    ),
    check("school_faqs_position_non_negative", sql`${table.position} >= 0`),
  ],
);

/** Where a fact on the school's page came from. */
export const schoolSources = pgTable(
  "school_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    url: text("url").notNull(),
    kind: text("kind").notNull().default("other"),
    retrievedOn: date("retrieved_on", { mode: "string" }).notNull(),
  },
  (table) => [
    uniqueIndex("school_sources_school_url_unique").on(
      table.schoolId,
      table.url,
    ),
    check(
      "school_sources_label_not_blank",
      sql`length(btrim(${table.label})) > 0`,
    ),
    check("school_sources_url_https", sql`${table.url} ~ ${httpsPattern}`),
    check(
      "school_sources_kind_valid",
      sql`${table.kind} in ${inList(SOURCE_KINDS)}`,
    ),
  ],
);

/** Schools a user has saved while comparing options. */
export const shortlistItems = pgTable(
  "shortlist_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    /** Optional: shortlisting a specific course rather than the school. */
    courseId: uuid("course_id").references(() => courses.id, {
      onDelete: "cascade",
    }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // `courseId` is nullable. Without NULLS NOT DISTINCT (Postgres 15+),
    // "school saved without a course" could be inserted repeatedly, because
    // two NULLs compare as distinct. Expressed as a constraint rather than an
    // index because Drizzle only exposes the modifier on `unique()`.
    unique("shortlist_items_unique")
      .on(table.userId, table.schoolId, table.courseId)
      .nullsNotDistinct(),
    index("shortlist_items_user_idx").on(table.userId),
  ],
);

export const countriesRelations = relations(countries, ({ many }) => ({
  cities: many(cities),
}));

export const citiesRelations = relations(cities, ({ one, many }) => ({
  country: one(countries, {
    fields: [cities.countryCode],
    references: [countries.code],
  }),
  schools: many(schools),
}));

export const schoolsRelations = relations(schools, ({ one, many }) => ({
  city: one(cities, { fields: [schools.cityId], references: [cities.id] }),
  courses: many(courses),
  accommodations: many(accommodations),
  images: many(schoolImages),
  memberships: many(schoolMemberships),
  accreditationRecords: many(schoolAccreditations),
  faqs: many(schoolFaqs),
  sources: many(schoolSources),
}));

export const schoolImagesRelations = relations(schoolImages, ({ one }) => ({
  school: one(schools, {
    fields: [schoolImages.schoolId],
    references: [schools.id],
  }),
}));

export const coursesRelations = relations(courses, ({ one }) => ({
  school: one(schools, {
    fields: [courses.schoolId],
    references: [schools.id],
  }),
}));

export const accommodationsRelations = relations(accommodations, ({ one }) => ({
  school: one(schools, {
    fields: [accommodations.schoolId],
    references: [schools.id],
  }),
}));

export const schoolMembershipsRelations = relations(
  schoolMemberships,
  ({ one }) => ({
    school: one(schools, {
      fields: [schoolMemberships.schoolId],
      references: [schools.id],
    }),
    user: one(users, {
      fields: [schoolMemberships.userId],
      references: [users.id],
    }),
  }),
);
