import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";

import {
  requireRole,
  requireUser,
  type Actor,
  type AuthenticatedActor,
} from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  agentLinks,
  agentProfiles,
  applications,
  studentProfiles,
  users,
} from "@/server/db/schema";
import type { AgentLinkStatus } from "@/server/domain/enums";
import { forbidden, notFound, validationFailed } from "@/server/errors";
import { consumeAttempt, type RateLimit } from "@/server/security/rate-limit";

/**
 * One agent link, as either side sees it.
 *
 * `otherParty` is the person on the other end: the student for an agent,
 * the agent for a student. An agent does not see a student's name until the
 * student accepts; until then it sees only the email it typed.
 */
export interface AgentLink {
  id: string;
  status: AgentLinkStatus;
  /** Which side of the link the viewer is on. */
  viewerIs: "agent" | "student";
  otherParty: {
    /** Null for an agent until the student accepts. */
    userId: string | null;
    email: string;
    name: string | null;
    /** The agency, when the other party is an agent and gave one. */
    agencyName: string | null;
  };
  createdAt: Date;
  verifiedAt: Date | null;
}

/** An agency may have many students, but not a flood of requests an hour. */
export const AGENT_REQUEST_LIMIT: RateLimit = {
  limit: 20,
  windowMs: 60 * 60 * 1000,
  message: "Too many requests. Try again later.",
};

/** How long a declined or ended link must wait before it can be asked again. */
const REQUEST_COOLDOWN = "7 days";

const requestSchema = z
  .object({ studentEmail: z.email().trim().toLowerCase() })
  .strict();

const actionSchema = z
  .object({ action: z.enum(["accept", "decline", "revoke"]) })
  .strict();

/**
 * Links between an agent (counsellor or agency) and a student it represents
 * (D-0026).
 *
 * The agent asks; the student decides; either side can end it. An active
 * link lets the agent start applications for the student, and those
 * applications record the agent in `assigned_agent_user_id`, which is what
 * `canAccessApplication` reads. The agent never sees the student's other
 * applications. Ending the link removes the agent from every one of the
 * student's applications at once.
 */
export class AgentLinksService {
  /**
   * An agent asks to represent the student with this email.
   *
   * The same answer whether or not such a student exists, so it cannot be
   * used to find out who has an account; rate-limited per agent for the
   * same reason, and so a student cannot be flooded with requests.
   */
  async request(actor: Actor, params: unknown): Promise<void> {
    const agent = requireRole(actor, "agent");
    const parsed = requestSchema.safeParse(params);
    if (!parsed.success) {
      throw validationFailed("Enter the student's email address.");
    }
    await consumeAttempt(`agent-request:${agent.userId}`, AGENT_REQUEST_LIMIT);

    const [student] = await db()
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(sql`lower(${users.email})`, parsed.data.studentEmail),
          eq(users.role, "student"),
        ),
      )
      .limit(1);
    if (!student) return;

    // New, or fresh a week after a link was declined or ended. An active
    // or pending link is left as is, and so is one the student said no to
    // less than a week ago (the same rule as guardianships).
    const reopen = sql`${agentLinks.status} = 'revoked' and ${agentLinks.updatedAt} < now() - ${REQUEST_COOLDOWN}::interval`;
    await db()
      .insert(agentLinks)
      .values({
        agentUserId: agent.userId,
        studentUserId: student.id,
        status: "pending",
      })
      .onConflictDoUpdate({
        target: [agentLinks.agentUserId, agentLinks.studentUserId],
        set: {
          status: sql`case when ${reopen} then 'pending'::agent_link_status else ${agentLinks.status} end`,
          verifiedAt: sql`case when ${reopen} then null else ${agentLinks.verifiedAt} end`,
          updatedAt: sql`case when ${reopen} then now() else ${agentLinks.updatedAt} end`,
        },
      });
  }

  /** Every link the actor is part of, on either side, newest first. */
  async listForActor(actor: Actor): Promise<AgentLink[]> {
    return this.load(requireUser(actor));
  }

  /**
   * The actor's links, or with `linkId` that one link as the actor sees it
   * even when the list would hide it (a sender's own revoke must still get
   * its link back; found in review). The caller has already checked that
   * the actor is a party to `linkId`.
   */
  private async load(
    user: AuthenticatedActor,
    linkId?: string,
  ): Promise<AgentLink[]> {
    const rows = await db()
      .select({
        id: agentLinks.id,
        status: agentLinks.status,
        agentUserId: agentLinks.agentUserId,
        studentUserId: agentLinks.studentUserId,
        createdAt: agentLinks.createdAt,
        verifiedAt: agentLinks.verifiedAt,
      })
      .from(agentLinks)
      // The student sees every link to them. The one who asked sees only
      // ACCEPTED links: a pending or declined row existed only when the
      // email was a real student's, so showing it answered "does this
      // student have an account" (found in review).
      .where(
        linkId
          ? eq(agentLinks.id, linkId)
          : or(
              eq(agentLinks.studentUserId, user.userId),
              and(
                eq(agentLinks.agentUserId, user.userId),
                eq(agentLinks.status, "active"),
              ),
            ),
      )
      .orderBy(desc(agentLinks.createdAt));
    if (rows.length === 0) return [];

    const otherIds = rows.map((row) =>
      row.agentUserId === user.userId ? row.studentUserId : row.agentUserId,
    );
    const people = await db()
      .select({
        id: users.id,
        email: users.email,
        studentFirst: studentProfiles.firstName,
        studentLast: studentProfiles.lastName,
        agentName: agentProfiles.fullName,
        agencyName: agentProfiles.agencyName,
      })
      .from(users)
      .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
      .leftJoin(agentProfiles, eq(agentProfiles.userId, users.id))
      .where(inArray(users.id, otherIds));
    const byId = new Map(people.map((person) => [person.id, person]));

    return rows.map((row) => {
      const viewerIs = row.agentUserId === user.userId ? "agent" : "student";
      const otherId =
        viewerIs === "agent" ? row.studentUserId : row.agentUserId;
      const person = byId.get(otherId);
      const fullName =
        viewerIs === "agent"
          ? [person?.studentFirst, person?.studentLast]
              .filter(Boolean)
              .join(" ")
          : (person?.agentName ?? "");
      // The student decides whether an agent learns their name: until the
      // link is accepted, the agent sees only the email it typed.
      const identified = viewerIs === "student" || row.status === "active";
      return {
        id: row.id,
        status: row.status,
        viewerIs,
        otherParty: {
          userId: identified ? otherId : null,
          email: person?.email ?? "",
          name: identified && fullName ? fullName : null,
          agencyName:
            viewerIs === "student" ? (person?.agencyName ?? null) : null,
        },
        createdAt: row.createdAt,
        verifiedAt: row.verifiedAt,
      };
    });
  }

  /**
   * Accept, decline or revoke a link.
   *
   * Only the student accepts or declines: an agent cannot approve its own
   * claim to represent someone. Either party can revoke, and revoking also
   * takes the agent off every one of the student's applications, in the
   * same transaction, so no application outlives the consent behind it.
   */
  async act(actor: Actor, linkId: string, params: unknown): Promise<AgentLink> {
    const user = requireUser(actor);
    if (!z.uuid().safeParse(linkId).success) {
      throw notFound("Link not found.");
    }
    const parsed = actionSchema.safeParse(params);
    if (!parsed.success) {
      throw validationFailed(
        'Send { "action": "accept" | "decline" | "revoke" }.',
      );
    }

    const [link] = await db()
      .select({
        agentUserId: agentLinks.agentUserId,
        studentUserId: agentLinks.studentUserId,
        status: agentLinks.status,
      })
      .from(agentLinks)
      .where(eq(agentLinks.id, linkId))
      .limit(1);

    // Someone who is not a party to the link is told it does not exist.
    if (
      !link ||
      (link.agentUserId !== user.userId && link.studentUserId !== user.userId)
    ) {
      throw notFound("Link not found.");
    }

    const action = parsed.data.action;
    if (action === "accept" || action === "decline") {
      if (link.studentUserId !== user.userId) {
        throw forbidden("Only the student can accept or decline this.");
      }
      if (link.status !== "pending") {
        throw validationFailed("This request has already been answered.");
      }
    }

    const now = new Date();
    await db().transaction(async (tx) => {
      const updated = await tx
        .update(agentLinks)
        .set(
          action === "accept"
            ? { status: "active", verifiedAt: now, updatedAt: now }
            : { status: "revoked", updatedAt: now },
        )
        // Accept and decline answer a PENDING request; the condition is in
        // the update, so an agent withdrawing at the same moment as the
        // student accepts cannot end with an active link.
        .where(
          action === "revoke"
            ? eq(agentLinks.id, linkId)
            : and(eq(agentLinks.id, linkId), eq(agentLinks.status, "pending")),
        )
        .returning({ id: agentLinks.id });
      if (updated.length === 0) {
        throw validationFailed("This request has already been answered.");
      }

      if (action !== "accept") {
        await tx
          .update(applications)
          .set({ assignedAgentUserId: null, updatedAt: now })
          .where(
            and(
              eq(applications.studentUserId, link.studentUserId),
              eq(applications.assignedAgentUserId, link.agentUserId),
            ),
          );
      }
    });

    const [updatedLink] = await this.load(user, linkId);
    return updatedLink;
  }
}
