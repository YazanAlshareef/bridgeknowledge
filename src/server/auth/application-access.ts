import type { ApplicationStatus } from "@/server/domain/enums";
import { forbidden } from "@/server/errors";
import { type Actor, bypassesOwnershipChecks } from "./context";

/** The subset of an application needed to decide access. */
export interface ApplicationAccessSubject {
  studentUserId: string;
  parentUserId: string | null;
  assignedAgentUserId: string | null;
  schoolId: string;
  /**
   * Required, not optional, so no caller can forget it: whether the school
   * may see the application at all depends on it.
   */
  status: ApplicationStatus;
}

export type ApplicationAction = "read" | "update" | "transition_status";

/**
 * Who may touch an application.
 *
 * - The student it belongs to.
 * - A parent, only if recorded on the application OR an active guardian.
 * - The assigned agent, only that one — agents do not see each other's work.
 * - School staff, only for their own school, and only once it is submitted.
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
  const isNamedParent =
    application.parentUserId !== null &&
    actor.userId === application.parentUserId;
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
  // A draft has not been sent to the school, so its staff cannot see it
  // yet: the application reaches them when the applicant submits it.
  const isSchoolStaff =
    actor.role === "school" &&
    actor.schoolIds.includes(application.schoolId) &&
    application.status !== "draft";

  switch (action) {
    case "read":
      return (
        isStudent ||
        isNamedParent ||
        isGuardian ||
        isAssignedAgent ||
        isSchoolStaff
      );
    case "update":
      // The applicant's side of the form. Schools never edit this.
      return isStudent || isNamedParent || isGuardian || isAssignedAgent;
    case "transition_status":
      // Both sides drive the lifecycle; which statuses each may set is
      // constrained separately by `checkTransition`.
      return (
        isStudent ||
        isNamedParent ||
        isGuardian ||
        isAssignedAgent ||
        isSchoolStaff
      );
  }
}

export function assertCanAccessApplication(
  actor: Actor,
  application: ApplicationAccessSubject,
  action: ApplicationAction,
): void {
  if (!canAccessApplication(actor, application, action)) throw forbidden();
}
