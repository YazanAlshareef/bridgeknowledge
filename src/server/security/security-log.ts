import { createHash } from "node:crypto";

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
 * fixed list, and the only identifiers are SHA-256 digests, cut short.
 */

export type SecurityEvent =
  | "sign_in_failed"
  | "sign_in_rate_limited"
  | "registration_rate_limited"
  | "registration_bot_rejected"
  | "sign_out_everywhere"
  | "claim_decided"
  | "data_request_created";

export interface SecurityEventFields {
  /** The account concerned. Logged as a short digest, never the id itself. */
  userId?: string;
  /** The client address. Logged as a short digest, never the address. */
  clientIp?: string | null;
  /** A fixed, non-personal reason, such as the decision on a claim. */
  reason?: string;
}

/** Twelve hex characters: enough to tell two actors apart in a log. */
export function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 12);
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
