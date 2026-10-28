import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { schools } from "./catalog";
import { users } from "./identity";

/**
 * A piece of marketing copy waiting for a person (D-0050). A draft is NOT
 * published content: `published` only records that a person says they posted
 * it themselves. Nothing here sends or posts anything.
 */
export const marketingDrafts = pgTable(
  "marketing_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** MKT-XXXXXXXX, shown to staff. */
    reference: text("reference").notNull().unique(),
    /** website | email | social */
    channel: text("channel").notNull(),
    locale: text("locale").notNull().default("en"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    /** draft | approved | published | rejected */
    status: text("status").notNull().default("draft"),
    /** human | agent: who wrote the first version. */
    origin: text("origin").notNull().default("human"),
    /** The school an agent draft was prepared from, if any. */
    sourceSchoolId: uuid("source_school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedByUserId: uuid("decided_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (table) => [
    index("marketing_drafts_queue_idx").on(table.status, table.createdAt),
    check(
      "marketing_drafts_reference_format",
      sql`${table.reference} ~ '^MKT-[A-Z0-9]{8}$'`,
    ),
    check(
      "marketing_drafts_channel_known",
      sql`${table.channel} IN ('website','email','social')`,
    ),
    check(
      "marketing_drafts_status_known",
      sql`${table.status} IN ('draft','approved','published','rejected')`,
    ),
    check(
      "marketing_drafts_origin_known",
      sql`${table.origin} IN ('human','agent')`,
    ),
    check("marketing_drafts_locale_known", sql`${table.locale} IN ('en','ar')`),
    check(
      "marketing_drafts_text_limits",
      sql`length(${table.title}) BETWEEN 1 AND 120
        AND length(${table.body}) BETWEEN 1 AND 2000
        AND (${table.decisionNote} IS NULL OR length(${table.decisionNote}) <= 500)`,
    ),
    // A draft has no decision; every other state has one.
    check(
      "marketing_drafts_decided_iff",
      sql`(${table.status} = 'draft') = (${table.decidedAt} IS NULL)`,
    ),
    check(
      "marketing_drafts_published_iff",
      sql`(${table.status} = 'published') = (${table.publishedAt} IS NOT NULL)`,
    ),
  ],
);

/** What happened to a draft, in order. Rows are never updated (trigger). */
export const marketingDraftEvents = pgTable(
  "marketing_draft_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    draftId: uuid("draft_id")
      .notNull()
      .references(() => marketingDrafts.id, { onDelete: "cascade" }),
    /** created | prepared | edited | approved | rejected | published */
    kind: text("kind").notNull(),
    /** The staff member, or null for the agent. */
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("marketing_draft_events_draft_idx").on(
      table.draftId,
      table.createdAt,
    ),
    check(
      "marketing_draft_events_summary_length",
      sql`length(${table.summary}) BETWEEN 1 AND 300`,
    ),
  ],
);
