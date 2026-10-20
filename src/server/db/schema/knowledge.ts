import { sql } from "drizzle-orm";
import {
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
import {
  knowledgeAudienceEnum,
  knowledgeKindEnum,
  knowledgeOriginEnum,
  knowledgeStatusEnum,
  supportCaseStatusEnum,
} from "./enums";
import { users } from "./identity";

/**
 * The knowledge base (D-0038): what Bridge Knowledge has decided is true, who
 * owns it, where it came from and when a person last verified it.
 *
 * Authoritative records and AI suggestions share a table and are told apart by
 * `origin` and `status`. The database, not the code, refuses to let an
 * unverified or AI-written article read as verified: `verified` needs a person
 * (`verified_by_user_id`), a time, and a stated source.
 */
export const knowledgeArticles = pgTable(
  "knowledge_articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stable slug, e.g. `how-to-withdraw-an-application`. */
    key: text("key").notNull().unique(),
    kind: knowledgeKindEnum("kind").notNull(),
    origin: knowledgeOriginEnum("origin").notNull().default("human"),
    status: knowledgeStatusEnum("status").notNull().default("draft"),
    audience: knowledgeAudienceEnum("audience").notNull().default("internal"),
    titleEn: text("title_en").notNull(),
    titleAr: text("title_ar"),
    bodyEn: text("body_en").notNull(),
    bodyAr: text("body_ar"),
    /** A page that supports it, when one exists. http(s) only. */
    sourceUrl: text("source_url"),
    /** Where it comes from when there is no page: "Admissions procedure, 2026". */
    sourceNote: text("source_note"),
    /** The team or person who answers for it. */
    ownerName: text("owner_name").notNull(),
    /** Raised on every change to the text; the old text is kept in versions. */
    version: integer("version").notNull().default(1),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verifiedByUserId: uuid("verified_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** When someone should look at it again. */
    reviewDueAt: timestamp("review_due_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("knowledge_articles_status_idx").on(table.status, table.audience),
    check(
      "knowledge_key_format",
      sql`${table.key} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(${table.key}) <= 80`,
    ),
    check(
      "knowledge_text_limits",
      sql`length(${table.titleEn}) BETWEEN 1 AND 200
        AND length(${table.bodyEn}) BETWEEN 1 AND 8000
        AND (${table.titleAr} IS NULL OR length(${table.titleAr}) BETWEEN 1 AND 200)
        AND (${table.bodyAr} IS NULL OR length(${table.bodyAr}) BETWEEN 1 AND 8000)
        AND length(${table.ownerName}) BETWEEN 1 AND 120`,
    ),
    check(
      "knowledge_source_url_http",
      sql`${table.sourceUrl} IS NULL OR (${table.sourceUrl} ~ '^https?://[^ ]+$' AND length(${table.sourceUrl}) <= 300)`,
    ),
    // A verified article was verified BY A PERSON, at a time, from a stated source.
    check(
      "knowledge_verified_has_provenance",
      sql`${table.status} <> 'verified' OR (
        ${table.verifiedAt} IS NOT NULL
        AND ${table.verifiedByUserId} IS NOT NULL
        AND (${table.sourceUrl} IS NOT NULL OR ${table.sourceNote} IS NOT NULL)
      )`,
    ),
    check("knowledge_version_positive", sql`${table.version} >= 1`),
  ],
);

/** Every earlier text of an article, so an update never destroys history. */
export const knowledgeArticleVersions = pgTable(
  "knowledge_article_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => knowledgeArticles.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    titleEn: text("title_en").notNull(),
    titleAr: text("title_ar"),
    bodyEn: text("body_en").notNull(),
    bodyAr: text("body_ar"),
    status: knowledgeStatusEnum("status").notNull(),
    changedByUserId: uuid("changed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    changedAt: timestamp("changed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("knowledge_versions_article_version_uidx").on(
      table.articleId,
      table.version,
    ),
  ],
);

/**
 * A question a person asked that the site could not settle, handed to staff.
 * Created only by the person it is about, on purpose (D-0038).
 */
export const supportCases = pgTable(
  "support_cases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Shown to the person and staff: SUP-XXXXXXXX. */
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
    status: supportCaseStatusEnum("status").notNull().default("open"),
    assignedToUserId: uuid("assigned_to_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** What staff did, in their words. Shown to the person. */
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
    index("support_cases_queue_idx").on(table.status, table.createdAt),
    index("support_cases_user_idx").on(table.userId, table.createdAt),
    check(
      "support_cases_reference_format",
      sql`${table.reference} ~ '^SUP-[A-Z0-9]{8}$'`,
    ),
    check(
      "support_cases_text_limits",
      sql`length(${table.subject}) BETWEEN 1 AND 120
        AND length(${table.message}) BETWEEN 1 AND 2000
        AND (${table.resolutionNote} IS NULL OR length(${table.resolutionNote}) <= 1000)
        AND ${table.locale} IN ('en','ar')`,
    ),
    check(
      "support_cases_resolved_iff",
      sql`(${table.status} IN ('resolved','closed')) = (${table.resolvedAt} IS NOT NULL)`,
    ),
  ],
);
