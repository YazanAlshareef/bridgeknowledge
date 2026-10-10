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

import { dataRequestStatusEnum, dataRequestTypeEnum } from "./enums";
import { users } from "./identity";

/**
 * A person's request about their own data: a copy of it, or its deletion.
 *
 * The row is the evidence that the request was made and how it ended, so it
 * outlives the account it is about: `user_id` becomes null if the user row is
 * ever removed, and nothing personal is stored here. The request's text is
 * limited to a short note the person chose to write.
 */
export const dataRequests = pgTable(
  "data_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    type: dataRequestTypeEnum("type").notNull(),
    status: dataRequestStatusEnum("status").notNull().default("open"),
    /** What the person wrote, if anything. Short on purpose. */
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedByUserId: uuid("resolved_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** What the administrator did or why not. Shown to the person. */
    resolutionNote: text("resolution_note"),
  },
  (table) => [
    // One open request of each kind per person: pressing the button twice, or
    // a script pressing it a thousand times, creates one row.
    uniqueIndex("data_requests_one_open_per_type")
      .on(table.userId, table.type)
      .where(sql`${table.status} = 'open'`),
    index("data_requests_status_idx").on(table.status, table.createdAt),
    check(
      "data_requests_resolved_consistent",
      sql`(${table.status} = 'open') = (${table.resolvedAt} is null)`,
    ),
    check(
      "data_requests_note_length",
      sql`${table.note} is null or length(${table.note}) <= 500`,
    ),
  ],
);
