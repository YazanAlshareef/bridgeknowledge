import { relations, sql } from "drizzle-orm";
import {
  char,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { accommodations, courses, schools } from "./catalog";
import {
  applicationStatusEnum,
  journeyStageEnum,
  journeyStepStatusEnum,
} from "./enums";
import { users } from "./identity";
import { promotionCodes } from "./promotions";

/**
 * A student's application to a course at a school.
 *
 * The first step deliberately collects very little: who, which course, roughly
 * when, and for how long. Everything else is gathered later, as the journey
 * requires it.
 */
export const applications = pgTable(
  "applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Human-quotable reference, e.g. BK-7F3K9Q. Shown in support threads. */
    reference: text("reference").notNull().unique(),

    studentUserId: uuid("student_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** A parent applying on a child's behalf is recorded here, not swapped in. */
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    parentUserId: uuid("parent_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    assignedAgentUserId: uuid("assigned_agent_user_id").references(
      () => users.id,
      { onDelete: "set null" },
    ),

    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    accommodationId: uuid("accommodation_id").references(
      () => accommodations.id,
      { onDelete: "set null" },
    ),

    status: applicationStatusEnum("status").notNull().default("draft"),
    /** Stage of the end-to-end journey this application has reached. */
    currentStage: journeyStageEnum("current_stage")
      .notNull()
      .default("application"),

    intendedStartDate: date("intended_start_date"),
    durationWeeks: integer("duration_weeks"),

    promotionCodeId: uuid("promotion_code_id").references(
      () => promotionCodes.id,
      { onDelete: "set null" },
    ),

    /**
     * Price captured when the application was submitted, so a later catalogue
     * edit cannot silently change what the applicant was quoted.
     */
    quotedTotalMinor: integer("quoted_total_minor"),
    quotedCurrency: char("quoted_currency", { length: 3 }),
    discountAppliedMinor: integer("discount_applied_minor")
      .notNull()
      .default(0),

    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    decisionAt: timestamp("decision_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("applications_student_idx").on(table.studentUserId),
    index("applications_school_status_idx").on(table.schoolId, table.status),
    index("applications_agent_idx").on(table.assignedAgentUserId),
    index("applications_parent_idx").on(table.parentUserId),
    check(
      "applications_duration_positive",
      sql`${table.durationWeeks} is null or ${table.durationWeeks} > 0`,
    ),
    check(
      "applications_discount_non_negative",
      sql`${table.discountAppliedMinor} >= 0`,
    ),
    // An agent acts FOR a student; one assigned to its own application
    // would be acting for nobody (D-0026, found in review).
    check(
      "applications_agent_not_student",
      sql`${table.assignedAgentUserId} is null or ${table.assignedAgentUserId} <> ${table.studentUserId}`,
    ),
  ],
);

/**
 * Append-only audit trail of application status changes.
 *
 * Rows are never updated or deleted. This is what makes a decision defensible
 * months later when a family asks why an application was rejected.
 */
export const applicationStatusEvents = pgTable(
  "application_status_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    /** Null for the row that records creation of the application. */
    fromStatus: applicationStatusEnum("from_status"),
    toStatus: applicationStatusEnum("to_status").notNull(),
    /** Null if the change was made by a scheduled job rather than a person. */
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("application_status_events_application_idx").on(
      table.applicationId,
      table.createdAt,
    ),
  ],
);

/**
 * Per-application progress across the nine journey stages.
 *
 * Stages such as `flight` are tracked here from day one even while the
 * underlying fulfilment is simulated, so real integrations can be attached
 * later without reshaping the data.
 */
export const applicationJourneySteps = pgTable(
  "application_journey_steps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    stage: journeyStageEnum("stage").notNull(),
    status: journeyStepStatusEnum("status").notNull().default("not_started"),
    /** Shown to the applicant as the reason a stage is blocked. */
    note: text("note"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("application_journey_steps_unique").on(
      table.applicationId,
      table.stage,
    ),
  ],
);

export const applicationsRelations = relations(
  applications,
  ({ one, many }) => ({
    student: one(users, {
      fields: [applications.studentUserId],
      references: [users.id],
      relationName: "applicationStudent",
    }),
    parent: one(users, {
      fields: [applications.parentUserId],
      references: [users.id],
      relationName: "applicationParent",
    }),
    assignedAgent: one(users, {
      fields: [applications.assignedAgentUserId],
      references: [users.id],
      relationName: "applicationAgent",
    }),
    school: one(schools, {
      fields: [applications.schoolId],
      references: [schools.id],
    }),
    course: one(courses, {
      fields: [applications.courseId],
      references: [courses.id],
    }),
    accommodation: one(accommodations, {
      fields: [applications.accommodationId],
      references: [accommodations.id],
    }),
    statusEvents: many(applicationStatusEvents),
    journeySteps: many(applicationJourneySteps),
  }),
);

export const applicationStatusEventsRelations = relations(
  applicationStatusEvents,
  ({ one }) => ({
    application: one(applications, {
      fields: [applicationStatusEvents.applicationId],
      references: [applications.id],
    }),
    actor: one(users, {
      fields: [applicationStatusEvents.actorUserId],
      references: [users.id],
    }),
  }),
);

export const applicationJourneyStepsRelations = relations(
  applicationJourneySteps,
  ({ one }) => ({
    application: one(applications, {
      fields: [applicationJourneySteps.applicationId],
      references: [applications.id],
    }),
  }),
);
