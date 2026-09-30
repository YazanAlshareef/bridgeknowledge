import { and, eq, inArray, isNotNull, or, type SQL } from "drizzle-orm";

import type { AuthenticatedActor } from "@/server/auth/context";
import { applications } from "@/server/db/schema";

/**
 * The SQL form of "which applications may this user see", for questions asked
 * of many rows at once (a list, "is anything unread?").
 *
 * This is a SECOND ENCODING of `canAccessApplication`, the one rule for a
 * single application, not a shared implementation of it. Nothing in the type
 * system ties them together; `tests/integration/application-scope.test.ts`
 * does, by comparing this scope with the predicate over the whole table for
 * real actors at each step of a lifecycle. Change the rule in both places, or
 * that test fails.
 *
 * - School staff: applications to their own schools, once submitted (never a
 *   draft, even a cancelled one).
 * - An agent: the applications it is assigned to, never the student's others
 *   (D-0026).
 * - A parent: their own, and their linked children's through ACTIVE
 *   guardianships only (D-0023). Never "the parent recorded on the row".
 * - A student, and any other role: their own.
 *
 * An administrator gets the "own" branch, which matches nothing: the predicate
 * lets an administrator read everything, but administrators read applications
 * by id and have no list here.
 *
 * It fails closed in one case: a school or agent account that is an
 * application's STUDENT. The predicate grants that (`isStudent` holds for any
 * role) and this scope does not (its school and agent branches ignore
 * `studentUserId`). The service never creates such a row (only students,
 * parents and agents apply, and an agent may not be its own student) but the
 * database does not forbid it; see docs/TASKS.md.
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
