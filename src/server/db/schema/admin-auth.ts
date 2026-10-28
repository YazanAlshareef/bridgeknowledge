import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  ADMIN_AUDIT_ATTRIBUTIONS,
  ADMIN_AUDIT_EVENT_TYPES,
  ADMIN_AUDIT_OUTCOMES,
  ADMIN_CHALLENGE_MAX_ATTEMPTS,
} from "@/server/domain/admin-auth";

import { users } from "./identity";

/** `'a', 'b'` for a CHECK ... IN (...). The values are constants, never input. */
const quoted = (values: readonly string[]) =>
  sql.raw(values.map((value) => `'${value}'`).join(", "));

/**
 * An administrator's authenticator (D-0052). One row per user.
 *
 * `totp_secret_enc` is the TOTP secret encrypted with AES-256-GCM under
 * `ADMIN_2FA_KEY`, bound to the user id; a copy of this table alone is not a
 * way in. `enrolled_at` is null while the administrator has been shown the
 * secret but has not yet proved they can produce a code: such a row means "not
 * enrolled", and sign-in sends them back to enrolment.
 *
 * `last_totp_step` is the replay guard: the time step of the last code
 * accepted, which can never be accepted again.
 */
export const adminCredentials = pgTable(
  "admin_credentials",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    totpSecretEnc: text("totp_secret_enc").notNull(),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true }),
    lastTotpStep: bigint("last_totp_step", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "admin_credentials_step_after_enrolment",
      sql`${table.lastTotpStep} IS NULL OR ${table.enrolledAt} IS NOT NULL`,
    ),
    check(
      "admin_credentials_step_nonnegative",
      sql`${table.lastTotpStep} IS NULL OR ${table.lastTotpStep} >= 0`,
    ),
  ],
);

/**
 * One-time recovery codes. Only a keyed hash is stored, so the codes
 * themselves exist only on the screen they were shown on. A code is spent by
 * setting `used_at`; it is never reusable.
 */
export const adminRecoveryCodes = pgTable(
  "admin_recovery_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("admin_recovery_codes_code_hash_unique").on(table.codeHash),
    index("admin_recovery_codes_user_idx").on(table.userId),
    check(
      "admin_recovery_codes_hash_shape",
      sql`${table.codeHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

/**
 * The state between "password accepted" and "second step accepted". It holds
 * only a hash of its token, lives at most ten minutes (the service uses five),
 * is spent once, and tolerates a bounded number of wrong codes. No session
 * exists until it is completed.
 */
export const adminLoginChallenges = pgTable(
  "admin_login_challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    /**
     * True once this challenge may set up an authenticator: the bootstrap
     * makes it true outright (the setup token was the proof), and otherwise a
     * valid one-time enrolment code makes it true. A password alone never does.
     */
    enrolAuthorised: boolean("enrol_authorised").notNull().default(false),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("admin_login_challenges_token_hash_unique").on(table.tokenHash),
    index("admin_login_challenges_user_idx").on(table.userId),
    check(
      "admin_login_challenges_attempts_bounded",
      sql`${table.attempts} BETWEEN 0 AND ${sql.raw(String(ADMIN_CHALLENGE_MAX_ATTEMPTS))}`,
    ),
    check(
      "admin_login_challenges_short_lived",
      sql`${table.expiresAt} > ${table.createdAt} AND ${table.expiresAt} <= ${table.createdAt} + interval '10 minutes'`,
    ),
  ],
);

/**
 * The one-time code that lets a promoted account set up its first
 * authenticator. `pnpm admin:promote` and `pnpm admin:reset-2fa` print it once;
 * only its SHA-256 is kept (it has 100 bits, so an unkeyed hash is enough). It
 * expires within 48 hours (CHECK; the service uses 24) and is spent by setting
 * `used_at`. One row per user: asking for a new code replaces the old one.
 * Without it, knowing an unenrolled administrator's password would be enough to
 * enrol an authenticator first.
 */
export const adminEnrolmentCodes = pgTable(
  "admin_enrolment_codes",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "admin_enrolment_codes_hash_shape",
      sql`${table.codeHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "admin_enrolment_codes_short_lived",
      sql`${table.expiresAt} > ${table.createdAt} AND ${table.expiresAt} <= ${table.createdAt} + interval '48 hours'`,
    ),
  ],
);

/**
 * Append-only record of administrator sign-in events. UPDATE, DELETE and
 * TRUNCATE are refused by triggers (`admin_audit_events_append_only`), and the
 * application role has UPDATE and DELETE revoked (`scripts/sql/app-role.sql`).
 *
 * `user_id` is ON DELETE SET NULL, on purpose: erasing an account (PDPL) must
 * stay possible, and RESTRICT would make an administrator's account
 * undeletable for good. The cost is that deleting a user unlinks their audit
 * rows (the one UPDATE the trigger allows), so the REVOKE in `app-role.sql`
 * is MANDATORY in production, not a nicety: it is what stops the application
 * deleting a user to launder its trail. Anonymising rows on erasure by design
 * (rather than by that side effect) is out of scope.
 *
 * `fingerprint` is a keyed hash prefix of the client address (the same digest
 * the security log uses), so two events from one client can be matched
 * without the table ever holding an address, an email, a password or a code.
 */
export const adminAuditEvents = pgTable(
  "admin_audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventType: text("event_type").notNull(),
    outcome: text("outcome").notNull(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /** `account` or `unattributed`; see ADMIN_AUDIT_ATTRIBUTIONS. */
    attribution: text("attribution").notNull().default("account"),
    fingerprint: text("fingerprint"),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("admin_audit_events_user_idx").on(table.userId, table.occurredAt),
    index("admin_audit_events_time_idx").on(table.occurredAt),
    check(
      "admin_audit_events_type_known",
      sql`${table.eventType} IN (${quoted(ADMIN_AUDIT_EVENT_TYPES)})`,
    ),
    check(
      "admin_audit_events_outcome_known",
      sql`${table.outcome} IN (${quoted(ADMIN_AUDIT_OUTCOMES)})`,
    ),
    check(
      "admin_audit_events_attribution_known",
      sql`${table.attribution} IN (${quoted(ADMIN_AUDIT_ATTRIBUTIONS)})`,
    ),
    check(
      "admin_audit_events_unattributed_has_no_user",
      sql`${table.attribution} <> 'unattributed' OR ${table.userId} IS NULL`,
    ),
    check(
      "admin_audit_events_fingerprint_shape",
      sql`${table.fingerprint} IS NULL OR ${table.fingerprint} ~ '^[0-9a-f]{12}$'`,
    ),
  ],
);
