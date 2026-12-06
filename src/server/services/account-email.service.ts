import { createHash, randomBytes } from "node:crypto";

import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { emailSettings, publicEnv } from "@/lib/env";
import { requireUser, type Actor } from "@/server/auth/context";
import { hashPassword } from "@/server/auth/password";
import { db } from "@/server/db/client";
import {
  emailTokens,
  sessions,
  userCredentials,
  users,
  type EmailTokenPurpose,
} from "@/server/db/schema";
import type { ProductLocale } from "@/server/domain/locale";
import { sendEmail } from "@/server/email/transport";
import {
  passwordChangedEmail,
  passwordResetEmail,
  verificationEmail,
} from "@/server/email/templates";
import { AppError, validationFailed } from "@/server/errors";
import {
  consumeAttempt,
  EMAIL_TOKEN_ADDRESS_LIMIT,
  PASSWORD_RESET_ADDRESS_LIMIT,
  PASSWORD_RESET_EMAIL_LIMIT,
  VERIFICATION_RESEND_LIMIT,
} from "@/server/security/rate-limit";
import { logSecurityEvent } from "@/server/security/security-log";
import { emailSchema, passwordSchema } from "@/server/services/auth.service";

/**
 * Password reset and email verification by emailed link (D-0073).
 *
 * The link carries a 256-bit random token in its fragment (`#token=…`), so it
 * is never sent to the server in a request line, never in an access log and
 * never in a Referer. The page reads it and posts it. Only the SHA-256 hash
 * is stored (`email_tokens`), as with sessions.
 */

export const PASSWORD_RESET_TTL_MINUTES = 60;
export const VERIFICATION_TTL_HOURS = 48;

const TOKEN_BYTES = 32;

const tokenSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{40,64}$/, { message: "is not a valid link" });

const requestResetSchema = z.object({ email: emailSchema }).strict();
const resetSchema = z
  .object({ token: tokenSchema, password: passwordSchema })
  .strict();
const confirmSchema = z.object({ token: tokenSchema }).strict();

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function linkTo(path: string, token: string): string {
  return new URL(
    `${path}#token=${token}`,
    publicEnv.NEXT_PUBLIC_APP_URL,
  ).toString();
}

const asLocale = (value: string): ProductLocale =>
  value === "ar" ? "ar" : "en";

/** One answer for every way a link can be wrong, so none of them is told apart. */
function linkInvalid(): AppError {
  return new AppError(
    "validation_failed",
    "This link is not valid any more. Ask for a new one.",
    { details: { reason: "link_invalid" } },
  );
}

export interface EmailContext {
  /** From `clientIp(request)`; null or absent when unknown. */
  clientIp?: string | null;
}

export interface PasswordResetRequest {
  /**
   * The slow part: making the token and sending the email. The route runs it
   * after the response (Next's `after`), so an address with an account is
   * answered as fast as one without. It never throws.
   */
  deliver: () => Promise<void>;
}

export class AccountEmailService {
  /**
   * Ask for a reset link. The answer is the same whether or not the address
   * has an account, and so is the rate limit: both are counted first.
   */
  async requestPasswordReset(
    params: unknown,
    context: EmailContext = {},
  ): Promise<PasswordResetRequest> {
    const parsed = this.parse(requestResetSchema, params);
    const email = parsed.email.toLowerCase();

    try {
      if (context.clientIp) {
        await consumeAttempt(
          `reset:ip:${context.clientIp}`,
          PASSWORD_RESET_ADDRESS_LIMIT,
        );
      }
      await consumeAttempt(`reset:email:${email}`, PASSWORD_RESET_EMAIL_LIMIT);
    } catch (caught) {
      logSecurityEvent("password_reset_rate_limited", {
        clientIp: context.clientIp,
      });
      throw caught;
    }

    logSecurityEvent("password_reset_requested", {
      clientIp: context.clientIp,
    });

    const [account] = await db()
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        status: users.status,
        deletedAt: users.deletedAt,
        preferredLocale: users.preferredLocale,
      })
      .from(users)
      .where(eq(sql`lower(${users.email})`, email))
      .limit(1);

    if (
      !account ||
      account.deletedAt !== null ||
      account.status === "suspended" ||
      account.status === "deactivated" ||
      // Administrators recover through `pnpm admin:reset-2fa` and the
      // owner, never through a link in an inbox (D-0052). Answered the same.
      account.role === "admin"
    ) {
      return { deliver: async () => undefined };
    }

    return {
      deliver: async () => {
        try {
          const token = await this.issueToken(
            account.id,
            account.email,
            "password_reset",
            PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
          );
          const rendered = passwordResetEmail(
            asLocale(account.preferredLocale),
            linkTo("/reset-password", token),
            PASSWORD_RESET_TTL_MINUTES,
          );
          await sendEmail({
            to: account.email,
            kind: "password_reset",
            ...rendered,
          });
        } catch {
          logSecurityEvent("email_send_failed", { reason: "password_reset" });
        }
      },
    };
  }

  /**
   * Set a new password from a reset link. Spends the link, signs the account
   * out everywhere, and sends a notice that the password changed. Completing
   * it also proves the address, so the account counts as verified.
   */
  async resetPassword(
    params: unknown,
    context: EmailContext = {},
  ): Promise<void> {
    await this.limitTokenUse(context);
    const parsed = this.parse(resetSchema, params);
    const passwordHash = await hashPassword(parsed.password);
    const now = new Date();

    const account = await db().transaction(async (tx) => {
      const [spent] = await tx
        .update(emailTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(emailTokens.tokenHash, hashToken(parsed.token)),
            eq(emailTokens.purpose, "password_reset"),
            isNull(emailTokens.usedAt),
            gt(emailTokens.expiresAt, now),
          ),
        )
        .returning({ userId: emailTokens.userId, email: emailTokens.email });
      if (!spent) throw linkInvalid();

      const [user] = await tx
        .select({
          id: users.id,
          email: users.email,
          role: users.role,
          status: users.status,
          deletedAt: users.deletedAt,
          preferredLocale: users.preferredLocale,
        })
        .from(users)
        .where(eq(users.id, spent.userId))
        .limit(1);

      if (
        !user ||
        user.deletedAt !== null ||
        user.status === "suspended" ||
        user.status === "deactivated" ||
        user.role === "admin" ||
        // The link was sent to an address the account no longer has.
        user.email.toLowerCase() !== spent.email.toLowerCase()
      ) {
        // Thrown inside the transaction, so the token is not spent either.
        throw linkInvalid();
      }

      await tx
        .insert(userCredentials)
        .values({ userId: user.id, passwordHash, updatedAt: now })
        .onConflictDoUpdate({
          target: userCredentials.userId,
          set: { passwordHash, updatedAt: now },
        });

      // Whoever had the old password, or a session from it, is out.
      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)));

      // Any other reset link still in an inbox stops working.
      await tx
        .update(emailTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(emailTokens.userId, user.id),
            eq(emailTokens.purpose, "password_reset"),
            isNull(emailTokens.usedAt),
          ),
        );

      await tx
        .update(users)
        .set({ emailVerifiedAt: now, updatedAt: now })
        .where(and(eq(users.id, user.id), isNull(users.emailVerifiedAt)));

      return user;
    });

    logSecurityEvent("password_reset_completed", { userId: account.id });

    await sendEmail({
      to: account.email,
      kind: "password_changed",
      ...passwordChangedEmail(
        asLocale(account.preferredLocale),
        new URL("/forgot-password", publicEnv.NEXT_PUBLIC_APP_URL).toString(),
      ),
    });
  }

  /**
   * Send a verification link to a new account. Called after registration.
   * Never throws: a failed send leaves the account usable and unverified.
   */
  async sendVerification(userId: string): Promise<void> {
    try {
      const [user] = await db()
        .select({
          email: users.email,
          emailVerifiedAt: users.emailVerifiedAt,
          preferredLocale: users.preferredLocale,
          deletedAt: users.deletedAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (!user || user.deletedAt !== null || user.emailVerifiedAt) return;

      // With no provider in production there is nothing to send; do not
      // fill the table with links nobody can receive.
      if (emailSettings().mode === "disabled") return;

      const token = await this.issueToken(
        userId,
        user.email,
        "email_verification",
        VERIFICATION_TTL_HOURS * 60 * 60 * 1000,
      );
      await sendEmail({
        to: user.email,
        kind: "email_verification",
        ...verificationEmail(
          asLocale(user.preferredLocale),
          linkTo("/verify-email", token),
          VERIFICATION_TTL_HOURS,
        ),
      });
    } catch {
      logSecurityEvent("email_send_failed", { reason: "email_verification" });
    }
  }

  /** The signed-in person asks for the verification email again. */
  async resendVerification(
    actor: Actor,
  ): Promise<{ alreadyVerified: boolean }> {
    const user = requireUser(actor);
    if (await this.isVerified(user.userId)) return { alreadyVerified: true };
    await consumeAttempt(
      `verify-resend:${user.userId}`,
      VERIFICATION_RESEND_LIMIT,
    );
    if (emailSettings().mode === "disabled") {
      throw new AppError("unavailable", "Email is not available right now.", {
        details: { reason: "email_unavailable" },
      });
    }
    await this.sendVerification(user.userId);
    return { alreadyVerified: false };
  }

  /** Whether the signed-in person's address is verified. */
  async verificationStatus(actor: Actor): Promise<{ verified: boolean }> {
    const user = requireUser(actor);
    return { verified: await this.isVerified(user.userId) };
  }

  /**
   * Confirm an address from a verification link. Needs no session: the link
   * is often opened on a phone that is not signed in.
   */
  async confirmEmail(
    params: unknown,
    context: EmailContext = {},
  ): Promise<void> {
    await this.limitTokenUse(context);
    const parsed = this.parse(confirmSchema, params);
    const now = new Date();

    const userId = await db().transaction(async (tx) => {
      const [spent] = await tx
        .update(emailTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(emailTokens.tokenHash, hashToken(parsed.token)),
            eq(emailTokens.purpose, "email_verification"),
            isNull(emailTokens.usedAt),
            gt(emailTokens.expiresAt, now),
          ),
        )
        .returning({ userId: emailTokens.userId, email: emailTokens.email });
      if (!spent) throw linkInvalid();

      // Only while the account still has the address the link was sent to.
      const [verified] = await tx
        .update(users)
        .set({
          emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
          updatedAt: now,
        })
        .where(
          and(
            eq(users.id, spent.userId),
            isNull(users.deletedAt),
            eq(sql`lower(${users.email})`, spent.email.toLowerCase()),
          ),
        )
        .returning({ id: users.id });
      if (!verified) throw linkInvalid();
      return verified.id;
    });

    logSecurityEvent("email_verified", { userId });
  }

  /**
   * Whether to ask this person to confirm their address: signed in, not yet
   * confirmed, and email is working here (no point asking otherwise).
   */
  async needsVerification(actor: Actor): Promise<boolean> {
    if (actor.kind !== "user") return false;
    if (emailSettings().mode === "disabled") return false;
    return !(await this.isVerified(actor.userId));
  }

  private async isVerified(userId: string): Promise<boolean> {
    const [row] = await db()
      .select({ at: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return Boolean(row?.at);
  }

  /** Make a link token, store its hash, and retire older unspent ones of the same kind. */
  private async issueToken(
    userId: string,
    email: string,
    purpose: EmailTokenPurpose,
    ttlMs: number,
  ): Promise<string> {
    const token = randomBytes(TOKEN_BYTES).toString("base64url");
    const now = new Date();
    await db().transaction(async (tx) => {
      // One live link per purpose: the newest email is the one that works.
      await tx
        .update(emailTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(emailTokens.userId, userId),
            eq(emailTokens.purpose, purpose),
            isNull(emailTokens.usedAt),
          ),
        );
      await tx.insert(emailTokens).values({
        userId,
        purpose,
        email,
        tokenHash: hashToken(token),
        createdAt: now,
        expiresAt: new Date(now.getTime() + ttlMs),
      });
    });
    return token;
  }

  private async limitTokenUse(context: EmailContext): Promise<void> {
    if (!context.clientIp) return;
    try {
      await consumeAttempt(
        `email-token:${context.clientIp}`,
        EMAIL_TOKEN_ADDRESS_LIMIT,
      );
    } catch (caught) {
      logSecurityEvent("password_reset_refused", {
        clientIp: context.clientIp,
        reason: "rate_limited",
      });
      throw caught;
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
