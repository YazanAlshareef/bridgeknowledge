import { createHash, timingSafeEqual } from "node:crypto";

import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";

import { adminBootstrapToken, adminTwoFactorKey } from "@/lib/env";
import {
  base32Encode,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  normaliseRecoveryCode,
  TwoFactorKeyChangedError,
  normaliseTotpCode,
  otpauthUri,
  verifyTotp,
} from "@/server/auth/admin-2fa";
import { requireRole, type Actor } from "@/server/auth/context";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { insertSession } from "@/server/auth/session-store";
import {
  createSessionToken,
  hashSessionToken,
} from "@/server/auth/session-token";
import { db } from "@/server/db/client";
import {
  adminCredentials,
  adminLoginChallenges,
  adminRecoveryCodes,
  sessions,
  userCredentials,
  users,
} from "@/server/db/schema";
import {
  ADMIN_CHALLENGE_MAX_ATTEMPTS,
  ADMIN_CHALLENGE_TTL_MS,
  ADMIN_SESSION_MAX_MS,
} from "@/server/domain/admin-auth";
import { MAX_PASSWORD_LENGTH } from "@/server/auth/password";
import {
  AppError,
  notFound,
  unauthenticated,
  validationFailed,
} from "@/server/errors";
import type { ProductLocale } from "@/server/domain/locale";
import {
  ADMIN_BOOTSTRAP_ADDRESS_LIMIT,
  ADMIN_BOOTSTRAP_GLOBAL_LIMIT,
  ADMIN_PASSWORD_ADDRESS_LIMIT,
  ADMIN_PASSWORD_EMAIL_LIMIT,
  ADMIN_SECOND_STEP_LIMIT,
  clearAttempts,
  clearAttemptsWithPrefix,
  consumeAttempt,
} from "@/server/security/rate-limit";
import { logSecurityEvent } from "@/server/security/security-log";
import { recordAdminAudit } from "@/server/services/admin-audit";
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
 * would need the second factor refuses, naming the cause, and never falls back
 * to a password alone.
 */

const ISSUER = "Bridge Knowledge";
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
const notConfigured = () =>
  new AppError(
    "internal",
    "Administrator sign-in is not set up on this server.",
    { details: { reason: "admin_2fa_not_configured" } },
  );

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

const challengeOnlySchema = z
  .object({ challengeToken: challengeTokenSchema })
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

/** Never matches anything: a real stored format, so a missing account costs a real check. */
const DUMMY_HASH =
  "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(88);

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
    this.requireKey();

    await this.throttle(
      [
        clientIp
          ? [
              `${THROTTLE_PREFIX}pw:ip:${clientIp}`,
              ADMIN_PASSWORD_ADDRESS_LIMIT,
            ]
          : null,
        [`${THROTTLE_PREFIX}pw:email:${email}`, ADMIN_PASSWORD_EMAIL_LIMIT],
      ],
      clientIp,
    );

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
      account?.passwordHash ?? DUMMY_HASH,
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
      // Only an existing administrator gets a row: the table is not a place
      // to write whatever a stranger types, and the throttle bounds the rest.
      if (account?.role === "admin") {
        await recordAdminAudit({
          eventType: "password_failed",
          outcome: "failure",
          userId: account.id,
          clientIp,
        });
      }
      throw badLogin();
    }

    return this.createChallenge(account.id, clientIp);
  }

  // ---- enrolment ----------------------------------------------------------

  /**
   * The secret to put in an authenticator app. Idempotent while enrolment is
   * unfinished (a reload shows the same secret), and refused once finished.
   */
  async startEnrolment(
    params: unknown,
    context: AdminRequestContext = {},
  ): Promise<{ secret: string; otpauthUri: string }> {
    const { challengeToken } = parse(challengeOnlySchema, params);
    const key = this.requireKey();
    const challenge = await this.liveChallenge(challengeToken);
    const user = await this.adminUser(challenge.userId);
    if (!user) throw challengeGone();
    await consumeAttempt(
      `${THROTTLE_PREFIX}enrol:${user.id}`,
      ADMIN_SECOND_STEP_LIMIT,
    ).catch((caught) => {
      logSecurityEvent("admin_sign_in_rate_limited", {
        clientIp: context.clientIp,
      });
      throw caught;
    });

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
    const key = this.requireKey();
    const challenge = await this.reserveAttempt(challengeToken);
    const user = await this.adminUser(challenge.userId);
    if (!user) throw challengeGone();
    await this.throttleSecondStep(user.id, context.clientIp);

    const [credential] = await db()
      .select()
      .from(adminCredentials)
      .where(eq(adminCredentials.userId, user.id))
      .limit(1);
    const step =
      credential && !credential.enrolledAt
        ? verifyTotp(
            this.decrypt(credential.totpSecretEnc, key, user.id),
            code,
            this.clock(),
            null,
          )
        : null;
    if (step === null) {
      await this.failSecondStep(user.id, context.clientIp);
      throw codeInvalid();
    }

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
    await clearAttempts(`${THROTTLE_PREFIX}2fa:user:${user.id}`);
    return { recoveryCodes };
  }

  // ---- step two -----------------------------------------------------------

  async verifySecondStep(
    params: unknown,
    context: AdminRequestContext = {},
  ): Promise<AdminSignedIn> {
    const { challengeToken, code } = parse(codeSchema, params);
    const key = this.requireKey();
    // The attempt is counted BEFORE the code is looked at, atomically, so
    // twelve parallel guesses still get five tries between them.
    const challenge = await this.reserveAttempt(challengeToken);
    const user = await this.adminUser(challenge.userId);
    if (!user) throw challengeGone();
    await this.throttleSecondStep(user.id, context.clientIp);

    const [credential] = await db()
      .select()
      .from(adminCredentials)
      .where(eq(adminCredentials.userId, user.id))
      .limit(1);

    // Not enrolled means no code can be right: enrolment is the only way on.
    let spend: ((tx: Tx) => Promise<boolean>) | null = null;
    let recovery = false;
    if (credential?.enrolledAt) {
      if (normaliseTotpCode(code) !== null) {
        const step = verifyTotp(
          this.decrypt(credential.totpSecretEnc, key, user.id),
          code,
          this.clock(),
          credential.lastTotpStep,
        );
        if (step !== null) {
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

      await clearAttempts(`${THROTTLE_PREFIX}2fa:user:${user.id}`);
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

  /** Whether `/admin/bootstrap` exists: a token is configured and no administrator does. */
  async bootstrapAvailable(): Promise<boolean> {
    return adminBootstrapToken() !== undefined && !(await this.adminExists());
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
    // Both "off" and "already used" are a plain 404: nothing to learn here.
    if (!configured || (await this.adminExists())) throw notFound();
    const parsed = parse(bootstrapSchema, params);
    this.requireKey();

    await this.throttle(
      [
        [`${THROTTLE_PREFIX}bootstrap:all`, ADMIN_BOOTSTRAP_GLOBAL_LIMIT],
        context.clientIp
          ? [
              `${THROTTLE_PREFIX}bootstrap:ip:${context.clientIp}`,
              ADMIN_BOOTSTRAP_ADDRESS_LIMIT,
            ]
          : null,
      ],
      context.clientIp,
    );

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

    // All three are always checked, so which one was wrong is not visible.
    const tokenOk = sameSecret(parsed.token, configured);
    const passwordOk = await verifyPassword(
      parsed.password,
      account?.passwordHash ?? DUMMY_HASH,
    );
    if (
      !tokenOk ||
      !passwordOk ||
      !account ||
      !account.passwordHash ||
      account.role === "admin" ||
      account.deletedAt !== null ||
      account.status !== "active"
    ) {
      logSecurityEvent("admin_sign_in_failed", {
        clientIp: context.clientIp,
        reason: "bootstrap",
      });
      await recordAdminAudit({
        eventType: "bootstrap_used",
        outcome: "failure",
        clientIp: context.clientIp,
      });
      throw badBootstrap();
    }

    const challenge = await db().transaction(async (tx) => {
      await tx.execute(BOOTSTRAP_LOCK);
      const [other] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, "admin"))
        .limit(1);
      if (other) throw notFound();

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
      await recordAdminAudit(
        {
          eventType: "bootstrap_used",
          outcome: "success",
          userId: account.id,
          clientIp: context.clientIp,
        },
        tx,
      );
      return this.createChallenge(account.id, context.clientIp, tx);
    });

    logSecurityEvent("admin_bootstrap_used", {
      clientIp: context.clientIp,
      userId: account.id,
    });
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
    await consumeAttempt(
      `${THROTTLE_PREFIX}2fa:user:${admin.userId}`,
      ADMIN_SECOND_STEP_LIMIT,
    );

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
      row?.passwordHash ?? DUMMY_HASH,
    );
    const step =
      row?.secretEnc && row.enrolledAt
        ? verifyTotp(
            this.decrypt(row.secretEnc, key, admin.userId),
            parsed.code,
            this.clock(),
            row.lastTotpStep,
          )
        : null;
    if (!row || !passwordOk || step === null) {
      await recordAdminAudit({
        eventType: "password_changed",
        outcome: "failure",
        userId: admin.userId,
        clientIp: context.clientIp,
      });
      throw new AppError(
        "unauthenticated",
        "The current password or the code is incorrect.",
        { details: { reason: "reauth_failed" } },
      );
    }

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
    await clearAttempts(`${THROTTLE_PREFIX}2fa:user:${admin.userId}`);
  }

  // ---- internals ----------------------------------------------------------

  private requireKey(): Buffer {
    const key = adminTwoFactorKey();
    if (!key) throw notConfigured();
    return key;
  }

  private decrypt(blob: string, key: Buffer, owner: string): Buffer {
    try {
      return decryptSecret(blob, key, owner);
    } catch (caught) {
      // The key was changed, or the row was edited. Said so, because the way
      // out is `pnpm admin:reset-2fa`, which a bare 500 would not suggest.
      if (caught instanceof TwoFactorKeyChangedError) {
        throw new AppError(
          "internal",
          "The administrator key has changed. Run pnpm admin:reset-2fa for each administrator.",
          { details: { reason: "admin_2fa_key_changed" }, cause: caught },
        );
      }
      throw new AppError(
        "internal",
        "This account's authenticator cannot be read with the current key.",
        { details: { reason: "admin_2fa_unreadable" }, cause: caught },
      );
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
    executor: Pick<ReturnType<typeof db>, "insert" | "select"> = db(),
  ): Promise<AdminChallenge> {
    const token = createSessionToken();
    const expiresAt = new Date(this.clock() + ADMIN_CHALLENGE_TTL_MS);
    await executor.insert(adminLoginChallenges).values({
      userId,
      tokenHash: hashSessionToken(token),
      expiresAt,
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
    return {
      challengeToken: token,
      expiresAt,
      next: credential?.enrolledAt ? "totp" : "enrol",
    };
  }

  /** A challenge that can still be used, without counting an attempt. */
  private async liveChallenge(token: string) {
    const [row] = await db()
      .select({
        id: adminLoginChallenges.id,
        userId: adminLoginChallenges.userId,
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
    if (!row) throw challengeGone();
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
      });
    if (!row) throw challengeGone();
    return row;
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

  private async throttle(
    buckets: ([string, Parameters<typeof consumeAttempt>[1]] | null)[],
    clientIp: string | null | undefined,
  ): Promise<void> {
    for (const bucket of buckets) {
      if (!bucket) continue;
      try {
        await consumeAttempt(bucket[0], bucket[1]);
      } catch (caught) {
        logSecurityEvent("admin_sign_in_rate_limited", { clientIp });
        throw caught;
      }
    }
  }

  private async throttleSecondStep(
    userId: string,
    clientIp: string | null | undefined,
  ): Promise<void> {
    await this.throttle(
      [[`${THROTTLE_PREFIX}2fa:user:${userId}`, ADMIN_SECOND_STEP_LIMIT]],
      clientIp,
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
}

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
