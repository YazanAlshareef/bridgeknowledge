import type { db as dbFactory } from "@/server/db/client";
import { db } from "@/server/db/client";
import { adminAuditEvents } from "@/server/db/schema";
import type {
  AdminAuditEventType,
  AdminAuditOutcome,
} from "@/server/domain/admin-auth";
import { digest } from "@/server/security/security-log";

type Executor = Pick<ReturnType<typeof dbFactory>, "insert">;

/**
 * Append one administrator sign-in event (D-0052).
 *
 * What goes in is deliberately small: the kind, the outcome, the account (when
 * there is one) and a keyed hash prefix of the client address. Never the
 * address, the email, a password or a code - the shape of this function is the
 * guarantee, as for the security log.
 */
export async function recordAdminAudit(
  entry: {
    eventType: AdminAuditEventType;
    outcome: AdminAuditOutcome;
    userId?: string | null;
    clientIp?: string | null;
  },
  executor: Executor = db(),
): Promise<void> {
  await executor.insert(adminAuditEvents).values({
    eventType: entry.eventType,
    outcome: entry.outcome,
    userId: entry.userId ?? null,
    fingerprint: entry.clientIp ? digest(entry.clientIp) : null,
  });
}
