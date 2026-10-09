import {
  requireRole,
  type Actor,
  type AuthenticatedActor,
} from "@/server/auth/context";
import { forbidden, unauthenticated } from "@/server/errors";

/**
 * Who may do what with the AI agent monitoring (D-0036). One place, so a new
 * surface cannot invent a looser rule.
 *
 * Two doors, never one:
 *
 *  - an ADMINISTRATOR reads the control room and decides approvals and controls;
 *  - the RUNTIME (a `system` actor) is the only thing that may report an agent's
 *    activity. No HTTP route builds a system actor, so nothing outside the
 *    server process, an administrator included, can write an agent's events or
 *    approve its own action.
 *
 * That split is what makes approval hard to bypass: an agent cannot reach the
 * approval DECISION (admin only), and an administrator cannot forge an agent's
 * REPORT (system only).
 */

/** An administrator. Anyone else is refused (a 403, or a 401 if anonymous). */
export function requireAgentAdmin(actor: Actor): AuthenticatedActor {
  return requireRole(actor, "admin");
}

/** The agent runtime reporting its own activity. Never a person. */
export function requireAgentRuntime(
  actor: Actor,
): Extract<Actor, { kind: "system" }> {
  if (actor.kind === "system") return actor;
  if (actor.kind === "anonymous") throw unauthenticated();
  throw forbidden("Only the agent runtime can report agent activity.");
}

/** Read access for a page or API: administrators, or the runtime reading its own state. */
export function canReadAgentMonitoring(actor: Actor): boolean {
  return (
    actor.kind === "system" || (actor.kind === "user" && actor.role === "admin")
  );
}

export function requireAgentMonitoringReader(actor: Actor): void {
  if (actor.kind === "anonymous") throw unauthenticated();
  if (!canReadAgentMonitoring(actor)) throw forbidden();
}
