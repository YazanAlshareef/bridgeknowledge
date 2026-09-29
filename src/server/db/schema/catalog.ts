import { relations, sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  accommodationTypeEnum,
  cefrLevelEnum,
  courseTypeEnum,
  priceUnitEnum,
  publicationStatusEnum,
} from "./enums";
import { users } from "./identity";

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
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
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
