import type { db as dbFactory } from "@/server/db/client";
import { db } from "@/server/db/client";
import { adminAuditEvents } from "@/server/db/schema";
import { consumeAttempt } from "@/server/security/rate-limit";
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
    /** The account. Leave out for an event about someone we cannot name. */
    userId?: string | null;
    clientIp?: string | null;
    /** `unattributed` for a stranger's attempt; it can have no `userId`. */
    attribution?: "account" | "unattributed";
    /**
     * Replaces the client-address fingerprint. Used by `bootstrap_used` to hold
     * the keyed fingerprint of the SETUP TOKEN instead (twelve hex characters,
     * never the token), which is how a spent token is recognised later.
     */
    fingerprint?: string;
  },
  executor: Executor = db(),
): Promise<void> {
  await executor.insert(adminAuditEvents).values({
    eventType: entry.eventType,
    outcome: entry.outcome,
    userId: entry.userId ?? null,
    attribution: entry.attribution ?? "account",
    fingerprint:
      entry.fingerprint ?? (entry.clientIp ? digest(entry.clientIp) : null),
  });
}

/**
 * Write a `throttled` event at most once per window per `scope`, so a stranger
 * hammering a locked sign-in cannot fill the table: the first refusal is the
 * evidence, the security log has the rest.
 */
export async function recordThrottledOnce(
  scope: string,
  entry: { userId?: string | null; clientIp?: string | null },
  options: { write?: boolean } = {},
): Promise<void> {
  try {
    await consumeAttempt(`admin-auth:audit-throttled:${scope}`, {
      limit: 1,
      windowMs: 15 * 60 * 1000,
      message: "already recorded",
    });
  } catch {
    return;
  }
  // `write: false` still takes the bucket above, so callers that must not
  // reveal whether an email is an administrator's do the same work either way.
  if (options.write === false) return;
  await recordAdminAudit({
    eventType: "throttled",
    outcome: "failure",
    userId: entry.userId ?? null,
    clientIp: entry.clientIp,
    attribution: entry.userId ? "account" : "unattributed",
  });
}
