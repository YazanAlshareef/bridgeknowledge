import { forbidden, unauthenticated } from "@/server/errors";
import type { UserRole } from "@/server/domain/enums";

/**
 * Who is making a request.
 *
 * Every service takes an `Actor` as its first argument. There is no ambient
 * "current user" — that is what makes the services callable from an HTTP
 * route, a background job, or a future mobile API without change, and it
 * makes "who was allowed to do this?" a type-level question.
 */
export type Actor =
  | { kind: "anonymous" }
  | {
      kind: "user";
      userId: string;
      role: UserRole;
      /** Schools this actor administers. Empty for non-school roles. */
      schoolIds: readonly string[];
      /** Students this actor is an ACTIVE verified guardian of. */
      guardedStudentIds: readonly string[];
    }
  /** Trusted internal caller (migrations, seeds, scheduled jobs). */
  | { kind: "system"; reason: string };

export const anonymousActor: Actor = { kind: "anonymous" };

export function systemActor(reason: string): Actor {
  return { kind: "system", reason };
}

export type AuthenticatedActor = Extract<Actor, { kind: "user" }>;

/** Narrows to an authenticated user or throws. */
export function requireUser(actor: Actor): AuthenticatedActor {
  if (actor.kind !== "user") throw unauthenticated();
  return actor;
}

export function requireRole(
  actor: Actor,
  ...roles: readonly UserRole[]
): AuthenticatedActor {
  const user = requireUser(actor);
  if (!roles.includes(user.role)) throw forbidden();
  return user;
}

export function isAdmin(actor: Actor): boolean {
  return actor.kind === "user" && actor.role === "admin";
}

/** System callers and admins bypass ownership checks; nobody else does. */
export function bypassesOwnershipChecks(actor: Actor): boolean {
  return actor.kind === "system" || isAdmin(actor);
}

/**
 * Whether `actor` may read the record of student `studentUserId`.
 *
 * Deliberately the single place this question is answered, so a new surface
 * cannot accidentally invent a looser rule.
 */
export function canAccessStudent(actor: Actor, studentUserId: string): boolean {
  if (bypassesOwnershipChecks(actor)) return true;
  if (actor.kind !== "user") return false;
  if (actor.userId === studentUserId) return true;
  if (actor.role === "parent") {
    return actor.guardedStudentIds.includes(studentUserId);
  }
  return false;
}

export function assertCanAccessStudent(
  actor: Actor,
  studentUserId: string,
): void {
  if (!canAccessStudent(actor, studentUserId)) throw forbidden();
}

/** Whether `actor` administers `schoolId`. */
export function canAdministerSchool(actor: Actor, schoolId: string): boolean {
  if (bypassesOwnershipChecks(actor)) return true;
  if (actor.kind !== "user") return false;
  return actor.role === "school" && actor.schoolIds.includes(schoolId);
}

export function assertCanAdministerSchool(
  actor: Actor,
  schoolId: string,
): void {
  if (!canAdministerSchool(actor, schoolId)) throw forbidden();
}
