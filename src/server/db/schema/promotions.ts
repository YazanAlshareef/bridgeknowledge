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
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { applications } from "./applications";
import { discountTypeEnum, promotionScopeEnum } from "./enums";
import { users } from "./identity";

/**
 * Promotional and family discounts as configurable data.
 *
 * Deliberately NOT hardcoded in the UI: marketing needs to add a code without
 * a deploy, and finance needs to see what was actually redeemed.
 */
export const promotionCodes = pgTable(
  "promotion_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Compared case-insensitively — see the unique index below. */
    code: text("code").notNull(),
    description: text("description"),

    discountType: discountTypeEnum("discount_type").notNull(),
    /** Basis points when percentage (1000 = 10%), minor units when fixed. */
    discountValue: integer("discount_value").notNull(),
    /** Required for fixed_amount; a fixed discount is currency-specific. */
    currency: char("currency", { length: 3 }),

    scope: promotionScopeEnum("scope").notNull().default("platform"),
    /** Set when scope is `school` or `course`. Checked by the service layer. */
    schoolId: uuid("school_id"),
    courseId: uuid("course_id"),

    /**
     * Family discounts apply when more than one sibling enrols. The rule is
     * evaluated server-side; this flag only marks the code's intent.
     */
    isFamilyDiscount: boolean("is_family_discount").notNull().default(false),
    minSiblings: integer("min_siblings"),
    minDurationWeeks: integer("min_duration_weeks"),

    maxRedemptions: integer("max_redemptions"),
    redemptionCount: integer("redemption_count").notNull().default(0),

    validFrom: timestamp("valid_from", { withTimezone: true }),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("promotion_codes_code_unique").on(sql`upper(${table.code})`),
    index("promotion_codes_active_idx").on(table.isActive),
    check("promotion_codes_value_positive", sql`${table.discountValue} > 0`),
    // A percentage over 100% would produce a negative price.
    check(
      "promotion_codes_percentage_bounded",
      sql`${table.discountType} <> 'percentage' or ${table.discountValue} <= 10000`,
    ),
    check(
      "promotion_codes_fixed_needs_currency",
      sql`${table.discountType} <> 'fixed_amount' or ${table.currency} is not null`,
    ),
    check(
      "promotion_codes_redemptions_bounded",
      sql`${table.maxRedemptions} is null or ${table.redemptionCount} <= ${table.maxRedemptions}`,
    ),
    check(
      "promotion_codes_validity_ordered",
      sql`${table.validFrom} is null or ${table.validUntil} is null or ${table.validUntil} > ${table.validFrom}`,
    ),
  ],
);

/**
 * Append-only record of each redemption.
 *
 * The unique index on `application_id` enforces one promotion per application
 * at the database level, so a race between two requests cannot stack discounts.
 */
export const promotionRedemptions = pgTable(
  "promotion_redemptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    promotionCodeId: uuid("promotion_code_id")
      .notNull()
      .references(() => promotionCodes.id, { onDelete: "restrict" }),
    /**
     * `applications` imports this module too; Drizzle's lazy reference
     * callback is what makes the cycle safe.
     */
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    redeemedByUserId: uuid("redeemed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    amountMinor: integer("amount_minor").notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("promotion_redemptions_application_unique").on(
      table.applicationId,
    ),
    index("promotion_redemptions_code_idx").on(table.promotionCodeId),
    check(
      "promotion_redemptions_amount_positive",
      sql`${table.amountMinor} > 0`,
    ),
  ],
);

export const promotionCodesRelations = relations(
  promotionCodes,
  ({ many }) => ({
    redemptions: many(promotionRedemptions),
  }),
);

export const promotionRedemptionsRelations = relations(
  promotionRedemptions,
  ({ one }) => ({
    promotionCode: one(promotionCodes, {
      fields: [promotionRedemptions.promotionCodeId],
      references: [promotionCodes.id],
    }),
  }),
);
