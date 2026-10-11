import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { applications } from "./applications";
import { schools, courses } from "./catalog";
import { admissionsEnquiryStatusEnum } from "./enums";
import { users } from "./identity";

/**
 * An enquiry to a college about an application (D-0040): a DRAFT written from
 * facts the platform holds, reviewed and approved by a named member of staff.
 * Nothing here is sent by the platform. "Sent" and "response" are what staff
 * tell us they did and what the college told them.
 */
export const admissionsEnquiries = pgTable(
  "admissions_enquiries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** ENQ-XXXXXXXX. */
    reference: text("reference").notNull().unique(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id),
    status: admissionsEnquiryStatusEnum("status")
      .notNull()
      .default("needs_info"),
    /** Codes from `ENQUIRY_FLAGS`: what is missing or conflicting. */
    flags: text("flags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedByUserId: uuid("approved_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    /** Why a draft with open flags was approved anyway. */
    acknowledgementNote: text("acknowledgement_note"),
    sentByUserId: uuid("sent_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    /** How and to whom staff sent it, in their words. */
    sentNote: text("sent_note"),
    /** What the college said, in staff's words. The platform never writes this. */
    responseNote: text("response_note"),
    responseAt: timestamp("response_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("admissions_enquiries_queue_idx").on(table.status, table.createdAt),
    // One live enquiry per application, so a double click cannot make two.
    uniqueIndex("admissions_enquiries_one_open_uidx")
      .on(table.applicationId)
      .where(sql`${table.status} <> 'closed'`),
    check(
      "admissions_enquiries_reference_format",
      sql`${table.reference} ~ '^ENQ-[A-Z0-9]{8}$'`,
    ),
    check(
      "admissions_enquiries_text_limits",
      sql`length(${table.subject}) BETWEEN 1 AND 150
        AND length(${table.body}) BETWEEN 1 AND 4000
        AND (${table.acknowledgementNote} IS NULL OR length(${table.acknowledgementNote}) <= 1000)
        AND (${table.sentNote} IS NULL OR length(${table.sentNote}) <= 1000)
        AND (${table.responseNote} IS NULL OR length(${table.responseNote}) <= 1000)`,
    ),
    // The time stays even if the staff member's account is later removed.
    check(
      "admissions_enquiries_approved_has_time",
      sql`${table.status} NOT IN ('approved','sent','response_received') OR ${table.approvedAt} IS NOT NULL`,
    ),
    check(
      "admissions_enquiries_unapproved_has_no_approval",
      sql`${table.status} NOT IN ('needs_info','drafted') OR ${table.approvedAt} IS NULL`,
    ),
    check(
      "admissions_enquiries_sent_has_time_and_note",
      sql`${table.status} NOT IN ('sent','response_received') OR (${table.sentAt} IS NOT NULL AND ${table.sentNote} IS NOT NULL)`,
    ),
    // A sent enquiry was approved: the approval cannot be erased afterwards.
    check(
      "admissions_enquiries_sent_has_approval",
      sql`${table.sentAt} IS NULL OR ${table.approvedAt} IS NOT NULL`,
    ),
    // The subject becomes a mail header: one line, always.
    check(
      "admissions_enquiries_subject_one_line",
      sql`position(chr(10) in ${table.subject}) = 0 AND position(chr(13) in ${table.subject}) = 0`,
    ),
    check(
      "admissions_enquiries_response_has_words",
      sql`${table.status} <> 'response_received' OR (${table.responseNote} IS NOT NULL AND ${table.responseAt} IS NOT NULL)`,
    ),
  ],
);

/** What happened to an enquiry, in order. Rows are never edited (trigger). */
export const admissionsEvents = pgTable(
  "admissions_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enquiryId: uuid("enquiry_id")
      .notNull()
      .references(() => admissionsEnquiries.id, { onDelete: "cascade" }),
    /** prepared | escalated | draft_edited | approval_withdrawn | approved | sent | response_recorded | rechecked | closed */
    kind: text("kind").notNull(),
    /** The staff member, or null for the agent. */
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** A short line. Never the message text. */
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("admissions_events_enquiry_idx").on(table.enquiryId, table.createdAt),
    check(
      "admissions_events_summary_length",
      sql`length(${table.summary}) BETWEEN 1 AND 300`,
    ),
  ],
);
