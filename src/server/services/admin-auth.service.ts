import { createHash, timingSafeEqual } from "node:crypto";

import { and, desc, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";

import { adminBootstrapToken, adminTwoFactorKey } from "@/lib/env";
import {
  base32Encode,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  checkTotp,
  hashEnrolmentCode,
  hashRecoveryCode,
  normaliseEnrolmentCode,
  normaliseRecoveryCode,
  sameHash,
  tokenDigest,
  tokenFingerprint,
  TwoFactorKeyChangedError,
  normaliseTotpCode,
  otpauthUri,
} from "@/server/auth/admin-2fa";
import { requireRole, type Actor } from "@/server/auth/context";
import {
  dummyPasswordHash,
  hashPassword,
  verifyPassword,
} from "@/server/auth/password";
import { insertSession } from "@/server/auth/session-store";
import {
  createSessionToken,
  hashSessionToken,
} from "@/server/auth/session-token";
import { db } from "@/server/db/client";
import {
  adminAuditEvents,
  adminCredentials,
  adminEnrolmentCodes,
  adminLoginChallenges,
  adminRecoveryCodes,
  sessions,
  userCredentials,
  users,
} from "@/server/db/schema";
import {
  ADMIN_CHALLENGE_MAX_ATTEMPTS,
  ADMIN_CHALLENGE_TTL_MS,
  ADMIN_ENROLMENT_CODE_TTL_MS,
  ADMIN_SESSION_MAX_MS,
} from "@/server/domain/admin-auth";
import { MAX_PASSWORD_LENGTH } from "@/server/auth/password";
import {
  AppError,
  notFound,
  unauthenticated,
  unavailable,
  validationFailed,
} from "@/server/errors";
import type { ProductLocale } from "@/server/domain/locale";
import {
  ADMIN_BOOTSTRAP_ADDRESS_LIMIT,
  ADMIN_BOOTSTRAP_GLOBAL_LIMIT,
  ADMIN_PASSWORD_ADDRESS_LIMIT,
  ADMIN_PASSWORD_EMAIL_CEILING,
  ADMIN_PASSWORD_PAIR_LIMIT,
  ADMIN_PASSWORD_SUCCESS_LIMIT,
  ADMIN_SECOND_STEP_LIMIT,
  ADMIN_TOTP_ACCOUNT_CAP,
  clearAttempts,
  clearAttemptsWithPrefix,
  consumeAttempt,
  releaseAttempt,
} from "@/server/security/rate-limit";
import { logSecurityEvent } from "@/server/security/security-log";
import {
  recordAdminAudit,
  recordThrottledOnce,
} from "@/server/services/admin-audit";
import { emailSchema, passwordSchema } from "@/server/services/auth.service";

/**
 * Administrator sign-in (D-0052).
 *
 * Two steps. The password step makes a short-lived CHALLENGE and nothing else:
 * no session exists until the second step (an authenticator code or a
 * one-time recovery code) passes. An administrator with no authenticator yet
 * is sent through enrolment first, never straight in. The public sign-in
 * (`AuthService.signIn`) refuses administrators outright, and
 * `AuthService.issueSession` refuses the role, so this is the only code that
 * makes an administrator session.
 *
 * It FAILS CLOSED: with `ADMIN_2FA_KEY` missing or malformed every method that
 * would need the second factor refuses (a neutral 503 to the visitor, the cause
 * in the server log), and never falls back to a password alone.
 */

const ISSUER = "Bridge Knowledge";
/** What a visitor is told when the server cannot do administrator sign-in. */
const UNAVAILABLE =
  "Administrator sign-in is unavailable. Contact the site owner.";
const THROTTLE_PREFIX = "admin-auth:";
const BOOTSTRAP_LOCK = sql`select pg_advisory_xact_lock(hashtext('bridgeknowledge:admin-bootstrap'))`;

/** Test-only: forget every administrator sign-in attempt. */
export async function resetAdminThrottle(): Promise<void> {
  await clearAttemptsWithPrefix(THROTTLE_PREFIX);
}

export interface AdminRequestContext {
  userAgent?: string;
  /** From `clientIp(request)`; null or absent when unknown. */
  clientIp?: string | null;
}

export interface AdminChallenge {
  /** Returned once. Only a hash is stored. Keep it in memory, never in a URL. */
  challengeToken: string;
  expiresAt: Date;
  /** What the second step is: a code (`totp`) or first-time setup (`enrol`). */
  next: "totp" | "enrol";
  /**
   * True when `next` is `enrol` and the person must type the one-time
   * enrolment code `pnpm admin:promote` printed. False for the bootstrap, where
   * the setup token was the proof.
   */
  enrolCodeRequired: boolean;
}

export interface AdminSignedIn {
  token: string;
  expiresAt: Date;
  userId: string;
  preferredLocale: ProductLocale;
}

// ---- errors ---------------------------------------------------------------

const badLogin = () => unauthenticated("Email or password is incorrect.");
const badBootstrap = () =>
  unauthenticated("The email, password or setup token is incorrect.");
const challengeGone = () =>
  new AppError("unauthenticated", "This sign-in has expired. Start again.", {
    details: { reason: "challenge_expired" },
  });
const codeInvalid = () =>
  new AppError("unauthenticated", "That code is not valid.", {
    details: { reason: "code_invalid" },
  });
const codeReplayed = () =>
  new AppError(
    "unauthenticated",
    "That code was just used. Wait for the app to show a new one.",
    { details: { reason: "code_replayed" } },
  );
const enrolmentCodeInvalid = () =>
  new AppError("unauthenticated", "That enrolment code is not valid.", {
    details: { reason: "enrolment_code_invalid" },
  });
const TOO_MANY = {
  // The real windows: 15 minutes for one address and account, an hour for the
  // per-address and ceiling limits. Said as a range, not as the shortest.
  too_many_passwords:
    "Too many sign-in attempts. Wait 15 minutes to an hour and try again.",
  too_many_codes:
    "Too many wrong codes. Wait 10 minutes to an hour and try again.",
  too_many_attempts: "Too many attempts. Wait a while and try again.",
  totp_locked:
    "Too many wrong codes on this account. Use a recovery code instead, or wait up to 24 hours.",
  too_many_bootstrap:
    "Too many attempts to create the first administrator. Wait up to an hour and try again.",
} as const;
const tooMany = (reason: keyof typeof TOO_MANY) =>
  new AppError("rate_limited", TOO_MANY[reason], { details: { reason } });

/** Thrown inside a transaction to roll it back; never leaves this file. */
class Rejected extends Error {}

// ---- input ----------------------------------------------------------------

const passwordStepSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  })
  .strict();

// Any string: a malformed token is just an unknown one, and answers the same.
const challengeTokenSchema = z.string().min(1).max(200);

const startEnrolmentSchema = z
  .object({
    challengeToken: challengeTokenSchema,
    enrolmentCode: z.string().max(64).optional(),
  })
  .strict();

const codeSchema = z
  .object({
    challengeToken: challengeTokenSchema,
    code: z.string().min(1).max(64),
  })
  .strict();

const bootstrapSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
    token: z.string().min(1).max(500),
  })
  .strict();

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH),
    newPassword: passwordSchema,
    code: z.string().min(1).max(64),
  })
  .strict();

function parse<T extends z.ZodType>(schema: T, params: unknown): z.infer<T> {
  const result = schema.safeParse(params);
  if (result.success) return result.data;
  const messages = result.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw validationFailed(`Invalid details: ${messages}`);
}

/** Equal strings, compared in time that does not depend on where they differ. */
function sameSecret(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export class AdminAuthService {
  private readonly clock: () => number;

  /** `now` exists so tests can move time; production uses the real clock. */
  constructor(options: { now?: () => number } = {}) {
    this.clock = options.now ?? Date.now;
  }

  // ---- step one -----------------------------------------------------------

  async signInPassword(
    params: unknown,
    context: AdminRequestContext = {},
  ): Promise<AdminChallenge> {
    const parsed = parse(passwordStepSchema, params);
    const email = parsed.email.toLowerCase();
    const { clientIp } = context;

    /*
     * Counted on FAILURES, and per email AND address together, so a stranger
     * guessing from their own address cannot lock the real administrator out
     * (D-0052). The three buckets are taken up front (one atomic statement
     * each, so parallel guesses are bounded) and given back if the password
     * turns out right:
     *  - email + address, and the address alone, refuse outright;
     *  - the email ceiling (all addresses) does NOT refuse the right password:
     *    the password is still checked, and only a wrong one is turned away.
     */
    const pair = `${THROTTLE_PREFIX}pw:pair:${email}|${clientIp ?? ""}`;
    const address = clientIp ? `${THROTTLE_PREFIX}pw:ip:${clientIp}` : null;
    const ceiling = `${THROTTLE_PREFIX}pw:email:${email}`;
    let refused = false;
    try {
      await consumeAttempt(pair, ADMIN_PASSWORD_PAIR_LIMIT);
      if (address) await consumeAttempt(address, ADMIN_PASSWORD_ADDRESS_LIMIT);
    } catch {
      refused = true;
    }
    if (refused) {
      await this.passwordThrottled(email, clientIp);
      throw tooMany("too_many_passwords");
    }
    let ceilingHit = false;
    try {
      await consumeAttempt(ceiling, ADMIN_PASSWORD_EMAIL_CEILING);
    } catch {
      ceilingHit = true;
    }

    const [account] = await db()
      .select({
        id: users.id,
        role: users.role,
        status: users.status,
        deletedAt: users.deletedAt,
        passwordHash: userCredentials.passwordHash,
      })
      .from(users)
      .leftJoin(userCredentials, eq(userCredentials.userId, users.id))
      .where(eq(sql`lower(${users.email})`, email))
      .limit(1);

    // A missing account still does the hashing work (see AuthService.signIn),
    // so the three failures below cost the same and read the same.
    const passwordOk = await verifyPassword(
      parsed.password,
      account?.passwordHash ?? (await dummyPasswordHash()),
    );

    if (
      !account ||
      !account.passwordHash ||
      !passwordOk ||
      account.role !== "admin" ||
      account.deletedAt !== null ||
      account.status !== "active"
    ) {
      logSecurityEvent("admin_sign_in_failed", {
        clientIp,
        reason: "password",
      });
      if (ceilingHit) {
        await this.passwordThrottled(email, clientIp);
        throw tooMany("too_many_passwords");
      }
      // Only an existing administrator gets a row: the table is not a place
      // to write whatever a stranger types, and the throttle bounds the rest.
      if (account?.role === "admin") {
        await recordAdminAudit({
          eventType: "password_failed",
          outcome: "failure",
          userId: account.id,
          clientIp,
        });
      } else {
        // A comparable single-row write, so an unknown or non-admin address does
        // not answer measurably faster than an administrator's (which pays for
        // the audit insert). Reduces the difference; it cannot prove it is zero.
        await consumeAttempt(
          `${THROTTLE_PREFIX}pw:pad:${Math.floor(Math.random() * 8)}`,
          { limit: Number.MAX_SAFE_INTEGER, windowMs: 3600_000, message: "" },
        ).catch(() => undefined);
      }
      throw badLogin();
    }

    // Right password: not a failure, so give the attempts back.
    await releaseAttempt(pair);
    if (address) await releaseAttempt(address);
    if (!ceilingHit) await releaseAttempt(ceiling);

    // But a right password can still mint a challenge and an audit row each
    // time, so successes are bounded too: per account AND address, so only the
    // address doing it is stopped. Old expired challenges are swept as we go.
    try {
      await consumeAttempt(
        `${THROTTLE_PREFIX}pw:ok:${account.id}|${clientIp ?? ""}`,
        ADMIN_PASSWORD_SUCCESS_LIMIT,
      );
    } catch {
      logSecurityEvent("admin_sign_in_rate_limited", { clientIp });
      throw tooMany("too_many_passwords");
    }
    await this.purgeStaleChallenges();

    // After the password, so a visitor learns nothing about the server's
    // state without already holding an administrator's password.
    this.requireKey();
    return this.createChallenge(account.id, clientIp, db(), false);
  }

  // ---- enrolment ----------------------------------------------------------

  /**
   * The secret to put in an authenticator app. Needs the one-time enrolment
   * code (or a challenge the bootstrap authorised); idempotent after that (a
   * reload shows the same secret), and refused once enrolment is finished.
   */
  async startEnrolment(
    params: unknown,
    context: AdminRequestContext = {},
  ): Promise<{ secret: string; otpauthUri: string }> {
    const { challengeToken, enrolmentCode } = parse(
      startEnrolmentSchema,
      params,
    );
    const challenge = await this.liveChallenge(challengeToken);
    const user = await this.adminUser(challenge.userId);
    if (!user) throw challengeGone();
    const key = this.requireKey();

    const [existing] = await db()
      .select()
      .from(adminCredentials)
      .where(eq(adminCredentials.userId, user.id))
      .limit(1);
    if (existing?.enrolledAt) {
      throw new AppError(
        "forbidden",
        "An authenticator is already set up for this account.",
        { details: { reason: "already_enrolled" } },
      );
    }

    if (!challenge.enrolAuthorised) {
      await this.spendEnrolmentCode(
        challengeToken,
        user.id,
        enrolmentCode,
        context,
      );
    }

    let secret: Buffer;
    if (existing) {
      secret = this.decrypt(existing.totpSecretEnc, key, user.id);
    } else {
      secret = generateTotpSecret();
      await db()
        .insert(adminCredentials)
        .values({
          userId: user.id,
          totpSecretEnc: encryptSecret(secret, key, user.id),
        })
        // Two tabs starting at once: the first one's secret stands.
        .onConflictDoNothing();
      const [stored] = await db()
        .select()
        .from(adminCredentials)
        .where(eq(adminCredentials.userId, user.id))
        .limit(1);
      secret = this.decrypt(stored!.totpSecretEnc, key, user.id);
    }

    const text = base32Encode(secret);
    return {
      secret: text,
      otpauthUri: otpauthUri({
        issuer: ISSUER,
        account: user.email,
        secret: text,
      }),
    };
  }

  /**
   * Prove the authenticator works. Returns the recovery codes, which exist in
   * plaintext only in this response. Issues NO session: the administrator then
   * signs in at /admin/login like every other time.
   */
  async completeEnrolment(
    params: unknown,
    context: AdminRequestContext = {},
  ): Promise<{ recoveryCodes: string[] }> {
    const { challengeToken, code } = parse(codeSchema, params);
    const challenge = await this.reserveAttempt(challengeToken);
    const user = await this.adminUser(challenge.userId);
    if (!user) throw challengeGone();
    const key = this.requireKey();
    // Setup is only for a sign-in that showed the enrolment code (or the
    // bootstrap's token): a password alone never reaches this point.
    if (!challenge.enrolAuthorised) throw enrolmentCodeInvalid();
    await this.reserveCode("code", user.id, context.clientIp);

    const [credential] = await db()
      .select()
      .from(adminCredentials)
      .where(eq(adminCredentials.userId, user.id))
      .limit(1);
    const checked =
      credential && !credential.enrolledAt
        ? checkTotp(
            this.decrypt(credential.totpSecretEnc, key, user.id),
            code,
            this.clock(),
            null,
          )
        : { status: "wrong" as const };
    if (checked.status !== "ok") {
      await this.failSecondStep(user.id, context.clientIp);
      throw codeInvalid();
    }
    const step = checked.step;

    const recoveryCodes = generateRecoveryCodes();
    try {
      await db().transaction(async (tx) => {
        const [enrolled] = await tx
          .update(adminCredentials)
          .set({
            enrolledAt: new Date(),
            lastTotpStep: step,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(adminCredentials.userId, user.id),
              isNull(adminCredentials.enrolledAt),
            ),
          )
          .returning({ userId: adminCredentials.userId });
        if (!enrolled) throw new Rejected();
        await this.spendChallenge(tx, challenge.id);

        // Setup is done: the one-time enrolment code, if one was used, is spent.
        await tx
          .update(adminEnrolmentCodes)
          .set({ usedAt: new Date() })
          .where(
            and(
              eq(adminEnrolmentCodes.userId, user.id),
              isNull(adminEnrolmentCodes.usedAt),
            ),
          );
        await tx
          .delete(adminRecoveryCodes)
          .where(eq(adminRecoveryCodes.userId, user.id));
        await tx.insert(adminRecoveryCodes).values(
          recoveryCodes.map((recovery) => ({
            userId: user.id,
            codeHash: hashRecoveryCode(recovery, key),
          })),
        );
        await recordAdminAudit(
          {
            eventType: "enrolment_completed",
            outcome: "success",
            userId: user.id,
            clientIp: context.clientIp,
          },
          tx,
        );
      });
    } catch (caught) {
      if (caught instanceof Rejected) throw challengeGone();
      throw caught;
    }
    await this.codesPassed("code", user.id, context.clientIp);
    return { recoveryCodes };
  }

  // ---- step two -----------------------------------------------------------

  async verifySecondStep(
    params: unknown,
    context: AdminRequestContext = {},
  ): Promise<AdminSignedIn> {
    const { challengeToken, code } = parse(codeSchema, params);
    // The attempt is counted BEFORE the code is looked at, atomically, so
    // twelve parallel guesses still get five tries between them.
    const challenge = await this.reserveAttempt(challengeToken);
    const user = await this.adminUser(challenge.userId);
    if (!user) throw challengeGone();
    const key = this.requireKey();
    await this.reserveCode("code", user.id, context.clientIp);

    const [credential] = await db()
      .select()
      .from(adminCredentials)
      .where(eq(adminCredentials.userId, user.id))
      .limit(1);

    // Not enrolled means no code can be right: enrolment is the only way on.
    let spend: ((tx: Tx) => Promise<boolean>) | null = null;
    let recovery = false;
    if (credential?.enrolledAt) {
      // Read the secret first whatever kind of code this is, so a changed key
      // is the same neutral "unavailable" for a recovery code as for a TOTP code
      // (a recovery code never touches the secret, and would otherwise just
      // look wrong).
      const secret = this.decrypt(credential.totpSecretEnc, key, user.id);
      if (normaliseTotpCode(code) !== null) {
        // The account-wide cap is taken BEFORE the code is looked at (so a
        // tripped account refuses a right code exactly like a wrong one) and
        // given back if the code turns out to be right or a replay.
        await this.reserveTotpCap(user.id, context.clientIp);
        const checked = checkTotp(
          secret,
          code,
          this.clock(),
          credential.lastTotpStep,
        );
        if (checked.status !== "wrong") await this.releaseTotpCap(user.id);
        if (checked.status === "replayed") {
          await this.failSecondStep(user.id, context.clientIp);
          throw codeReplayed();
        }
        if (checked.status === "ok") {
          const step = checked.step;
          spend = async (tx) =>
            (
              await tx
                .update(adminCredentials)
                .set({ lastTotpStep: step, updatedAt: new Date() })
                .where(
                  and(
                    eq(adminCredentials.userId, user.id),
                    or(
                      isNull(adminCredentials.lastTotpStep),
                      lt(adminCredentials.lastTotpStep, step),
                    ),
                  ),
                )
                .returning({ userId: adminCredentials.userId })
            ).length === 1;
        }
      } else if (normaliseRecoveryCode(code) !== null) {
        recovery = true;
        const hash = hashRecoveryCode(code, key);
        spend = async (tx) =>
          (
            await tx
              .update(adminRecoveryCodes)
              .set({ usedAt: new Date() })
              .where(
                and(
                  eq(adminRecoveryCodes.userId, user.id),
                  eq(adminRecoveryCodes.codeHash, hash),
                  isNull(adminRecoveryCodes.usedAt),
                ),
              )
              .returning({ id: adminRecoveryCodes.id })
          ).length === 1;
      }
    }

    if (!spend) {
      await this.failSecondStep(user.id, context.clientIp);
      throw codeInvalid();
    }

    try {
      const session = await db().transaction(async (tx) => {
        // The code and the challenge are each spent by a conditional update
        // that only one request can win, so a code or a challenge used by two
        // requests at once signs in at most one of them.
        if (!(await spend!(tx))) throw new Rejected();
        await this.spendChallenge(tx, challenge.id);
        const issued = await insertSession(tx, {
          userId: user.id,
          ttlMs: ADMIN_SESSION_MAX_MS,
          userAgent: context.userAgent,
          twoFactorAt: new Date(),
        });
        if (recovery) {
          await recordAdminAudit(
            {
              eventType: "recovery_code_used",
              outcome: "success",
              userId: user.id,
              clientIp: context.clientIp,
            },
            tx,
          );
        }
        await recordAdminAudit(
          {
            eventType: "sign_in_succeeded",
            outcome: "success",
            userId: user.id,
            clientIp: context.clientIp,
          },
          tx,
        );
        return issued;
      });

      await this.codesPassed("code", user.id, context.clientIp);
      await clearAttempts(
        `${THROTTLE_PREFIX}pw:email:${user.email.toLowerCase()}`,
      );
      return {
        ...session,
        userId: user.id,
        preferredLocale: user.preferredLocale === "ar" ? "ar" : "en",
      };
    } catch (caught) {
      if (caught instanceof Rejected) {
        await this.failSecondStep(user.id, context.clientIp);
        throw codeInvalid();
      }
      throw caught;
    }
  }

  // ---- bootstrap ----------------------------------------------------------

  /**
   * Whether `/admin/bootstrap` exists: a setup token is configured, and either
   * no administrator exists and the token is unspent, or an earlier setup with
   * this token was interrupted and can still be resumed (see `spentState`).
   */
  async bootstrapAvailable(): Promise<boolean> {
    const configured = adminBootstrapToken();
    if (configured === undefined) return false;
    const state = await this.spentState(configured);
    if (state.resumableFor !== null) return true;
    return !state.spent && !(await this.adminExists());
  }

  /**
   * Whether this setup token has been used, and if so whether that setup can
   * still be resumed.
   *
   * The token is single-use: using it writes two `bootstrap_used` audit rows,
   * one with a KEYED fingerprint of it and one with a key-independent digest,
   * so it stays spent even if every administrator is later erased while the
   * token is still configured, and even if `ADMIN_2FA_KEY` is rotated. (The
   * digest is 48 bits of SHA-256 of a 32+ character secret; it reveals nothing
   * usable.) The digest alone is enough to recognise a spent token when the
   * key is missing.
   *
   * A setup that was INTERRUPTED (the administrator it made has not finished
   * enrolling an authenticator) is resumable for 24 hours from the use, by the
   * same token and that account's password: an owner whose page reloaded, or
   * whose authenticator took a while to install, is never stranded and never
   * needs a database command. Once enrolment completes, or the window passes,
   * the token is dead.
   */
  private async spentState(
    token: string,
    executor: Pick<ReturnType<typeof db>, "select"> = db(),
  ): Promise<{ spent: boolean; resumableFor: string | null }> {
    const key = adminTwoFactorKey();
    const fingerprints = [tokenDigest(token)];
    if (key) fingerprints.push(tokenFingerprint(token, key));
    const [row] = await executor
      .select({
        userId: adminAuditEvents.userId,
        occurredAt: adminAuditEvents.occurredAt,
      })
      .from(adminAuditEvents)
      .where(
        and(
          eq(adminAuditEvents.eventType, "bootstrap_used"),
          eq(adminAuditEvents.outcome, "success"),
          inArray(adminAuditEvents.fingerprint, fingerprints),
        ),
      )
      .orderBy(desc(adminAuditEvents.occurredAt))
      .limit(1);
    if (!row) return { spent: false, resumableFor: null };
    if (
      row.userId === null ||
      this.clock() - row.occurredAt.getTime() > ADMIN_ENROLMENT_CODE_TTL_MS
    ) {
      return { spent: true, resumableFor: null };
    }
    // An enrolment code issued after the bootstrap (`admin:reset-2fa`, or
    // `admin:promote`) means someone with database access took over the way in:
    // that code, with its rate limits and audit, is the only door from then on,
    // so the token path must not skip it.
    const [issued] = await executor
      .select({ at: adminAuditEvents.occurredAt })
      .from(adminAuditEvents)
      .where(
        and(
          eq(adminAuditEvents.eventType, "enrolment_code_issued"),
          eq(adminAuditEvents.userId, row.userId),
          gt(adminAuditEvents.occurredAt, row.occurredAt),
        ),
      )
      .limit(1);
    if (issued) return { spent: true, resumableFor: null };
    const [account] = await executor
      .select({
        id: users.id,
        role: users.role,
        enrolledAt: adminCredentials.enrolledAt,
      })
      .from(users)
      .leftJoin(adminCredentials, eq(adminCredentials.userId, users.id))
      .where(eq(users.id, row.userId))
      .limit(1);
    const resumable =
      account !== undefined &&
      account.role === "admin" &&
      account.enrolledAt === null;
    return { spent: true, resumableFor: resumable ? row.userId : null };
  }

  /**
   * Make the first administrator from the site. Works only while NO
   * administrator exists and only with the configured one-time token; the
   * check and the promotion happen under one advisory lock, so two requests
   * cannot both win. The account's sessions end, and the caller is sent into
   * enrolment: it is an administrator in name only until it has finished
   * enrolling and signed in at /admin/login.
   */
  async bootstrap(
    params: unknown,
    context: AdminRequestContext = {},
  ): Promise<AdminChallenge> {
    const configured = adminBootstrapToken();
    // "Off", "already used" and "an administrator exists" are all a plain 404:
    // nothing to learn here. The one exception is an interrupted setup that can
    // still be resumed (see `spentState`).
    const state = configured
      ? await this.spentState(configured)
      : { spent: false, resumableFor: null };
    if (
      !configured ||
      (state.resumableFor === null &&
        (state.spent || (await this.adminExists())))
    ) {
      throw notFound();
    }
    const parsed = parse(bootstrapSchema, params);
    const { clientIp } = context;

    // Counted on FAILURES, like the password step: the attempt is reserved
    // here, atomically and before anything is checked (so a parallel burst
    // cannot exceed it), and given back below if the token and the account both
    // turn out right. "Enter the same details again" is how an interrupted
    // setup is resumed, so a success must not use up the allowance.
    // Per address first, on every attempt. The shared allowance is only spent
    // by attempts that already had the right token, so a stranger who does not
    // know it cannot use it up for the real owner.
    const addressKey = `${THROTTLE_PREFIX}bootstrap:ip:${clientIp ?? "unknown"}`;
    const sharedKey = `${THROTTLE_PREFIX}bootstrap:all`;
    try {
      await consumeAttempt(addressKey, ADMIN_BOOTSTRAP_ADDRESS_LIMIT);
    } catch {
      logSecurityEvent("admin_sign_in_rate_limited", { clientIp });
      await recordThrottledOnce("bootstrap", { clientIp });
      throw tooMany("too_many_bootstrap");
    }
    const tokenOk = sameSecret(parsed.token, configured);
    if (tokenOk) {
      try {
        await consumeAttempt(sharedKey, ADMIN_BOOTSTRAP_GLOBAL_LIMIT);
      } catch {
        logSecurityEvent("admin_sign_in_rate_limited", { clientIp });
        await recordThrottledOnce("bootstrap", { clientIp });
        throw tooMany("too_many_bootstrap");
      }
    }
    const giveBack = async () => {
      await releaseAttempt(addressKey);
      await releaseAttempt(sharedKey);
    };

    const email = parsed.email.toLowerCase();
    const [account] = await db()
      .select({
        id: users.id,
        role: users.role,
        status: users.status,
        deletedAt: users.deletedAt,
        passwordHash: userCredentials.passwordHash,
      })
      .from(users)
      .leftJoin(userCredentials, eq(userCredentials.userId, users.id))
      .where(eq(sql`lower(${users.email})`, email))
      .limit(1);

    // The password is always checked, so which input was wrong is not visible.
    const passwordOk = await verifyPassword(
      parsed.password,
      account?.passwordHash ?? (await dummyPasswordHash()),
    );
    const resuming = state.resumableFor !== null;
    if (
      !tokenOk ||
      !passwordOk ||
      !account ||
      !account.passwordHash ||
      // A fresh setup promotes an ordinary account; a resumed one is for the
      // very account the interrupted setup made, and for no other.
      (resuming
        ? account.id !== state.resumableFor
        : account.role === "admin") ||
      account.deletedAt !== null ||
      account.status !== "active"
    ) {
      logSecurityEvent("admin_sign_in_failed", {
        clientIp,
        reason: "bootstrap",
      });
      await this.bootstrapFailed(clientIp);
      throw badBootstrap();
    }
    // Only now, with the token and the account both right.
    const key = this.requireKey();

    if (resuming) {
      // Nothing to promote: the account is already the administrator this setup
      // made. A new, authorised enrolment challenge lets it finish; the pending
      // authenticator secret, if one was shown, is shown again.
      const resumed = await this.createChallenge(
        account.id,
        context.clientIp,
        db(),
        true,
      );
      await this.purgeStaleChallenges();
      await giveBack();
      return resumed;
    }

    const challenge = await db().transaction(async (tx) => {
      await tx.execute(BOOTSTRAP_LOCK);
      const [other] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, "admin"))
        .limit(1);
      if (other || (await this.spentState(configured, tx)).spent) {
        throw notFound();
      }

      await tx
        .update(users)
        .set({ role: "admin", updatedAt: new Date() })
        .where(eq(users.id, account.id));
      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(
          and(eq(sessions.userId, account.id), isNull(sessions.revokedAt)),
        );
      // The setup token's keyed fingerprint and its key-independent digest,
      // not the client address: these rows are what make the token single-use.
      for (const fingerprint of [
        tokenFingerprint(configured, key),
        tokenDigest(configured),
      ]) {
        await recordAdminAudit(
          {
            eventType: "bootstrap_used",
            outcome: "success",
            userId: account.id,
            fingerprint,
          },
          tx,
        );
      }
      return this.createChallenge(account.id, context.clientIp, tx, true);
    });

    logSecurityEvent("admin_bootstrap_used", {
      clientIp: context.clientIp,
      userId: account.id,
    });
    await giveBack();
    return challenge;
  }

  // ---- password change ----------------------------------------------------

  /**
   * Change the signed-in administrator's password. Needs the current password
   * AND a current authenticator code (a recovery code does not do), and ends
   * EVERY session of the account, this one included: sign in again.
   */
  async changePassword(
    actor: Actor,
    params: unknown,
    context: AdminRequestContext = {},
  ): Promise<void> {
    const admin = requireRole(actor, "admin");
    const parsed = parse(changePasswordSchema, params);
    if (parsed.newPassword === parsed.currentPassword) {
      throw validationFailed(
        "Choose a password different from the current one.",
      );
    }
    const key = this.requireKey();
    await this.reserveCode("code", admin.userId, context.clientIp);
    await this.reserveTotpCap(admin.userId, context.clientIp);

    const [row] = await db()
      .select({
        passwordHash: userCredentials.passwordHash,
        secretEnc: adminCredentials.totpSecretEnc,
        enrolledAt: adminCredentials.enrolledAt,
        lastTotpStep: adminCredentials.lastTotpStep,
      })
      .from(userCredentials)
      .leftJoin(
        adminCredentials,
        eq(adminCredentials.userId, userCredentials.userId),
      )
      .where(eq(userCredentials.userId, admin.userId))
      .limit(1);

    const passwordOk = await verifyPassword(
      parsed.currentPassword,
      row?.passwordHash ?? (await dummyPasswordHash()),
    );
    const checked =
      row?.secretEnc && row.enrolledAt
        ? checkTotp(
            this.decrypt(row.secretEnc, key, admin.userId),
            parsed.code,
            this.clock(),
            row.lastTotpStep,
          )
        : { status: "wrong" as const };
    // A right (or replayed) code is not a wrong guess, whatever the password was.
    if (checked.status !== "wrong") await this.releaseTotpCap(admin.userId);
    if (!row || !passwordOk || checked.status !== "ok") {
      await recordAdminAudit({
        eventType: "password_changed",
        outcome: "failure",
        userId: admin.userId,
        clientIp: context.clientIp,
      });
      if (passwordOk && checked.status === "replayed") throw codeReplayed();
      throw new AppError(
        "unauthenticated",
        "The current password or the code is incorrect.",
        { details: { reason: "reauth_failed" } },
      );
    }

    const step = checked.step;
    const newHash = await hashPassword(parsed.newPassword);
    try {
      await db().transaction(async (tx) => {
        const [advanced] = await tx
          .update(adminCredentials)
          .set({ lastTotpStep: step, updatedAt: new Date() })
          .where(
            and(
              eq(adminCredentials.userId, admin.userId),
              or(
                isNull(adminCredentials.lastTotpStep),
                lt(adminCredentials.lastTotpStep, step),
              ),
            ),
          )
          .returning({ userId: adminCredentials.userId });
        if (!advanced) throw new Rejected();

        await tx
          .update(userCredentials)
          .set({ passwordHash: newHash, updatedAt: new Date() })
          .where(eq(userCredentials.userId, admin.userId));
        await tx
          .update(sessions)
          .set({ revokedAt: new Date() })
          .where(
            and(eq(sessions.userId, admin.userId), isNull(sessions.revokedAt)),
          );
        // A challenge made with the old password must not finish afterwards.
        await tx
          .delete(adminLoginChallenges)
          .where(eq(adminLoginChallenges.userId, admin.userId));
        await recordAdminAudit(
          {
            eventType: "password_changed",
            outcome: "success",
            userId: admin.userId,
            clientIp: context.clientIp,
          },
          tx,
        );
      });
    } catch (caught) {
      if (caught instanceof Rejected) {
        throw new AppError("unauthenticated", "That code was already used.", {
          details: { reason: "reauth_failed" },
        });
      }
      throw caught;
    }
    await this.codesPassed("code", admin.userId, context.clientIp);
  }

  // ---- internals ----------------------------------------------------------

  private requireKey(): Buffer {
    const key = adminTwoFactorKey();
    if (!key) {
      // The cause is for the operator. The visitor is told only that sign-in
      // is unavailable: no setting name, no remedy (D-0052).
      console.error(
        "[admin-auth] ADMIN_2FA_KEY is missing, malformed or too weak: administrator sign-in is refused until it is set.",
      );
      throw unavailable(UNAVAILABLE);
    }
    return key;
  }

  private decrypt(blob: string, key: Buffer, owner: string): Buffer {
    try {
      return decryptSecret(blob, key, owner);
    } catch (caught) {
      // The key was changed, or the row was edited. The way out is
      // `pnpm admin:reset-2fa`; that goes to the log, not to the visitor.
      console.error(
        caught instanceof TwoFactorKeyChangedError
          ? "[admin-auth] ADMIN_2FA_KEY has changed since authenticators were stored. Run pnpm admin:reset-2fa for each administrator."
          : "[admin-auth] An administrator's stored authenticator cannot be read. Run pnpm admin:reset-2fa for that account.",
      );
      throw unavailable(UNAVAILABLE, { cause: caught });
    }
  }

  private async adminExists(): Promise<boolean> {
    const [row] = await db()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, "admin"))
      .limit(1);
    return row !== undefined;
  }

  /** The account, if it is still an active administrator. */
  private async adminUser(userId: string) {
    const [user] = await db()
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        status: users.status,
        deletedAt: users.deletedAt,
        preferredLocale: users.preferredLocale,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (
      !user ||
      user.role !== "admin" ||
      user.status !== "active" ||
      user.deletedAt !== null
    ) {
      return null;
    }
    return user;
  }

  private async createChallenge(
    userId: string,
    clientIp: string | null | undefined,
    executor: Pick<ReturnType<typeof db>, "insert" | "select">,
    authorised: boolean,
  ): Promise<AdminChallenge> {
    const token = createSessionToken();
    const expiresAt = new Date(this.clock() + ADMIN_CHALLENGE_TTL_MS);
    await executor.insert(adminLoginChallenges).values({
      userId,
      tokenHash: hashSessionToken(token),
      expiresAt,
      enrolAuthorised: authorised,
    });
    await recordAdminAudit(
      {
        eventType: "challenge_created",
        outcome: "success",
        userId,
        clientIp,
      },
      executor,
    );
    const [credential] = await executor
      .select({ enrolledAt: adminCredentials.enrolledAt })
      .from(adminCredentials)
      .where(eq(adminCredentials.userId, userId))
      .limit(1);
    const next = credential?.enrolledAt ? "totp" : "enrol";
    return {
      challengeToken: token,
      expiresAt,
      next,
      enrolCodeRequired: next === "enrol" && !authorised,
    };
  }

  /** A challenge that can still be used, without counting an attempt. */
  private async liveChallenge(token: string) {
    const [row] = await db()
      .select({
        id: adminLoginChallenges.id,
        userId: adminLoginChallenges.userId,
        enrolAuthorised: adminLoginChallenges.enrolAuthorised,
      })
      .from(adminLoginChallenges)
      .where(
        and(
          eq(adminLoginChallenges.tokenHash, hashSessionToken(token)),
          isNull(adminLoginChallenges.usedAt),
          gt(adminLoginChallenges.expiresAt, new Date(this.clock())),
          lt(adminLoginChallenges.attempts, ADMIN_CHALLENGE_MAX_ATTEMPTS),
        ),
      )
      .limit(1);
    if (!row) throw await this.whyGone(token);
    return row;
  }

  /**
   * Count one attempt on the challenge and return it, or refuse. One
   * conditional UPDATE, so concurrent requests cannot exceed the bound.
   */
  private async reserveAttempt(token: string) {
    const [row] = await db()
      .update(adminLoginChallenges)
      .set({ attempts: sql`${adminLoginChallenges.attempts} + 1` })
      .where(
        and(
          eq(adminLoginChallenges.tokenHash, hashSessionToken(token)),
          isNull(adminLoginChallenges.usedAt),
          gt(adminLoginChallenges.expiresAt, new Date(this.clock())),
          lt(adminLoginChallenges.attempts, ADMIN_CHALLENGE_MAX_ATTEMPTS),
        ),
      )
      .returning({
        id: adminLoginChallenges.id,
        userId: adminLoginChallenges.userId,
        enrolAuthorised: adminLoginChallenges.enrolAuthorised,
      });
    if (!row) throw await this.whyGone(token);
    return row;
  }

  /**
   * Why a challenge cannot be used: used up by wrong codes (said as such, with
   * the wait, not "expired"), or gone/expired/unknown.
   */
  private async whyGone(token: string): Promise<AppError> {
    const [row] = await db()
      .select({ attempts: adminLoginChallenges.attempts })
      .from(adminLoginChallenges)
      .where(
        and(
          eq(adminLoginChallenges.tokenHash, hashSessionToken(token)),
          isNull(adminLoginChallenges.usedAt),
          gt(adminLoginChallenges.expiresAt, new Date(this.clock())),
        ),
      )
      .limit(1);
    return row && row.attempts >= ADMIN_CHALLENGE_MAX_ATTEMPTS
      ? tooMany("too_many_codes")
      : challengeGone();
  }

  private async spendChallenge(tx: Tx, challengeId: string): Promise<void> {
    const [spent] = await tx
      .update(adminLoginChallenges)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(adminLoginChallenges.id, challengeId),
          isNull(adminLoginChallenges.usedAt),
        ),
      )
      .returning({ id: adminLoginChallenges.id });
    if (!spent) throw new Rejected();
  }

  /**
   * A refused password step: logged, and audited once if the email is an
   * administrator's. The work is the same for every email (a lookup, then one
   * bucket write), so how long a refusal takes does not say whether the address
   * belongs to an administrator; only the very first audit row per window costs
   * an extra insert.
   */
  private async passwordThrottled(
    email: string,
    clientIp: string | null | undefined,
  ): Promise<void> {
    logSecurityEvent("admin_sign_in_rate_limited", { clientIp });
    const [account] = await db()
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(eq(sql`lower(${users.email})`, email))
      .limit(1);
    const admin = account?.role === "admin" ? account : null;
    await recordThrottledOnce(
      admin ? `user:${admin.id}` : "other",
      { userId: admin?.id ?? null, clientIp },
      { write: admin !== null },
    );
  }

  /**
   * Wrong codes are limited per account AND address (so someone who only knows
   * the password cannot lock the real administrator out from elsewhere). The
   * attempt is counted BEFORE the code is looked at, in one atomic statement,
   * so a burst of parallel guesses is bounded; a right code gives it back
   * (`codesPassed`). `scope` separates sign-in codes from enrolment codes.
   */
  private async reserveCode(
    scope: "code" | "enrolcode",
    userId: string,
    clientIp: string | null | undefined,
  ): Promise<void> {
    try {
      await consumeAttempt(
        `${THROTTLE_PREFIX}${scope}:user:${userId}|${clientIp ?? ""}`,
        ADMIN_SECOND_STEP_LIMIT,
      );
    } catch {
      logSecurityEvent("admin_sign_in_rate_limited", { clientIp, userId });
      await recordThrottledOnce(`${scope}:${userId}`, { userId, clientIp });
      throw tooMany(scope === "code" ? "too_many_codes" : "too_many_attempts");
    }
  }

  /**
   * The account-wide cap on wrong authenticator codes (all addresses, a day;
   * see `ADMIN_TOTP_ACCOUNT_CAP`). Taken before the code is checked and given
   * back by `releaseTotpCap` if the code was right, so once it is spent the
   * authenticator path refuses a right code too. Recovery codes do not use it.
   * The first refusal is audited (a `throttled` row).
   */
  private async reserveTotpCap(
    userId: string,
    clientIp: string | null | undefined,
  ): Promise<void> {
    try {
      await consumeAttempt(
        `${THROTTLE_PREFIX}totpcap:${userId}`,
        ADMIN_TOTP_ACCOUNT_CAP,
      );
    } catch {
      logSecurityEvent("admin_sign_in_rate_limited", { clientIp, userId });
      await recordThrottledOnce(`totpcap:${userId}`, { userId, clientIp });
      throw tooMany("totp_locked");
    }
  }

  private async releaseTotpCap(userId: string): Promise<void> {
    await releaseAttempt(`${THROTTLE_PREFIX}totpcap:${userId}`);
  }

  /** Sweep expired challenges more than an hour old, a few at a time. */
  private async purgeStaleChallenges(): Promise<void> {
    await db().execute(sql`
      delete from admin_login_challenges
      where id in (
        select id from admin_login_challenges
        where expires_at < now() - interval '1 hour'
        limit 100
      )`);
  }

  /** A right code gives back the attempt `reserveCode` took. */
  private async codesPassed(
    scope: "code" | "enrolcode",
    userId: string,
    clientIp: string | null | undefined,
  ): Promise<void> {
    await releaseAttempt(
      `${THROTTLE_PREFIX}${scope}:user:${userId}|${clientIp ?? ""}`,
    );
  }

  private async failSecondStep(
    userId: string,
    clientIp: string | null | undefined,
  ): Promise<void> {
    logSecurityEvent("admin_sign_in_failed", {
      clientIp,
      userId,
      reason: "code",
    });
    await recordAdminAudit({
      eventType: "totp_failed",
      outcome: "failure",
      userId,
      clientIp,
    });
  }

  /**
   * Check and spend the one-time enrolment code, and mark the challenge as
   * allowed to set up an authenticator. The attempt counts against the
   * challenge and the account/address allowance; a wrong, expired or already
   * spent code is the same refusal and is audited.
   */
  private async spendEnrolmentCode(
    challengeToken: string,
    userId: string,
    given: string | undefined,
    context: AdminRequestContext,
  ): Promise<void> {
    const challenge = await this.reserveAttempt(challengeToken);
    await this.reserveCode("enrolcode", userId, context.clientIp);

    const normal = normaliseEnrolmentCode(given);
    const [row] = await db()
      .select()
      .from(adminEnrolmentCodes)
      .where(eq(adminEnrolmentCodes.userId, userId))
      .limit(1);
    // Compared in constant time, and against a stand-in when there is nothing
    // to compare, so a missing code costs the same as a wrong one.
    const givenHash = hashEnrolmentCode(normal ?? "aaaaa-aaaaa-aaaaa-aaaaa");
    const sameCode = sameHash(givenHash, row?.codeHash ?? "0".repeat(64));
    const usable =
      normal !== null &&
      sameCode &&
      row !== undefined &&
      row.usedAt === null &&
      row.expiresAt.getTime() > this.clock();

    if (usable) {
      // The code is NOT spent here. It is spent when enrolment COMPLETES, so
      // a reload or a slow authenticator install does not strand the person:
      // until then (and within its 24 hours) the same code starts setup again.
      await db()
        .update(adminLoginChallenges)
        .set({ enrolAuthorised: true })
        .where(eq(adminLoginChallenges.id, challenge.id));
      await this.codesPassed("enrolcode", userId, context.clientIp);
      return;
    }

    logSecurityEvent("admin_sign_in_failed", {
      clientIp: context.clientIp,
      userId,
      reason: "enrolment_code",
    });
    await recordAdminAudit({
      eventType: "enrolment_code_failed",
      outcome: "failure",
      userId,
      clientIp: context.clientIp,
    });
    throw enrolmentCodeInvalid();
  }

  /**
   * A refused bootstrap attempt: logged, and written to the audit trail as
   * UNATTRIBUTED (it is a stranger's, never the account's). At most 60 an hour
   * are written, so a flood cannot fill the table; the log has the rest.
   */
  private async bootstrapFailed(
    clientIp: string | null | undefined,
  ): Promise<void> {
    try {
      await consumeAttempt(`${THROTTLE_PREFIX}bootstrap:fail-audit`, {
        limit: 60,
        windowMs: 60 * 60 * 1000,
        message: "enough recorded",
      });
    } catch {
      return;
    }
    await recordAdminAudit({
      eventType: "bootstrap_failed",
      outcome: "failure",
      clientIp,
      attribution: "unattributed",
    });
  }
}

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
