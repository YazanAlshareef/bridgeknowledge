import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { canAccessApplication } from "@/server/auth/application-access";
import { requireUser, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applications,
  conversationParticipants,
  conversations,
  messages,
  parentProfiles,
  schools,
  studentProfiles,
  users,
} from "@/server/db/schema";
import { notFound, validationFailed } from "@/server/errors";
import { consumeAttempt, MESSAGE_LIMIT } from "@/server/security/rate-limit";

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
   */
  senderName: string;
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
      })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .innerJoin(users, eq(users.id, messages.senderUserId))
      .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
      .leftJoin(parentProfiles, eq(parentProfiles.userId, users.id))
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

      const personName = [
        row.studentFirst ?? row.parentFirst,
        row.studentLast ?? row.parentLast,
      ]
        .filter(Boolean)
        .join(" ");

      return {
        id: row.id,
        body: row.body,
        createdAt: row.createdAt,
        side,
        senderName:
          side === "school"
            ? application.schoolName
            : side === "platform"
              ? "Bridge Knowledge"
              : personName || "Applicant",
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
        status: applications.status,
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
