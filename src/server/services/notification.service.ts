import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";

import { publicEnv } from "@/lib/env";
import { canAccessApplication } from "@/server/auth/application-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applications,
  guardianships,
  schoolMemberships,
  users,
} from "@/server/db/schema";
import { AGENCY_SIGN_IN_ENABLED } from "@/server/domain/agency-access";
import type { UserRole } from "@/server/domain/enums";
import {
  applicationUpdatedEmail,
  newMessageEmail,
} from "@/server/email/templates";
import { sendEmail } from "@/server/email/transport";
import { consumeAttempt } from "@/server/security/rate-limit";
import { logSecurityEvent } from "@/server/security/security-log";

/**
 * Email notices about an application (D-0073): its status changed, or a new
 * message arrived. Called after the change is committed.
 *
 * Who gets one is answered by the same predicate that decides who may READ
 * the application (`canAccessApplication`), asked once for each person who
 * could be involved. So a parent whose consent was revoked, or a school
 * before the application was sent, is not told about it, for the same reason
 * they cannot open it.
 *
 * Only to VERIFIED addresses: an address typed at sign-up and never confirmed
 * may be a stranger's. The person who made the change is never notified.
 *
 * Never throws. A notice is a side effect; the change it reports has already
 * happened and must not be reported to its author as a failure.
 */

/** At most one "new message" email per person per application in this window. */
const MESSAGE_NOTICE_WINDOW_MS = 30 * 60 * 1000;

interface Recipient {
  userId: string;
  email: string;
  preferredLocale: string;
}

/** At most this many sends in flight at once (email providers rate-limit). */
const SEND_BATCH_SIZE = 5;

function outcomeOf(value: unknown): "handed" | "failed" | "skipped" {
  const status = (value as { status?: unknown } | null | undefined)?.status;
  if (status === "failed") return "failed";
  if (status === "skipped") return "skipped";
  return "handed";
}

/**
 * Runs `send` for every item, a few at a time, and waits for all of them to
 * settle. A rejection is counted, never rethrown, so one failure cannot stop
 * the rest. The transport never throws: it resolves `{ status: "failed" }`
 * or `{ status: "skipped" }`, so those results are read too. `handed` is
 * only what the transport accepted. Exported for tests.
 */
export async function sendEachIndependently<T>(
  items: readonly T[],
  send: (item: T) => Promise<unknown>,
): Promise<{ handed: number; failed: number }> {
  let handed = 0;
  let failed = 0;
  for (let i = 0; i < items.length; i += SEND_BATCH_SIZE) {
    const batch = items.slice(i, i + SEND_BATCH_SIZE);
    const outcomes = await Promise.allSettled(batch.map((item) => send(item)));
    for (const o of outcomes) {
      if (o.status === "rejected") failed += 1;
      else {
        const r = outcomeOf(o.value);
        if (r === "handed") handed += 1;
        else if (r === "failed") failed += 1;
      }
    }
  }
  return { handed, failed };
}

export class NotificationService {
  async applicationStatusChanged(
    applicationId: string,
    changedByUserId: string,
  ): Promise<number> {
    return this.notify(applicationId, changedByUserId, "status");
  }

  async newMessage(
    applicationId: string,
    senderUserId: string,
  ): Promise<number> {
    return this.notify(applicationId, senderUserId, "message");
  }

  /** Returns how many emails were handed to the transport. */
  private async notify(
    applicationId: string,
    authorUserId: string,
    kind: "status" | "message",
  ): Promise<number> {
    try {
      const recipients = await this.recipients(applicationId, authorUserId);
      const url = new URL(
        `/applications/${applicationId}`,
        publicEnv.NEXT_PUBLIC_APP_URL,
      ).toString();
      // Decide who is due a notice first (the throttle is per person), then
      // send to all of them at once: one slow or failing transport call must
      // not hold up, or silently drop, the notices to everyone else.
      const due: Recipient[] = [];
      for (const recipient of recipients) {
        if (kind === "message") {
          // A busy thread is one email, not one per message.
          try {
            await consumeAttempt(
              `notice:message:${applicationId}:${recipient.userId}`,
              {
                limit: 1,
                windowMs: MESSAGE_NOTICE_WINDOW_MS,
                message: "Already notified.",
              },
            );
          } catch {
            continue;
          }
        }
        due.push(recipient);
      }

      const { handed, failed } = await sendEachIndependently(
        due,
        (recipient) => {
          const locale = recipient.preferredLocale === "ar" ? "ar" : "en";
          return sendEmail({
            to: recipient.email,
            kind: kind === "status" ? "application_updated" : "new_message",
            ...(kind === "status"
              ? applicationUpdatedEmail(locale, url)
              : newMessageEmail(locale, url)),
          });
        },
      );
      if (failed > 0) {
        logSecurityEvent("email_send_failed", { reason: `notice:${kind}` });
      }
      return handed;
    } catch {
      logSecurityEvent("email_send_failed", { reason: `notice:${kind}` });
      return 0;
    }
  }

  private async recipients(
    applicationId: string,
    authorUserId: string,
  ): Promise<Recipient[]> {
    const [application] = await db()
      .select({
        studentUserId: applications.studentUserId,
        parentUserId: applications.parentUserId,
        assignedAgentUserId: applications.assignedAgentUserId,
        schoolId: applications.schoolId,
        submittedAt: applications.submittedAt,
      })
      .from(applications)
      .where(eq(applications.id, applicationId))
      .limit(1);
    if (!application) return [];

    const [guardians, staff] = await Promise.all([
      db()
        .select({ userId: guardianships.guardianUserId })
        .from(guardianships)
        .where(
          and(
            eq(guardianships.studentUserId, application.studentUserId),
            eq(guardianships.status, "active"),
          ),
        ),
      db()
        .select({ userId: schoolMemberships.userId })
        .from(schoolMemberships)
        .where(
          and(
            eq(schoolMemberships.schoolId, application.schoolId),
            eq(schoolMemberships.status, "active"),
          ),
        ),
    ]);

    const candidateIds = new Set<string>([
      application.studentUserId,
      ...guardians.map((g) => g.userId),
      ...staff.map((s) => s.userId),
      ...(application.assignedAgentUserId
        ? [application.assignedAgentUserId]
        : []),
    ]);
    candidateIds.delete(authorUserId);
    if (candidateIds.size === 0) return [];

    const rows = await db()
      .select({
        userId: users.id,
        email: users.email,
        role: users.role,
        preferredLocale: users.preferredLocale,
      })
      .from(users)
      .where(
        and(
          inArray(users.id, [...candidateIds]),
          isNull(users.deletedAt),
          eq(users.status, "active"),
          isNotNull(users.emailVerifiedAt),
        ),
      );

    const guardianIds = new Set(guardians.map((g) => g.userId));
    const staffIds = new Set(staff.map((s) => s.userId));

    return rows.filter((row) => {
      if (row.role === "agent" && !AGENCY_SIGN_IN_ENABLED) return false;
      // The actor this person would be when signed in, as far as this
      // application is concerned, put to the same question as a real request.
      const actor: Actor = {
        kind: "user",
        userId: row.userId,
        role: row.role as UserRole,
        schoolIds: staffIds.has(row.userId) ? [application.schoolId] : [],
        guardedStudentIds: guardianIds.has(row.userId)
          ? [application.studentUserId]
          : [],
      };
      return canAccessApplication(actor, application, "read");
    });
  }
}
