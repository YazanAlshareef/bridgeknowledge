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
  // Added with the review fixes: attempts that were refused, and the one-time
  // enrolment code that gates first-time authenticator setup.
  "throttled",
  "bootstrap_failed",
  "enrolment_code_issued",
  "enrolment_code_failed",
] as const;
export type AdminAuditEventType = (typeof ADMIN_AUDIT_EVENT_TYPES)[number];

export const ADMIN_AUDIT_OUTCOMES = ["success", "failure"] as const;
export type AdminAuditOutcome = (typeof ADMIN_AUDIT_OUTCOMES)[number];

/**
 * Whose event it is. `account` rows name a user (or did: the link is nulled
 * when the account is erased). `unattributed` rows are about someone we could
 * not or would not identify (a refused bootstrap, a throttled stranger), and
 * the database requires their `user_id` to be empty, so an empty `user_id` on an
 * `account` row can only mean the account was erased.
 */
export const ADMIN_AUDIT_ATTRIBUTIONS = ["account", "unattributed"] as const;
export type AdminAuditAttribution = (typeof ADMIN_AUDIT_ATTRIBUTIONS)[number];

/** How long a promote / reset enrolment code lives. Also a database CHECK (48 h). */
export const ADMIN_ENROLMENT_CODE_TTL_MS = 24 * 60 * 60 * 1000;
