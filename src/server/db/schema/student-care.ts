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
import { journeyStageEnum } from "./enums";
import { users } from "./identity";

/**
 * A reason for a person to check in with a student (D-0048). Opened by the
 * scheduled care scan or never; closed by staff or by the journey moving on.
 * `draft` is a suggestion for staff only. Nothing here is ever sent.
 */
export const careTasks = pgTable(
  "care_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    stage: journeyStageEnum("stage").notNull(),
    /** stalled_stage | blocked_stage */
    kind: text("kind").notNull(),
    /** open | done | dismissed */
    status: text("status").notNull().default("open"),
    /** Fixed wording in the student's language. Staff edit and send it themselves. */
    draft: text("draft").notNull(),
    closedNote: text("closed_note"),
    closedByUserId: uuid("closed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (table) => [
    // One open task per step and kind: a scan every few minutes adds nothing new.
    uniqueIndex("care_tasks_open_unique")
      .on(table.applicationId, table.stage, table.kind)
      .where(sql`${table.status} = 'open'`),
    index("care_tasks_queue_idx").on(table.status, table.createdAt),
    check(
      "care_tasks_kind_known",
      sql`${table.kind} IN ('stalled_stage','blocked_stage')`,
    ),
    check(
      "care_tasks_status_known",
      sql`${table.status} IN ('open','done','dismissed')`,
    ),
    check(
      "care_tasks_closed_iff",
      sql`(${table.status} = 'open') = (${table.closedAt} IS NULL)`,
    ),
    check(
      "care_tasks_text_limits",
      sql`length(${table.draft}) BETWEEN 1 AND 1000
        AND (${table.closedNote} IS NULL OR length(${table.closedNote}) <= 500)`,
    ),
  ],
);

/** What happened to a care task, in order. Rows are never updated (trigger). */
export const careTaskEvents = pgTable(
  "care_task_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => careTasks.id, { onDelete: "cascade" }),
    /** opened | done | dismissed | moved_on */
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
    index("care_task_events_task_idx").on(table.taskId, table.createdAt),
    check(
      "care_task_events_summary_length",
      sql`length(${table.summary}) BETWEEN 1 AND 300`,
    ),
  ],
);
