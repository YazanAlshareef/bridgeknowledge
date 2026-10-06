import type { Actor } from "@/server/auth/context";
import { AgentLinksService } from "@/server/services/agent-links.service";
import { GuardianshipService } from "@/server/services/guardianship.service";

const guardianships = new GuardianshipService();
const agentLinks = new AgentLinksService();

export interface LinkedStudent {
  id: string;
  name: string;
}

/**
 * The students this actor may apply for: a parent's ACTIVE guardianships
 * (D-0023) or an agent's ACTIVE links (D-0026). Empty for everyone else, for
 * an anonymous visitor, and for pending or revoked links: a link that is not
 * active grants nothing.
 *
 * Shared by every page that offers "Applying for", so the rule is written once.
 * It only chooses what the form OFFERS: `ApplicationService.create` re-checks
 * the link itself, so a forged `studentUserId` is refused whatever this says.
 */
export async function linkedStudentsFor(
  actor: Actor,
): Promise<LinkedStudent[]> {
  if (actor.kind !== "user") return [];

  if (actor.role === "parent") {
    return (await guardianships.listForActor(actor))
      .filter(
        (link) => link.viewerIs === "guardian" && link.status === "active",
      )
      .flatMap((link) =>
        // Active links always carry the id; the guard is for the type.
        link.otherParty.userId
          ? [
              {
                id: link.otherParty.userId,
                name: link.otherParty.name ?? link.otherParty.email,
              },
            ]
          : [],
      );
  }

  if (actor.role === "agent") {
    return (await agentLinks.listForActor(actor))
      .filter((link) => link.viewerIs === "agent" && link.status === "active")
      .flatMap((link) =>
        link.otherParty.userId
          ? [
              {
                id: link.otherParty.userId,
                name: link.otherParty.name ?? link.otherParty.email,
              },
            ]
          : [],
      );
  }

  return [];
}

/** How the apply controls see a viewer. */
export type ApplyViewer = "anonymous" | "applicant" | "agent" | "other";

export function applyViewer(actor: Actor): ApplyViewer {
  if (actor.kind !== "user") return "anonymous";
  if (actor.role === "student" || actor.role === "parent") return "applicant";
  return actor.role === "agent" ? "agent" : "other";
}
