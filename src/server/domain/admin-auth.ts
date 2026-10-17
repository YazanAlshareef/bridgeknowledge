/**
 * Administrator sign-in vocabulary and limits (D-0052). Pure: no I/O.
 */

/** An administrator session never lives longer than this, whatever else is true. */
export const ADMIN_SESSION_MAX_MS = 8 * 60 * 60 * 1000;
/** An administrator session unused for this long is dead. */
export const ADMIN_SESSION_IDLE_MS = 30 * 60 * 1000;
/**
 * How often an administrator's `last_seen_at` is written. The public rule
 * (once a day) cannot implement an idle timeout; this is fine enough for 30
 * minutes and still at most one write a minute per administrator.
 */
export const ADMIN_SESSION_TOUCH_MS = 60 * 1000;

/** Password step -> second step must finish inside this. */
export const ADMIN_CHALLENGE_TTL_MS = 5 * 60 * 1000;
/** Wrong second-step codes one challenge tolerates. Also a database CHECK. */
export const ADMIN_CHALLENGE_MAX_ATTEMPTS = 5;

export const ADMIN_AUDIT_EVENT_TYPES = [
  "challenge_created",
  "password_failed",
  "totp_failed",
  "recovery_code_used",
  "sign_in_succeeded",
  "sign_out",
  "enrolment_completed",
  "bootstrap_used",
  "password_changed",
  "two_factor_reset",
] as const;
export type AdminAuditEventType = (typeof ADMIN_AUDIT_EVENT_TYPES)[number];

export const ADMIN_AUDIT_OUTCOMES = ["success", "failure"] as const;
export type AdminAuditOutcome = (typeof ADMIN_AUDIT_OUTCOMES)[number];
