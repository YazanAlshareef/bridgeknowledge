import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./identity";

/**
 * Password credentials, kept OUT of the `users` table on purpose.
 *
 * `users` is read on nearly every authorised request to build an `Actor`. A
 * password hash has no business travelling with it: the fewer queries that
 * can return a hash, the fewer places one can be logged, serialised into a
 * response, or caught in a debug dump. A join is cheap; a leaked hash is not.
 *
 * One row per user. A user with no row here cannot sign in with a password —
 * which is the correct state for an account created by an administrator that
 * has not set one yet.
 */
export const userCredentials = pgTable("user_credentials", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /**
   * Encoded as `scrypt$N$r$p$<salt base64>$<hash base64>`.
   *
   * The parameters are stored WITH the hash rather than read from config at
   * verification time. Raising the cost later must not lock out every
   * existing account: each row is verified with the parameters it was
   * written with, and can be re-hashed on next successful sign-in.
   */
  passwordHash: text("password_hash").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Server-side sessions.
 *
 * The cookie carries an opaque random token; this table stores only its
 * SHA-256 hash. A dump of this table therefore does not let anyone sign in as
 * anybody — the same reasoning that applies to password hashes applies to
 * session tokens, which are bearer credentials for as long as they live.
 *
 * Sessions are revocable by design: a row with `revokedAt` set is dead
 * immediately, which a stateless JWT cannot offer without a denylist that is
 * really just this table with extra steps.
 */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 of the cookie token, hex. Never the token itself. */
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    /**
     * Recorded for the "signed in from" list a user can review, and to make
     * a stolen-session investigation possible. Deliberately coarse: no
     * precise IP retention beyond what that needs (PDPL data minimisation —
     * see docs/SECURITY.md).
     */
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /**
     * When the second step was passed (D-0052). Only the administrator
     * sign-in flow sets it. An administrator's session without it is refused
     * (`AuthService.actorFromToken`), so a role changed by hand in the
     * database cannot make a password-only session an administrator.
     */
    twoFactorAt: timestamp("two_factor_at", { withTimezone: true }),
  },
  (table) => [
    index("sessions_user_idx").on(table.userId),
    // Expiry sweeps scan this; without it they degrade into a seq scan as
    // dead sessions accumulate.
    index("sessions_expires_idx").on(table.expiresAt),
  ],
);

/**
 * Fixed-window attempt counters for rate limiting, shared by every instance.
 *
 * An in-memory counter resets on deploy and, on serverless hosting, is one
 * per instance, so an attacker's real limit was the limit times the number
 * of instances. A row here is the single count for a key ("signin:<email>",
 * "message:<userId>", "register:<ip>") until `reset_at`, updated by one
 * atomic upsert (see `src/server/security/rate-limit.ts`).
 *
 * Rows are disposable: an expired row is reset in place on its next use, and
 * old ones are swept opportunistically. Nothing else refers to this table.
 */
export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("rate_limit_buckets_count_positive", sql`${table.count} > 0`),
    index("rate_limit_buckets_reset_idx").on(table.resetAt),
  ],
);

/** What a single-use emailed link may do (D-0071). */
export const EMAIL_TOKEN_PURPOSES = [
  "password_reset",
  "email_verification",
] as const;
export type EmailTokenPurpose = (typeof EMAIL_TOKEN_PURPOSES)[number];

/**
 * Single-use links sent by email: password reset and email verification.
 *
 * The same reasoning as `sessions`: the link carries a random token and only
 * its SHA-256 hash is stored, so a dump of this table resets nobody's
 * password. A row is spent by setting `used_at`, in the same statement that
 * checks it is unspent and unexpired, so two clicks cannot both succeed.
 *
 * `email` is the address the link was sent to. A verification link proves
 * that address and no other: if the account's email has changed since, the
 * link is refused.
 */
export const emailTokens = pgTable(
  "email_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose").$type<EmailTokenPurpose>().notNull(),
    /** SHA-256 of the token in the link, hex. Never the token itself. */
    tokenHash: text("token_hash").notNull().unique(),
    email: text("email").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "email_tokens_purpose_valid",
      sql`${table.purpose} in ('password_reset', 'email_verification')`,
    ),
    check(
      "email_tokens_expiry_after_creation",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    index("email_tokens_user_purpose_idx").on(table.userId, table.purpose),
    index("email_tokens_expires_idx").on(table.expiresAt),
  ],
);
