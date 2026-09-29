import { forbidden } from "@/server/errors";
import { type Actor, bypassesOwnershipChecks } from "./context";

/** The subset of an application needed to decide access. */
export interface ApplicationAccessSubject {
  studentUserId: string;
  parentUserId: string | null;
  assignedAgentUserId: string | null;
  schoolId: string;
  /**
   * When the applicant sent it, or null if they never did. Required, not
   * optional, so no caller can forget it: whether the school may see the
   * application at all depends on it.
   */
  submittedAt: Date | null;
}

export type ApplicationAction = "read" | "update" | "transition_status";

/**
 * Who may touch an application.
 *
 * - The student it belongs to.
 * - A parent, only while an ACTIVE guardian of the student (D-0023). Being
 *   recorded on the application (`parentUserId`) grants nothing by itself.
 * - The assigned agent, only that one — agents do not see each other's work.
 * - School staff, only for their own school, and only once it has been
 *   submitted (a never-submitted draft stays the applicant's, even cancelled).
 *
 * A school must be able to read and progress an application sent to it, but
 * must never be able to edit the applicant's own details, so `update` is
 * narrower than `read`.
 */
export function canAccessApplication(
  actor: Actor,
  application: ApplicationAccessSubject,
  action: ApplicationAction,
): boolean {
  if (bypassesOwnershipChecks(actor)) return true;
  if (actor.kind !== "user") return false;

  const isStudent = actor.userId === application.studentUserId;
  // Deliberately NOT "the parent recorded on the application". A parent is
  // recorded on every application they start for a child, and the record
  // outlives the child's consent: after a revoke it kept the parent in,
  // reading, messaging the school and submitting (found in review). Access
  // is the ACTIVE guardianship, checked on every request. A parent who
  // applied as themselves is the student, and covered above.
  const isGuardian =
    actor.role === "parent" &&
    actor.guardedStudentIds.includes(application.studentUserId);
  // The role check is deliberate: the column names the agent, but only an
  // agent account gets an agent's access through it. An assigned agent may
  // read, update and move the application, because acting for the student
  // is what an agent is for (see the agent rows in application-status.ts).
  const isAssignedAgent =
    actor.role === "agent" &&
    application.assignedAgentUserId !== null &&
    actor.userId === application.assignedAgentUserId;
  // The school sees an application once the applicant has sent it, and not
  // before. "Was it ever submitted", not "is it a draft": a draft can be
  // cancelled without being sent, and a status check then let the school
  // see it (found in review).
  const isSchoolStaff =
    actor.role === "school" &&
    actor.schoolIds.includes(application.schoolId) &&
    application.submittedAt !== null;

  switch (action) {
    case "read":
      return isStudent || isGuardian || isAssignedAgent || isSchoolStaff;
    case "update":
      // The applicant's side of the form. Schools never edit this.
      return isStudent || isGuardian || isAssignedAgent;
    case "transition_status":
      // Both sides drive the lifecycle; which statuses each may set is
      // constrained separately by `checkTransition`.
      return isStudent || isGuardian || isAssignedAgent || isSchoolStaff;
  }
}

export function assertCanAccessApplication(
  actor: Actor,
  application: ApplicationAccessSubject,
  action: ApplicationAction,
): void {
  if (!canAccessApplication(actor, application, action)) throw forbidden();
}
