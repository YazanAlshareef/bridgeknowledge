import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";

import { requireRole, requireUser, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  guardianships,
  parentProfiles,
  studentProfiles,
  users,
} from "@/server/db/schema";
import {
  GUARDIAN_RELATIONSHIPS,
  type GuardianRelationship,
  type GuardianshipStatus,
} from "@/server/domain/enums";
import { forbidden, notFound, validationFailed } from "@/server/errors";
import { consumeAttempt, type RateLimit } from "@/server/security/rate-limit";

/**
 * One guardian link, as either side sees it.
 *
 * `otherParty` is the person on the other end: the student for a parent, the
 * parent for a student. A parent does not see a student's name until the
 * student accepts; until then they see only the email they typed.
 */
export interface GuardianLink {
  id: string;
  status: GuardianshipStatus;
  relationship: GuardianRelationship;
  /** Which side of the link the viewer is on. */
  viewerIs: "guardian" | "student";
  otherParty: { userId: string; email: string; name: string | null };
  createdAt: Date;
  verifiedAt: Date | null;
}

/** A handful of requests an hour is plenty for a real family. */
export const GUARDIAN_REQUEST_LIMIT: RateLimit = {
  limit: 10,
  windowMs: 60 * 60 * 1000,
  message: "Too many link requests. Try again later.",
};

const requestSchema = z
  .object({
    studentEmail: z.email().trim().toLowerCase(),
    relationship: z.enum(GUARDIAN_RELATIONSHIPS).default("parent"),
  })
  .strict();

const actionSchema = z
  .object({ action: z.enum(["accept", "decline", "revoke"]) })
  .strict();

/**
 * Links between a parent (or guardian) and a student account (D-0023).
 *
 * A parent asks; the student decides. Only an `active` link grants the
 * parent anything, because `AuthService` builds `guardedStudentIds` from
 * active rows only and every access rule reads that list. Either side can
 * end a link at any time.
 */
export class GuardianshipService {
  /**
   * A parent asks to be linked to the student with this email.
   *
   * The answer is the same whether or not such a student exists, so this
   * cannot be used to find out who has an account. Rate-limited per parent
   * for the same reason, and so a student cannot be flooded with requests.
   */
  async request(actor: Actor, params: unknown): Promise<void> {
    const parent = requireRole(actor, "parent");
    const parsed = requestSchema.safeParse(params);
    if (!parsed.success) {
      throw validationFailed("Enter the student's email address.");
    }
    await consumeAttempt(
      `guardian-request:${parent.userId}`,
      GUARDIAN_REQUEST_LIMIT,
    );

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
    if (!student || student.id === parent.userId) return;

    // A new request, or a fresh one after a revoked link. An active or
    // already-pending link is left exactly as it is.
    await db()
      .insert(guardianships)
      .values({
        guardianUserId: parent.userId,
        studentUserId: student.id,
        relationship: parsed.data.relationship,
        status: "pending",
      })
      .onConflictDoUpdate({
        target: [guardianships.guardianUserId, guardianships.studentUserId],
        set: {
          status: sql`case when ${guardianships.status} = 'revoked' then 'pending'::guardianship_status else ${guardianships.status} end`,
          relationship: parsed.data.relationship,
          verifiedAt: sql`case when ${guardianships.status} = 'revoked' then null else ${guardianships.verifiedAt} end`,
          verifiedByUserId: sql`case when ${guardianships.status} = 'revoked' then null else ${guardianships.verifiedByUserId} end`,
          updatedAt: new Date(),
        },
      });
  }

  /** Every link the actor is part of, on either side, newest first. */
  async listForActor(actor: Actor): Promise<GuardianLink[]> {
    const user = requireUser(actor);

    const rows = await db()
      .select({
        id: guardianships.id,
        status: guardianships.status,
        relationship: guardianships.relationship,
        guardianUserId: guardianships.guardianUserId,
        studentUserId: guardianships.studentUserId,
        createdAt: guardianships.createdAt,
        verifiedAt: guardianships.verifiedAt,
      })
      .from(guardianships)
      .where(
        or(
          eq(guardianships.guardianUserId, user.userId),
          eq(guardianships.studentUserId, user.userId),
        ),
      )
      .orderBy(desc(guardianships.createdAt));
    if (rows.length === 0) return [];

    const otherIds = rows.map((row) =>
      row.guardianUserId === user.userId
        ? row.studentUserId
        : row.guardianUserId,
    );
    const people = await db()
      .select({
        id: users.id,
        email: users.email,
        studentFirst: studentProfiles.firstName,
        studentLast: studentProfiles.lastName,
        parentFirst: parentProfiles.firstName,
        parentLast: parentProfiles.lastName,
      })
      .from(users)
      .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
      .leftJoin(parentProfiles, eq(parentProfiles.userId, users.id))
      .where(inArray(users.id, otherIds));
    const byId = new Map(people.map((person) => [person.id, person]));

    return rows.map((row) => {
      const viewerIs =
        row.guardianUserId === user.userId ? "guardian" : "student";
      const otherId =
        viewerIs === "guardian" ? row.studentUserId : row.guardianUserId;
      const person = byId.get(otherId);
      const fullName = [
        person?.studentFirst ?? person?.parentFirst,
        person?.studentLast ?? person?.parentLast,
      ]
        .filter(Boolean)
        .join(" ");
      // The student decides whether a parent learns their name: until the
      // link is accepted, the parent sees only the email they typed.
      const nameVisible = viewerIs === "student" || row.status === "active";
      return {
        id: row.id,
        status: row.status,
        relationship: row.relationship,
        viewerIs,
        otherParty: {
          userId: otherId,
          email: person?.email ?? "",
          name: nameVisible && fullName ? fullName : null,
        },
        createdAt: row.createdAt,
        verifiedAt: row.verifiedAt,
      };
    });
  }

  /**
   * Accept, decline or revoke a link.
   *
   * Only the student accepts or declines a pending request: a parent cannot
   * approve their own claim to a child's account. Either party can revoke,
   * which takes effect on the other side's next request.
   */
  async act(
    actor: Actor,
    linkId: string,
    params: unknown,
  ): Promise<GuardianLink> {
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
        guardianUserId: guardianships.guardianUserId,
        studentUserId: guardianships.studentUserId,
        status: guardianships.status,
      })
      .from(guardianships)
      .where(eq(guardianships.id, linkId))
      .limit(1);

    // Someone who is not a party to the link is told it does not exist.
    if (
      !link ||
      (link.guardianUserId !== user.userId &&
        link.studentUserId !== user.userId)
    ) {
      throw notFound("Link not found.");
    }

    const isStudent = link.studentUserId === user.userId;
    const action = parsed.data.action;

    if (action === "accept" || action === "decline") {
      if (!isStudent) {
        throw forbidden("Only the student can accept or decline this.");
      }
      if (link.status !== "pending") {
        throw validationFailed("This request has already been answered.");
      }
    }

    const now = new Date();
    await db()
      .update(guardianships)
      .set(
        action === "accept"
          ? {
              status: "active",
              verifiedAt: now,
              verifiedByUserId: user.userId,
              updatedAt: now,
            }
          : { status: "revoked", updatedAt: now },
      )
      .where(eq(guardianships.id, linkId));

    const links = await this.listForActor(actor);
    return links.find((l) => l.id === linkId)!;
  }
}
