import { and, eq, inArray, isNotNull, or, type SQL } from "drizzle-orm";

import type { AuthenticatedActor } from "@/server/auth/context";
import { applications } from "@/server/db/schema";

/**
 * The SQL form of "which applications may this user see", for the questions
 * that ask it of many rows at once (a list, "is anything unread?").
 *
 * The single-row form is `canAccessApplication`; this is its set-based twin
 * and the two must agree. It lives in one place so `listForActor` and
 * `MessagingService.hasUnread` cannot drift into two different answers.
 *
 * - School staff: applications to their own schools, once submitted (never a
 *   draft, even a cancelled one).
 * - An agent: the applications it is assigned to, never the student's others
 *   (D-0026).
 * - A parent: their own, and their linked children's through ACTIVE
 *   guardianships only (D-0023).
 * - A student, and any other role: their own.
 *
 * An administrator gets the "own" branch too, which matches nothing: the
 * admin tools read applications by id, not through this scope.
 */
export function visibleApplicationsScope(user: AuthenticatedActor): SQL {
  if (user.role === "school") {
    return and(
      inArray(applications.schoolId, user.schoolIds),
      isNotNull(applications.submittedAt),
    ) as SQL;
  }
  if (user.role === "agent") {
    return eq(applications.assignedAgentUserId, user.userId);
  }
  if (user.role === "parent" && user.guardedStudentIds.length > 0) {
    return or(
      eq(applications.studentUserId, user.userId),
      inArray(applications.studentUserId, user.guardedStudentIds),
    ) as SQL;
  }
  return eq(applications.studentUserId, user.userId);
}
