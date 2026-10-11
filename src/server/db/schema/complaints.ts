import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { applications } from "./applications";
import {
  complaintCategoryEnum,
  complaintSeverityEnum,
  complaintStatusEnum,
} from "./enums";
import { users } from "./identity";

/**
 * A complaint (D-0039): filed only by the person it is about. The agent
 * classifies it and drafts a reply for staff; nothing is sent. Staff decide, and
 * the person sees only what staff chose to write in `resolution_note`.
 */
export const complaints = pgTable(
  "complaints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** CMP-XXXXXXXX, shown to the person and to staff. */
    reference: text("reference").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    applicationId: uuid("application_id").references(() => applications.id, {
      onDelete: "set null",
    }),
    subject: text("subject").notNull(),
    /** What the person wrote, with secrets and card numbers masked. */
    message: text("message").notNull(),
    locale: text("locale").notNull().default("en"),
    category: complaintCategoryEnum("category").notNull(),
    severity: complaintSeverityEnum("severity").notNull(),
    /** Why it was prioritised. Rule names, never the person's words. */
    flags: text("flags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    escalated: boolean("escalated").notNull().default(false),
    status: complaintStatusEnum("status").notNull().default("new"),
    /** Staff only. A suggestion; never visible to the complainant, never sent. */
    draftReply: text("draft_reply"),
    assignedToUserId: uuid("assigned_to_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** Staff's words. This is what the complainant sees. */
    resolutionNote: text("resolution_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    index("complaints_queue_idx").on(
      table.status,
      table.severity,
      table.createdAt,
    ),
    index("complaints_user_idx").on(table.userId, table.createdAt),
    check(
      "complaints_reference_format",
      sql`${table.reference} ~ '^CMP-[A-Z0-9]{8}$'`,
    ),
    check(
      "complaints_text_limits",
      sql`length(${table.subject}) BETWEEN 1 AND 120
        AND length(${table.message}) BETWEEN 1 AND 2000
        AND (${table.draftReply} IS NULL OR length(${table.draftReply}) <= 1500)
        AND (${table.resolutionNote} IS NULL OR length(${table.resolutionNote}) <= 1000)
        AND ${table.locale} IN ('en','ar')`,
    ),
    check(
      "complaints_resolved_iff",
      sql`(${table.status} IN ('resolved','closed')) = (${table.resolvedAt} IS NOT NULL)`,
    ),
    // A complaint cannot be marked resolved with nothing said to the person.
    check(
      "complaints_resolved_has_note",
      sql`${table.status} <> 'resolved' OR ${table.resolutionNote} IS NOT NULL`,
    ),
  ],
);

/** What happened to a complaint, in order. Rows are never updated (trigger). */
export const complaintEvents = pgTable(
  "complaint_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    complaintId: uuid("complaint_id")
      .notNull()
      .references(() => complaints.id, { onDelete: "cascade" }),
    /** filed | escalated | draft_prepared | status_changed | severity_changed | category_changed | note_set | assigned */
    kind: text("kind").notNull(),
    /** The staff member, or null for the agent. */
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** A short, redacted line. Never the complaint text. */
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("complaint_events_complaint_idx").on(
      table.complaintId,
      table.createdAt,
    ),
    check(
      "complaint_events_summary_length",
      sql`length(${table.summary}) BETWEEN 1 AND 300`,
    ),
  ],
);
