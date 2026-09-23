import { relations, sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { applications } from "./applications";
import { documentStatusEnum, documentTypeEnum } from "./enums";
import { users } from "./identity";

/**
 * Metadata for uploaded files. The file bytes live in PRIVATE object storage.
 *
 * `storageKey` is an opaque path into a bucket that is never publicly
 * readable. Clients receive short-lived signed URLs minted by the server after
 * an authorisation check — the key alone must not be sufficient to fetch a
 * passport scan. See docs/SECURITY.md.
 */
export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The person the document is *about*, who owns it under PDPL. */
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** The person who performed the upload (may be a parent or agent). */
    uploadedByUserId: uuid("uploaded_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** Null for profile-level documents not tied to one application. */
    applicationId: uuid("application_id").references(() => applications.id, {
      onDelete: "cascade",
    }),

    documentType: documentTypeEnum("document_type").notNull(),
    status: documentStatusEnum("status").notNull().default("uploaded"),

    storageKey: text("storage_key").notNull().unique(),
    /** Original name, shown in the UI. Never used to build a filesystem path. */
    originalFilename: text("original_filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    /** SHA-256 of the contents, for dedupe and tamper detection. */
    checksumSha256: text("checksum_sha256"),

    reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("documents_owner_idx").on(table.ownerUserId),
    index("documents_application_idx").on(table.applicationId),
    check("documents_size_positive", sql`${table.sizeBytes} > 0`),
  ],
);

/**
 * Append-only access log for sensitive documents.
 *
 * Every signed-URL issue and every download is recorded. Without this there is
 * no way to answer "who looked at this passport?" after an incident.
 */
export const documentAccessLog = pgTable(
  "document_access_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** e.g. `signed_url_issued`, `metadata_read`, `deleted`. */
    action: text("action").notNull(),
    /** Truncated to /24 or /48 before storage; see docs/SECURITY.md. */
    ipPrefix: text("ip_prefix"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("document_access_log_document_idx").on(
      table.documentId,
      table.createdAt,
    ),
  ],
);

export const documentsRelations = relations(documents, ({ one, many }) => ({
  owner: one(users, {
    fields: [documents.ownerUserId],
    references: [users.id],
    relationName: "documentOwner",
  }),
  uploadedBy: one(users, {
    fields: [documents.uploadedByUserId],
    references: [users.id],
    relationName: "documentUploader",
  }),
  application: one(applications, {
    fields: [documents.applicationId],
    references: [applications.id],
  }),
  accessLog: many(documentAccessLog),
}));

export const documentAccessLogRelations = relations(
  documentAccessLog,
  ({ one }) => ({
    document: one(documents, {
      fields: [documentAccessLog.documentId],
      references: [documents.id],
    }),
  }),
);
