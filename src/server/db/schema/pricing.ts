import { sql } from "drizzle-orm";
import {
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

import { courses } from "./catalog";
import { users } from "./identity";

/**
 * A proposed change to ONE course's price (D-0047). The proposal records what
 * the price was when it was proposed; applying it succeeds only if the course
 * still has that price in that currency, so a stale decision can never
 * overwrite a newer price. It is the only way a price is changed by the
 * platform, and it changes exactly one column.
 */
export const priceChangeProposals = pgTable(
  "price_change_proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    /** The course's currency when proposed. A proposal never changes currency. */
    currency: char("currency", { length: 3 }).notNull(),
    /** Integer minor units, as stored on the course when proposed. */
    currentPriceMinor: integer("current_price_minor").notNull(),
    proposedPriceMinor: integer("proposed_price_minor").notNull(),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("proposed"),
    proposedByUserId: uuid("proposed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedByUserId: uuid("decided_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    appliedByUserId: uuid("applied_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("price_change_proposals_status_idx").on(
      table.status,
      table.createdAt,
    ),
    index("price_change_proposals_course_idx").on(
      table.courseId,
      table.createdAt,
    ),
    // One open proposal per course: two people cannot race two prices.
    uniqueIndex("price_change_proposals_one_open_uidx")
      .on(table.courseId)
      .where(sql`${table.status} IN ('proposed','approved')`),
    check(
      "price_change_proposals_status",
      sql`${table.status} IN ('proposed','approved','rejected','applied','withdrawn','stale')`,
    ),
    check(
      "price_change_proposals_amounts",
      sql`${table.proposedPriceMinor} > 0
        AND ${table.proposedPriceMinor} <= 100000000
        AND ${table.currentPriceMinor} >= 0
        AND ${table.proposedPriceMinor} <> ${table.currentPriceMinor}`,
    ),
    check(
      "price_change_proposals_currency",
      sql`${table.currency} ~ '^[A-Z]{3}$'`,
    ),
    check(
      "price_change_proposals_text",
      sql`length(${table.reason}) BETWEEN 10 AND 500
        AND (${table.decisionNote} IS NULL OR length(${table.decisionNote}) <= 500)`,
    ),
    // A decision carries who and when; an applied price carries who and when.
    check(
      "price_change_proposals_decided",
      sql`(${table.status} <> 'proposed' OR ${table.decidedAt} IS NULL)
        AND (${table.status} NOT IN ('approved','rejected','applied') OR ${table.decidedAt} IS NOT NULL)`,
    ),
    check(
      "price_change_proposals_applied_iff",
      sql`(${table.status} = 'applied') = (${table.appliedAt} IS NOT NULL)`,
    ),
  ],
);

/** What happened to a proposal, in order. Rows are never edited (trigger). */
export const priceChangeEvents = pgTable(
  "price_change_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => priceChangeProposals.id, { onDelete: "cascade" }),
    /** proposed | approved | rejected | applied | withdrawn | stale */
    kind: text("kind").notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("price_change_events_proposal_idx").on(
      table.proposalId,
      table.createdAt,
    ),
    check(
      "price_change_events_summary_length",
      sql`length(${table.summary}) BETWEEN 1 AND 300`,
    ),
  ],
);
