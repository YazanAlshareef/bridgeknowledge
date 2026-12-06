import { relations, sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  cefrLevelEnum,
  guardianRelationshipEnum,
  agentLinkStatusEnum,
  guardianshipStatusEnum,
  userRoleEnum,
  userStatusEnum,
} from "./enums";

/**
 * Platform accounts.
 *
 * Credentials are NOT stored here. `authSubject` is the opaque identifier
 * issued by the authentication provider; this table holds only the
 * application-level identity and role. See docs/DECISIONS.md D-0006 for the
 * open auth-provider decision.
 */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Provider subject claim. Null until the account completes sign-up. */
    authSubject: text("auth_subject"),
    email: text("email").notNull(),
    role: userRoleEnum("role").notNull(),
    status: userStatusEnum("status").notNull().default("pending_verification"),
    /** Preferred UI language. The GCC audience needs Arabic as a first option. */
    preferredLocale: text("preferred_locale").notNull().default("en"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Soft delete. Retained rows must be scrubbed by the erasure job. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    /**
     * When this person ticked "I agree" to the terms and privacy notice, and
     * which version of them (`LEGAL_VERSION`). Both null for an account made
     * before the checkbox existed, or through the API without it.
     */
    termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
    termsVersion: text("terms_version"),
    /**
     * When this person proved they receive mail at `email`, by opening a
     * verification link or completing a password reset (D-0073). Null until
     * then. Nothing is gated on it yet; it records a fact the site can use.
     */
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  },
  (table) => [
    // Case-insensitive uniqueness: Foo@x.com and foo@x.com are one account.
    uniqueIndex("users_email_unique").on(sql`lower(${table.email})`),
    uniqueIndex("users_auth_subject_unique").on(table.authSubject),
    index("users_role_idx").on(table.role),
    // Acceptance is a time and a version together, or neither.
    check(
      "users_terms_acceptance_pair",
      sql`(${table.termsAcceptedAt} is null) = (${table.termsVersion} is null)`,
    ),
  ],
);

/** Learner details. One row per user whose role is `student`. */
export const studentProfiles = pgTable("student_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  /**
   * Collected only when a course or visa step requires it, not at sign-up.
   * Minimising personal data is a PDPL obligation — see docs/SECURITY.md.
   */
  dateOfBirth: date("date_of_birth"),
  /** ISO 3166-1 alpha-2. */
  nationalityCode: text("nationality_code"),
  residenceCountryCode: text("residence_country_code"),
  phone: text("phone"),
  currentEnglishLevel: cefrLevelEnum("current_english_level"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Parent or guardian details. One row per user whose role is `parent`. */
export const parentProfiles = pgTable("parent_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone"),
  residenceCountryCode: text("residence_country_code"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Counsellor / agency details. One row per user whose role is `agent`. */
export const agentProfiles = pgTable("agent_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  agencyName: text("agency_name"),
  phone: text("phone"),
  countryCode: text("country_code"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Explicit parent-to-child relationship.
 *
 * This table is the ONLY basis on which a parent may read a student's data.
 * A link grants nothing until `status` is `active`, which prevents an
 * unverified adult from claiming access to a learner's record.
 */
export const guardianships = pgTable(
  "guardianships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    guardianUserId: uuid("guardian_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    studentUserId: uuid("student_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    relationship: guardianRelationshipEnum("relationship")
      .notNull()
      .default("parent"),
    status: guardianshipStatusEnum("status").notNull().default("pending"),
    /** Who confirmed the link, and when. Kept for auditability. */
    verifiedByUserId: uuid("verified_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("guardianships_pair_unique").on(
      table.guardianUserId,
      table.studentUserId,
    ),
    index("guardianships_student_idx").on(table.studentUserId),
    check(
      "guardianships_distinct_parties",
      sql`${table.guardianUserId} <> ${table.studentUserId}`,
    ),
  ],
);

/**
 * An agent (counsellor or agency) representing a student (D-0026).
 *
 * Like `guardianships`, a link grants nothing until the student accepts it
 * (`active`). What it grants is narrower: the agent may start applications
 * for the student, and sees only the applications it is assigned to
 * (`applications.assigned_agent_user_id`), never the student's others.
 */
export const agentLinks = pgTable(
  "agent_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentUserId: uuid("agent_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    studentUserId: uuid("student_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: agentLinkStatusEnum("status").notNull().default("pending"),
    /** When the student accepted. */
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("agent_links_pair_unique").on(
      table.agentUserId,
      table.studentUserId,
    ),
    index("agent_links_student_idx").on(table.studentUserId),
    check(
      "agent_links_distinct_parties",
      sql`${table.agentUserId} <> ${table.studentUserId}`,
    ),
  ],
);

export const usersRelations = relations(users, ({ one, many }) => ({
  studentProfile: one(studentProfiles, {
    fields: [users.id],
    references: [studentProfiles.userId],
  }),
  parentProfile: one(parentProfiles, {
    fields: [users.id],
    references: [parentProfiles.userId],
  }),
  agentProfile: one(agentProfiles, {
    fields: [users.id],
    references: [agentProfiles.userId],
  }),
  guardianOf: many(guardianships, { relationName: "guardian" }),
  guardedBy: many(guardianships, { relationName: "student" }),
}));

export const guardianshipsRelations = relations(guardianships, ({ one }) => ({
  guardian: one(users, {
    fields: [guardianships.guardianUserId],
    references: [users.id],
    relationName: "guardian",
  }),
  student: one(users, {
    fields: [guardianships.studentUserId],
    references: [users.id],
    relationName: "student",
  }),
}));
