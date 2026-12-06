import { createHmac, randomBytes } from "node:crypto";

import { securityLogKey } from "@/lib/env";

/**
 * Security event log.
 *
 * One JSON line per event on standard output, where the host (Vercel today)
 * collects it. It exists so that "who tried to get in, and when" can be
 * answered after the fact, without the log itself becoming a leak.
 *
 * What it will never contain (`docs/SECURITY.md`, "Logging and
 * auditability"): a password, a token, a session id, an email address, a
 * name, or a full IP address. That is enforced by the shape of the API, not
 * by care: the only free-form values are an event name and a reason from a
 * fixed list, and the only identifiers are keyed digests (HMAC-SHA-256), cut
 * short. Unkeyed, an IPv4 digest could be reversed by trying every address.
 */

export type SecurityEvent =
  | "sign_in_failed"
  | "sign_in_rate_limited"
  | "registration_rate_limited"
  | "registration_bot_rejected"
  | "admin_sign_in_failed"
  | "admin_sign_in_rate_limited"
  | "admin_bootstrap_used"
  | "sign_out_everywhere"
  | "claim_decided"
  | "data_request_created"
  | "password_reset_requested"
  | "password_reset_rate_limited"
  | "password_reset_completed"
  | "password_reset_refused"
  | "email_verified"
  | "email_send_failed"
  | "email_not_sent";

export interface SecurityEventFields {
  /** The account concerned. Logged as a short digest, never the id itself. */
  userId?: string;
  /** The client address. Logged as a short digest, never the address. */
  clientIp?: string | null;
  /** A fixed, non-personal reason, such as the decision on a claim. */
  reason?: string;
}

/**
 * Used when `SECURITY_LOG_KEY` is not set: unguessable, and gone when the
 * process ends. Without a key of this kind a digest of an IPv4 address can be
 * reversed by trying every address (found in review: 65,536 in 51 ms).
 */
const PROCESS_KEY = randomBytes(32);

/**
 * Twelve hex characters of an HMAC-SHA-256: enough to tell two actors apart in
 * a log, and not enough, without the key, to recover who they were.
 */
export function digest(value: string): string {
  return createHmac("sha256", securityLogKey() ?? PROCESS_KEY)
    .update(value)
    .digest("hex")
    .slice(0, 12);
}

export function securityEventLine(
  event: SecurityEvent,
  fields: SecurityEventFields = {},
  now: Date = new Date(),
): string {
  return JSON.stringify({
    type: "security",
    event,
    at: now.toISOString(),
    ...(fields.userId ? { user: digest(fields.userId) } : {}),
    ...(fields.clientIp ? { client: digest(fields.clientIp) } : {}),
    ...(fields.reason ? { reason: fields.reason } : {}),
  });
}

export function logSecurityEvent(
  event: SecurityEvent,
  fields: SecurityEventFields = {},
): void {
  // `warn`, not `info`: the project allows only warn and error on the console
  // (eslint no-console), and a security event is worth the louder level.
  console.warn(securityEventLine(event, fields));
}
