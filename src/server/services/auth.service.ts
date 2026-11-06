import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import type { Actor } from "@/server/auth/context";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  dummyPasswordHash,
  hashPassword,
  needsRehash,
  verifyPassword,
} from "@/server/auth/password";
import { insertSession } from "@/server/auth/session-store";
import {
  SESSION_REFRESH_AFTER_MS,
  SESSION_TTL_MS,
  hashSessionToken,
} from "@/server/auth/session-token";
import { db } from "@/server/db/client";
import {
  agentProfiles,
  guardianships,
  parentProfiles,
  schoolMemberships,
  schools,
  sessions,
  studentProfiles,
  userCredentials,
  users,
} from "@/server/db/schema";
import {
  ADMIN_SESSION_IDLE_MS,
  ADMIN_SESSION_MAX_MS,
  ADMIN_SESSION_TOUCH_MS,
} from "@/server/domain/admin-auth";
import { AGENCY_SIGN_IN_ENABLED } from "@/server/domain/agency-access";
import { trapRefuses } from "@/server/domain/bot-trap";
import { PUBLIC_REGISTRATION_ROLES } from "@/server/domain/enums";
import { LEGAL_VERSION } from "@/server/domain/legal";
import type { PublicationStatus, UserRole } from "@/server/domain/enums";
import {
  AppError,
  conflict,
  forbidden,
  notFound,
  unauthenticated,
  validationFailed,
} from "@/server/errors";
import { LOCALES, type ProductLocale } from "@/server/domain/locale";
import {
  clearAttempts,
  clearAttemptsWithPrefix,
  consumeAttempt,
  SIGN_IN_LIMIT,
} from "@/server/security/rate-limit";
import { logSecurityEvent } from "@/server/security/security-log";
import { recordAdminAudit } from "@/server/services/admin-audit";

/**
 * Registration and sign-in.
 *
 * Supersedes the provider choice in D-0011 — see D-0017 for why this is
 * first-party rather than Better Auth.
 */

export const emailSchema = z
  .string()
  .trim()
  .min(3)
  .max(254)
  .refine((value) => value.includes("@"), { message: "must be an email" });

export const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, {
    message: `must be at least ${MIN_PASSWORD_LENGTH} characters`,
  })
  .max(MAX_PASSWORD_LENGTH);

const nameSchema = z.string().trim().min(1).max(100);

const registerSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    role: z.enum(PUBLIC_REGISTRATION_ROLES),
    firstName: nameSchema,
    lastName: nameSchema,
    preferredLocale: z.enum(LOCALES).default("en"),
    /**
     * Required, and ONLY meaningful, when role is "school".
     *
     * It records a claim, which an administrator confirms before the account
     * sees anything (D-0022). A `.strict()` schema still rejects `schoolId` outright for
     * every other role, so a student registration cannot smuggle in a claim
     * on a school by accident.
     */
    schoolId: z.uuid().optional(),
    /**
     * A honeypot. The form carries a field a person never sees and so never
     * fills; a script that fills every field does. A password manager can fill
     * it too, so a value is refused only when the form was also submitted
     * faster than a person can (`bkElapsedMs`, see src/server/domain/bot-trap.ts).
     */
    bkTrap: z.string().max(500).optional(),
    /** Milliseconds the form was open; read only together with `bkTrap` (see bot-trap.ts). */
    bkElapsedMs: z.number().int().min(0).max(86_400_000).optional(),
    /**
     * The person agreed to the terms and privacy notice. The web form
     * requires it; the field is optional here so the API stays usable by a
     * client that has its own consent screen (the native apps, later). When
     * sent it must be `true`, and the time and version are recorded.
     */
    acceptTerms: z.literal(true).optional(),
  })
  .strict()
  .refine((p) => p.role !== "school" || p.schoolId !== undefined, {
    message: "schoolId is required when registering as a school",
    path: ["schoolId"],
  })
  .refine((p) => p.role === "school" || p.schoolId === undefined, {
    message: "schoolId is only meaningful when registering as a school",
    path: ["schoolId"],
  });

const loginSchema = z
  .object({
    email: emailSchema,
    // NOT `passwordSchema`: a sign-in must not reject a password for being
    // shorter than today's minimum. That would lock out every account created
    // before the rule tightened, and it tells an attacker what the rule is.
    password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  })
  .strict();

export interface SignedInSession {
  /** The raw token. Returned ONCE, to be put in a cookie. Never stored. */
  token: string;
  expiresAt: Date;
  userId: string;
  role: UserRole;
  /**
   * The account's language. The route sets the locale cookie from it, so
   * the language follows the account to a new browser (D-0019).
   */
  preferredLocale: ProductLocale;
}

/**
 * Sign-in attempts are limited in Postgres (`src/server/security/rate-limit.ts`),
 * so the limit holds across every instance and survives a deploy. The bucket is
 * the lowercased email plus the client address, so a stranger cannot lock an
 * owner out of their own account; with no usable address (a local run) it is the
 * email alone.
 *
 * There is deliberately NO limit per email across all addresses. Any such limit
 * is a lock-out tool: a stranger who knows an email and a few addresses can keep
 * its owner out for good (found in review). A guesser who rotates addresses is
 * slowed by the cost of every scrypt check instead; the step beyond that is a
 * notice to the owner, which needs email (`docs/TASKS.md`).
 */
const signInKey = (email: string, clientIp: string | null | undefined) =>
  clientIp ? `signin:${email}|${clientIp}` : `signin:${email}`;

export interface SignInContext {
  userAgent?: string;
  /** From `clientIp(request)`; null or absent when unknown. */
  clientIp?: string | null;
}

/** Test-only: forget every sign-in attempt. */
export async function resetSignInThrottle(): Promise<void> {
  await clearAttemptsWithPrefix("signin:");
}

/** The refusal for a paused agency account: plain, and with a reason the form can translate. */
export function agencyPaused(): AppError {
  return new AppError(
    "forbidden",
    "Agency accounts are paused. Contact support to find out more.",
    { details: { reason: "agency_paused" } },
  );
}

export class AuthService {
  /**
   * Create an account and sign it in.
   *
   * Only the four public roles are accepted. `school` and `admin` are granted
   * out of band on purpose: a self-service endpoint that mints a school
   * administrator is a self-service endpoint that hands over the catalogue.
   */
  async register(params: unknown): Promise<SignedInSession> {
    const parsed = this.parse(registerSchema, params);
    const email = parsed.email.toLowerCase();

    if (trapRefuses({ trap: parsed.bkTrap, elapsedMs: parsed.bkElapsedMs })) {
      logSecurityEvent("registration_bot_rejected");
      // Vague about the cause (it should not say which field gave it away) but
      // actionable: a person whose browser filled the field for them needs to
      // know a reload will fix it. `reason` lets the form say it in the page's
      // language.
      throw validationFailed("Reload the page and try again.", {
        reason: "bot_check",
      });
    }

    const existing = await db()
      .select({ id: users.id })
      .from(users)
      .where(eq(sql`lower(${users.email})`, email))
      .limit(1);

    if (existing.length > 0) {
      // This DOES disclose that an address is registered. That is a
      // deliberate trade: the alternative is silently doing nothing and
      // leaving a real person unable to work out why they cannot sign in.
      // The sign-in path below makes no such disclosure.
      throw conflict("An account with that email already exists.");
    }

    const passwordHash = await hashPassword(parsed.password);

    const created = await db().transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          email: parsed.email.trim(),
          role: parsed.role,
          // No email delivery exists yet, so an account that had to verify an
          // address could never be used. Recorded in D-0017; this flips to
          // `pending_verification` the day mail is wired up.
          status: "active",
          preferredLocale: parsed.preferredLocale,
          ...(parsed.acceptTerms
            ? { termsAcceptedAt: new Date(), termsVersion: LEGAL_VERSION }
            : {}),
        })
        .returning({ id: users.id, role: users.role });

      await tx
        .insert(userCredentials)
        .values({ userId: user.id, passwordHash });

      await this.insertProfile(tx, user.id, parsed);

      return user;
    });

    return {
      ...(await this.issueSession(created.id, created.role)),
      preferredLocale: parsed.preferredLocale,
    };
  }

  /** Verify a password and start a session. */
  async signIn(
    params: unknown,
    context: SignInContext = {},
  ): Promise<SignedInSession> {
    const parsed = this.parse(loginSchema, params);
    const email = parsed.email.toLowerCase();
    const { userAgent, clientIp } = context;

    try {
      await consumeAttempt(signInKey(email, clientIp), SIGN_IN_LIMIT);
    } catch (caught) {
      logSecurityEvent("sign_in_rate_limited", { clientIp });
      throw caught;
    }

    const rows = await db()
      .select({
        id: users.id,
        role: users.role,
        status: users.status,
        deletedAt: users.deletedAt,
        preferredLocale: users.preferredLocale,
        passwordHash: userCredentials.passwordHash,
      })
      .from(users)
      .leftJoin(userCredentials, eq(userCredentials.userId, users.id))
      .where(eq(sql`lower(${users.email})`, email))
      .limit(1);

    const account = rows[0];

    /*
     * A missing account still does the hashing work.
     *
     * Returning early would make "no such user" measurably faster than "wrong
     * password", turning the login form into an account-enumeration oracle.
     * The dummy is a real scrypt hash (`dummyPasswordHash`), so the two paths
     * cost the same.
     */
    const storedHash = account?.passwordHash ?? (await dummyPasswordHash());

    const passwordOk = await verifyPassword(parsed.password, storedHash);

    if (
      !account ||
      !account.passwordHash ||
      !passwordOk ||
      account.deletedAt !== null ||
      account.status === "suspended" ||
      // An administrator's account is answered EXACTLY like a wrong password,
      // down to the throttle: the public form must not be a way to test an
      // administrator's password without the administrator limits (D-0052).
      // Administrators sign in at /admin/login; the form says so in static
      // copy rather than in a response that depends on the password.
      account.role === "admin"
    ) {
      // Nothing about which of the checks failed is logged either.
      logSecurityEvent("sign_in_failed", { clientIp });
      // One message for every failure. Which of them it was is not the
      // caller's business, and saying would enumerate accounts.
      throw unauthenticated("Email or password is incorrect.");
    }

    if (account.role === "agent" && !AGENCY_SIGN_IN_ENABLED) {
      throw agencyPaused();
    }

    await clearAttempts(signInKey(email, clientIp));

    // The one moment the plaintext is available to upgrade an old hash.
    if (needsRehash(account.passwordHash)) {
      const upgraded = await hashPassword(parsed.password);
      await db()
        .update(userCredentials)
        .set({ passwordHash: upgraded, updatedAt: new Date() })
        .where(eq(userCredentials.userId, account.id));
    }

    return {
      ...(await this.issueSession(account.id, account.role, userAgent)),
      // The column is free text in the database; anything unexpected reads
      // as English rather than failing the sign-in.
      preferredLocale: account.preferredLocale === "ar" ? "ar" : "en",
    };
  }

  /**
   * The actor for a request that may carry the session cookie, an
   * `Authorization: Bearer` token, or both. The cookie is tried first and a
   * stale one does not hide a valid bearer token; an administrator's session
   * resolves from the cookie only.
   */
  async actorFromCarriers(carriers: {
    cookie?: string;
    bearer?: string;
  }): Promise<Actor> {
    const cookie = await this.actorFromToken(carriers.cookie, "cookie");
    if (cookie.kind === "user") return cookie;
    const bearer = await this.actorFromToken(carriers.bearer, "bearer");
    return bearer.kind === "user" ? bearer : { kind: "anonymous" };
  }

  /**
   * Resolve a session token to an `Actor`.
   *
   * Returns the anonymous actor rather than throwing for any invalid token:
   * an expired or forged cookie means "not signed in", not "error". Callers
   * that require a user use `requireUser`.
   */
  async actorFromToken(
    token: string | undefined,
    // Required, so no caller can resolve an administrator's session without
    // saying which carrier it came in on (review finding L4, D-0061).
    carrier: "cookie" | "bearer",
  ): Promise<Actor> {
    if (!token) return { kind: "anonymous" };

    const tokenHash = hashSessionToken(token);
    const now = new Date();

    const rows = await db()
      .select({
        sessionId: sessions.id,
        expiresAt: sessions.expiresAt,
        createdAt: sessions.createdAt,
        lastSeenAt: sessions.lastSeenAt,
        twoFactorAt: sessions.twoFactorAt,
        userId: users.id,
        role: users.role,
        status: users.status,
        deletedAt: users.deletedAt,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) return { kind: "anonymous" };

    // A suspended or deleted account must lose access immediately, without
    // waiting for its sessions to expire.
    if (row.deletedAt !== null || row.status === "suspended") {
      return { kind: "anonymous" };
    }

    // Paused agency accounts keep their rows and sessions, but a session does
    // not resolve while agency sign-in is off (D-0052); it works again if the
    // switch is turned back on.
    if (row.role === "agent" && !AGENCY_SIGN_IN_ENABLED) {
      return { kind: "anonymous" };
    }

    /*
     * An administrator's session is held to a tighter rule than anyone's
     * (D-0052): it must have passed the second step, it ends 8 hours after it
     * began however busy it is, and it ends after 30 minutes without a request.
     * Enforced here, on every request, so a long `expires_at` written by some
     * other path (or a role changed by hand) cannot stretch it.
     */
    const isAdmin = row.role === "admin";
    if (isAdmin) {
      // An administrator's session exists only as the httpOnly cookie: there
      // is no bearer-token equivalent (D-0052, review finding 7). The same
      // token in an Authorization header is not a session.
      if (carrier === "bearer") return { kind: "anonymous" };
      if (
        row.twoFactorAt === null ||
        now.getTime() - row.createdAt.getTime() > ADMIN_SESSION_MAX_MS ||
        now.getTime() - row.lastSeenAt.getTime() > ADMIN_SESSION_IDLE_MS
      ) {
        return { kind: "anonymous" };
      }
    }

    const refreshAfter = isAdmin
      ? ADMIN_SESSION_TOUCH_MS
      : SESSION_REFRESH_AFTER_MS;
    if (now.getTime() - row.lastSeenAt.getTime() > refreshAfter) {
      await db()
        .update(sessions)
        .set({ lastSeenAt: now })
        .where(eq(sessions.id, row.sessionId));
    }

    return {
      kind: "user",
      userId: row.userId,
      role: row.role,
      schoolIds: await this.schoolIdsFor(row.userId, row.role),
      guardedStudentIds: await this.guardedStudentIdsFor(row.userId, row.role),
    };
  }

  /** Revoke one session. Idempotent: an unknown token is already revoked. */
  async signOut(token: string | undefined): Promise<void> {
    if (!token) return;
    const revoked = await db()
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(sessions.tokenHash, hashSessionToken(token)),
          isNull(sessions.revokedAt),
        ),
      )
      .returning({
        userId: sessions.userId,
        twoFactorAt: sessions.twoFactorAt,
      });
    // Only an administrator's session carries `twoFactorAt`.
    for (const row of revoked) {
      if (row.twoFactorAt !== null) {
        await recordAdminAudit({
          eventType: "sign_out",
          outcome: "success",
          userId: row.userId,
        });
      }
    }
  }

  /** Revoke every session for a user — "sign out everywhere". */
  async signOutEverywhere(userId: string): Promise<void> {
    logSecurityEvent("sign_out_everywhere", { userId });
    await db()
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  }

  private async issueSession(
    userId: string,
    role: UserRole,
    userAgent?: string,
  ): Promise<Omit<SignedInSession, "preferredLocale">> {
    // The last line of defence: whatever path got here (register, sign-in, a
    // future one), an administrator session is made by `AdminAuthService`
    // after the second step, and by nothing else.
    if (role === "admin") throw forbidden();

    const { token, expiresAt } = await insertSession(db(), {
      userId,
      ttlMs: SESSION_TTL_MS,
      userAgent,
    });

    return { token, expiresAt, userId, role };
  }

  /** Schools this user administers. Empty for every role but `school`. */
  private async schoolIdsFor(
    userId: string,
    role: UserRole,
  ): Promise<string[]> {
    if (role !== "school") return [];
    // Approved claims only. A pending or rejected claim is a request, not
    // access: this list is what every school-side permission reads.
    const rows = await db()
      .select({ schoolId: schoolMemberships.schoolId })
      .from(schoolMemberships)
      .where(
        and(
          eq(schoolMemberships.userId, userId),
          eq(schoolMemberships.status, "active"),
        ),
      );
    return rows.map((r) => r.schoolId);
  }

  /**
   * Students this user is an ACTIVE guardian of.
   *
   * `status = active` is the whole point of the guardianships table: a
   * pending link grants nothing, so an unverified adult cannot claim access
   * to a learner's record by creating a row.
   */
  private async guardedStudentIdsFor(
    userId: string,
    role: UserRole,
  ): Promise<string[]> {
    if (role !== "parent") return [];
    const rows = await db()
      .select({ studentUserId: guardianships.studentUserId })
      .from(guardianships)
      .where(
        and(
          eq(guardianships.guardianUserId, userId),
          eq(guardianships.status, "active"),
        ),
      );
    return rows.map((r) => r.studentUserId);
  }

  private async insertProfile(
    tx: Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0],
    userId: string,
    parsed: z.infer<typeof registerSchema>,
  ): Promise<void> {
    if (parsed.role === "student") {
      await tx.insert(studentProfiles).values({
        userId,
        firstName: parsed.firstName,
        lastName: parsed.lastName,
      });
      return;
    }
    if (parsed.role === "parent") {
      await tx.insert(parentProfiles).values({
        userId,
        firstName: parsed.firstName,
        lastName: parsed.lastName,
      });
      return;
    }
    if (parsed.role === "agent") {
      await tx.insert(agentProfiles).values({
        userId,
        fullName: `${parsed.firstName} ${parsed.lastName}`,
      });
      return;
    }
    if (parsed.role === "school") {
      // `schoolId` is required for this role by the schema's own .refine(),
      // so its absence here would be this method disagreeing with its own
      // input type — not a condition a real caller can reach.
      if (!parsed.schoolId) {
        throw validationFailed(
          "schoolId is required when registering as a school",
        );
      }

      /*
       * A claim, which grants nothing until an administrator approves it
       * (D-0022): the membership is created `pending`, and only `active`
       * memberships reach an actor's `schoolIds`. Only a PUBLISHED school
       * can be claimed, so a claim cannot be used to probe for one that is
       * not yet public. Several accounts may claim the same school; the
       * unique index is on (schoolId, userId), not on schoolId alone,
       * because a real admissions team is more than one person.
       */
      const [school] = await tx
        .select({ id: schools.id })
        .from(schools)
        .where(
          and(
            eq(schools.id, parsed.schoolId),
            eq(schools.status, "published" satisfies PublicationStatus),
          ),
        )
        .limit(1);

      if (!school) throw notFound("School not found.");

      // Pending: the claim grants nothing until an administrator approves
      // it (D-0022). Written out rather than left to the column default, so
      // the rule is visible where the claim is made.
      await tx
        .insert(schoolMemberships)
        .values({ schoolId: school.id, userId, status: "pending" })
        .onConflictDoNothing();
    }
  }

  private parse<T extends z.ZodType>(schema: T, params: unknown): z.infer<T> {
    const result = schema.safeParse(params);
    if (result.success) return result.data;

    const messages = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw validationFailed(`Invalid details: ${messages}`);
  }
}
