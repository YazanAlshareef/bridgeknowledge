import { and, asc, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";

import { canAccessApplication } from "@/server/auth/application-access";
import {
  requireUser,
  type Actor,
  type AuthenticatedActor,
} from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applications,
  conversationParticipants,
  conversations,
  messages,
  agentProfiles,
  parentProfiles,
  schools,
  studentProfiles,
  users,
} from "@/server/db/schema";
import { notFound, validationFailed } from "@/server/errors";
import { consumeAttempt, MESSAGE_LIMIT } from "@/server/security/rate-limit";
import { visibleApplicationsScope } from "@/server/auth/application-scope";

/** Long enough for a real question with context; short enough to bound abuse. */
export const MESSAGE_MAX_LENGTH = 4000;

/**
 * Which side of the application a message came from.
 *
 * `platform` is an administrator writing into the thread. No screen sends
 * one yet, but an admin can reach this service, and labelling their message
 * as the school's or the family's would be a false statement.
 */
export type MessageSide = "applicant" | "school" | "platform";

export interface ApplicationMessage {
  id: string;
  body: string;
  createdAt: Date;
  side: MessageSide;
  /**
   * Who to show as the author. On the school side this is the school's name,
   * never the staff member's: the family is corresponding with the school,
   * and a staff member's personal name is theirs to share, not ours.
   *
   * Null where there is no name to give (the platform, or an applicant with
   * no profile name), so the client words it in the reader's language rather
   * than this service choosing English.
   */
  senderName: string | null;
  /** Whether the actor asking wrote this message. */
  mine: boolean;
}

const sendSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, "Write a message before sending.")
      .max(MESSAGE_MAX_LENGTH),
  })
  .strict();

/**
 * The message thread between an applicant and the school they applied to.
 *
 * One thread per application, created when the first message is sent (a
 * unique index on `conversations.application_id` makes that true under
 * concurrency too). Who may read and write it is exactly who may read the
 * application: the same `canAccessApplication` predicate, not a second copy
 * of the rule. `conversation_participants` records who has taken part; it
 * grants nothing on an application thread (see D-0020).
 */
export class MessagingService {
  async listForApplication(
    actor: Actor,
    applicationId: string,
  ): Promise<ApplicationMessage[]> {
    const user = requireUser(actor);
    const application = await this.loadAccessible(actor, applicationId);

    const rows = await db()
      .select({
        id: messages.id,
        body: messages.body,
        createdAt: messages.createdAt,
        senderUserId: messages.senderUserId,
        senderRole: users.role,
        studentFirst: studentProfiles.firstName,
        studentLast: studentProfiles.lastName,
        parentFirst: parentProfiles.firstName,
        parentLast: parentProfiles.lastName,
        agentName: agentProfiles.fullName,
      })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .innerJoin(users, eq(users.id, messages.senderUserId))
      .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
      .leftJoin(parentProfiles, eq(parentProfiles.userId, users.id))
      .leftJoin(agentProfiles, eq(agentProfiles.userId, users.id))
      .where(
        and(
          eq(conversations.applicationId, application.id),
          isNull(messages.deletedAt),
        ),
      )
      .orderBy(asc(messages.createdAt), asc(messages.id));

    return rows.map((row) => {
      const side: MessageSide =
        row.senderRole === "school"
          ? "school"
          : row.senderRole === "admin"
            ? "platform"
            : "applicant";

      // An agent writes on the applicant's side too (D-0026), under its own
      // name, which lives in a different profile table.
      const personName =
        [row.studentFirst ?? row.parentFirst, row.studentLast ?? row.parentLast]
          .filter(Boolean)
          .join(" ") ||
        row.agentName ||
        "";

      return {
        id: row.id,
        body: row.body,
        createdAt: row.createdAt,
        side,
        senderName:
          side === "school"
            ? application.schoolName
            : side === "platform"
              ? null
              : personName || null,
        mine: row.senderUserId === user.userId,
      };
    });
  }

  async send(
    actor: Actor,
    applicationId: string,
    params: unknown,
  ): Promise<ApplicationMessage[]> {
    const user = requireUser(actor);
    const application = await this.loadAccessible(actor, applicationId);

    const parsed = sendSchema.safeParse(params);
    if (!parsed.success) {
      throw validationFailed(
        parsed.error.issues.map((issue) => issue.message).join("; "),
      );
    }

    // Counted per sender across all their threads, after validation, so a
    // rejected empty message does not use up an attempt.
    await consumeAttempt(`message:${user.userId}`, MESSAGE_LIMIT);

    await db().transaction(async (tx) => {
      // Create-or-find in one statement pair. `onConflictDoNothing` against
      // the unique index means a race between two first messages leaves one
      // thread, and the loser simply reads the winner's row back.
      await tx
        .insert(conversations)
        .values({
          applicationId: application.id,
          schoolId: application.schoolId,
        })
        .onConflictDoNothing();

      const [conversation] = await tx
        .select({ id: conversations.id })
        .from(conversations)
        .where(eq(conversations.applicationId, application.id))
        .limit(1);

      const now = new Date();

      await tx.insert(messages).values({
        conversationId: conversation.id,
        senderUserId: user.userId,
        body: parsed.data.body,
        createdAt: now,
      });

      await tx
        .update(conversations)
        .set({ lastMessageAt: now })
        .where(eq(conversations.id, conversation.id));

      // Writing implies having read everything up to now.
      await tx
        .insert(conversationParticipants)
        .values({
          conversationId: conversation.id,
          userId: user.userId,
          lastReadAt: now,
        })
        .onConflictDoUpdate({
          target: [
            conversationParticipants.conversationId,
            conversationParticipants.userId,
          ],
          set: { lastReadAt: now },
        });
    });

    return this.listForApplication(actor, applicationId);
  }

  /**
   * Record that the actor has read the thread up to now.
   *
   * A separate call rather than a side effect of `listForApplication`, so a
   * GET stays safe to repeat and to prefetch. The thread calls it when it is
   * shown; the mobile app calls `POST …/messages/read`. A thread with no
   * messages yet has nothing to mark, and that is not an error.
   */
  async markRead(actor: Actor, applicationId: string): Promise<void> {
    const user = requireUser(actor);
    const application = await this.loadAccessible(actor, applicationId);

    const [conversation] = await db()
      .select({ id: conversations.id })
      .from(conversations)
      .where(eq(conversations.applicationId, application.id))
      .limit(1);
    if (!conversation) return;

    const now = new Date();
    await db()
      .insert(conversationParticipants)
      .values({
        conversationId: conversation.id,
        userId: user.userId,
        lastReadAt: now,
      })
      .onConflictDoUpdate({
        target: [
          conversationParticipants.conversationId,
          conversationParticipants.userId,
        ],
        set: { lastReadAt: now },
      });
  }

  /**
   * How many messages from the OTHER side each application has that the
   * actor has not read, keyed by application id. Applications with none are
   * absent.
   *
   * "The other side", not "anyone else": a second staff member at the
   * school should not see a colleague's reply as new, nor a student their
   * own guardian's. A school viewer counts applicant-side messages; anyone
   * else counts school (and platform) messages.
   *
   * The ids are filtered through `canAccessApplication` before anything is
   * counted, so a caller cannot learn about a thread it may not read by
   * passing its id.
   */
  async unreadCounts(
    actor: Actor,
    applicationIds: string[],
  ): Promise<Map<string, number>> {
    const user = requireUser(actor);
    const counts = new Map<string, number>();
    const ids = applicationIds.filter((id) => z.uuid().safeParse(id).success);
    if (ids.length === 0) return counts;

    const subjects = await db()
      .select({
        id: applications.id,
        studentUserId: applications.studentUserId,
        parentUserId: applications.parentUserId,
        assignedAgentUserId: applications.assignedAgentUserId,
        schoolId: applications.schoolId,
        submittedAt: applications.submittedAt,
      })
      .from(applications)
      .where(inArray(applications.id, ids));
    const readable = subjects
      .filter((subject) => canAccessApplication(actor, subject, "read"))
      .map((subject) => subject.id);
    if (readable.length === 0) return counts;

    const rows = await db()
      .select({
        applicationId: conversations.applicationId,
        unread: sql<number>`count(${messages.id})`.mapWith(Number),
      })
      .from(conversations)
      .innerJoin(messages, eq(messages.conversationId, conversations.id))
      .innerJoin(users, eq(users.id, messages.senderUserId))
      .leftJoin(
        conversationParticipants,
        and(
          eq(conversationParticipants.conversationId, conversations.id),
          eq(conversationParticipants.userId, user.userId),
        ),
      )
      .where(
        and(
          inArray(conversations.applicationId, readable),
          unreadFromOtherSide(user),
        ),
      )
      .groupBy(conversations.applicationId);

    for (const row of rows) {
      if (row.applicationId) counts.set(row.applicationId, row.unread);
    }
    return counts;
  }

  /**
   * Whether ANY application the actor may see has a message from the other
   * side they have not read: the header's "new messages" dot.
   *
   * One query, one row at most, however many applications the actor can see
   * (a school with thousands of applications pays no more than a student
   * with one). It answers what `unreadCounts` would over every application
   * the actor may read, for every role but administrator (who has no
   * application scope, so is always false).
   *
   * "Which messages" is `unreadFromOtherSide`, the condition `unreadCounts`
   * uses. "Which applications" is `visibleApplicationsScope`, a SECOND
   * encoding of `canAccessApplication` (SQL against TypeScript), also behind
   * `listForActor`; `tests/integration/application-scope.test.ts` pins the
   * two together, so a change to the rule must change both or that test
   * fails.
   *
   * A visitor, and any actor that is not a signed-in user, has none.
   */
  async hasUnread(actor: Actor): Promise<boolean> {
    if (actor.kind !== "user") return false;

    const [row] = await db()
      .select({ one: sql<number>`1` })
      .from(conversations)
      .innerJoin(applications, eq(applications.id, conversations.applicationId))
      .innerJoin(messages, eq(messages.conversationId, conversations.id))
      .innerJoin(users, eq(users.id, messages.senderUserId))
      .leftJoin(
        conversationParticipants,
        and(
          eq(conversationParticipants.conversationId, conversations.id),
          eq(conversationParticipants.userId, actor.userId),
        ),
      )
      .where(and(visibleApplicationsScope(actor), unreadFromOtherSide(actor)))
      .limit(1);
    return row !== undefined;
  }

  /**
   * The application, if this actor may see it. "Not found" either way, so a
   * guessed id cannot confirm that someone else's application exists.
   */
  private async loadAccessible(actor: Actor, applicationId: string) {
    if (!z.uuid().safeParse(applicationId).success) {
      throw notFound("Application not found.");
    }

    const [row] = await db()
      .select({
        id: applications.id,
        studentUserId: applications.studentUserId,
        parentUserId: applications.parentUserId,
        assignedAgentUserId: applications.assignedAgentUserId,
        schoolId: applications.schoolId,
        submittedAt: applications.submittedAt,
        schoolName: schools.name,
      })
      .from(applications)
      .innerJoin(schools, eq(schools.id, applications.schoolId))
      .where(eq(applications.id, applicationId))
      .limit(1);

    if (!row || !canAccessApplication(actor, row, "read")) {
      throw notFound("Application not found.");
    }
    return row;
  }
}

/**
 * The messages that count as unread for `user`, as a condition over
 * `messages`, `users` (the sender) and the reader's `conversation_participants`
 * row (left-joined, so a thread never read has none).
 *
 * "The other side", not "anyone else": a second staff member at the school
 * should not see a colleague's reply as new, nor a student their own
 * guardian's. A school viewer counts applicant-side messages; anyone else
 * counts school (and platform) messages. Deleted messages never count, and
 * neither do the viewer's own, whatever their role (an administrator writes
 * on the "school" side of this rule and would otherwise be told their own note
 * is new).
 *
 * This says which MESSAGES count, not which applications the viewer may see.
 * An administrator passes `canAccessApplication` for every application, but
 * `visibleApplicationsScope` gives an administrator no applications, so
 * `hasUnread` is false for one while `unreadCounts` answers for whatever ids
 * it is handed.
 */
function unreadFromOtherSide(user: AuthenticatedActor) {
  const fromOtherSide =
    user.role === "school"
      ? ne(users.role, "school")
      : inArray(users.role, ["school", "admin"]);

  return and(
    isNull(messages.deletedAt),
    ne(messages.senderUserId, user.userId),
    fromOtherSide,
    or(
      isNull(conversationParticipants.lastReadAt),
      gt(messages.createdAt, conversationParticipants.lastReadAt),
    ),
  );
}
