import { randomUUID } from "node:crypto";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import { emailTokens, sessions, users } from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { testOutbox } from "@/server/email/transport";
import { clearAttemptsWithPrefix } from "@/server/security/rate-limit";
import { AccountEmailService } from "@/server/services/account-email.service";
import {
  AuthService,
  resetSignInThrottle,
} from "@/server/services/auth.service";

/**
 * Password reset and email verification (D-0073), against a real database.
 *
 * Mostly the refusals: a link that works twice, a link for an address the
 * account no longer has, an answer that tells a stranger whether an address
 * is registered. Mail goes to the in-memory outbox (`log` mode: no provider
 * is configured under test), and the token is read back out of the link.
 */

const auth = new AuthService();
const service = new AccountEmailService();
const created: string[] = [];

const emailFor = (label: string) =>
  `bk-mail-${label}-${randomUUID()}@example.test`;

async function register(email: string, password = "the first password") {
  const session = await auth.register({
    email,
    password,
    role: "student",
    firstName: "Mail",
    lastName: "Test",
  });
  created.push(session.userId);
  return session;
}

function tokenFromLastMail(to: string): string {
  const mail = [...testOutbox.messages()].reverse().find((m) => m.to === to);
  if (!mail) throw new Error(`no mail to ${to}`);
  const match = /#token=([A-Za-z0-9_-]+)/.exec(mail.text);
  if (!match) throw new Error("no token in mail");
  return match[1];
}

async function requestReset(email: string, clientIp = "203.0.113.7") {
  const { deliver } = await service.requestPasswordReset(
    { email },
    { clientIp },
  );
  await deliver();
}

async function expectRefused(
  promise: Promise<unknown>,
  reason = "link_invalid",
) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).details).toEqual({ reason });
}

beforeEach(async () => {
  testOutbox.clear();
  await resetSignInThrottle();
  await clearAttemptsWithPrefix("reset:");
  await clearAttemptsWithPrefix("email-token:");
  await clearAttemptsWithPrefix("verify-resend:");
});

afterEach(async () => {
  if (created.length) {
    await db()
      .delete(users)
      .where(inArray(users.id, created.splice(0)));
  }
});

afterAll(() => testOutbox.clear());

describe("password reset", () => {
  it("sends a link that sets a new password, once", async () => {
    const email = emailFor("reset");
    await register(email);
    await requestReset(email);

    const mail = testOutbox.messages().at(-1)!;
    expect(mail.kind).toBe("password_reset");
    expect(mail.text).toContain("/reset-password#token=");

    const token = tokenFromLastMail(email);
    // Only the hash is stored.
    const rows = await db()
      .select({ hash: emailTokens.tokenHash })
      .from(emailTokens)
      .where(eq(emailTokens.purpose, "password_reset"));
    expect(rows.some((r) => r.hash === token)).toBe(false);

    await service.resetPassword({ token, password: "a brand new password" });

    await expect(
      auth.signIn({ email, password: "a brand new password" }),
    ).resolves.toMatchObject({ role: "student" });
    await expect(
      auth.signIn({ email, password: "the first password" }),
    ).rejects.toThrow(AppError);

    // A second use is refused.
    await expectRefused(
      service.resetPassword({ token, password: "yet another password" }),
    );
    // And the person is told the password changed.
    expect(testOutbox.messages().at(-1)!.kind).toBe("password_changed");
  });

  it("signs the account out everywhere and counts the address as verified", async () => {
    const email = emailFor("revoke");
    const session = await register(email);
    await requestReset(email);
    await service.resetPassword({
      token: tokenFromLastMail(email),
      password: "a brand new password",
    });

    const live = await db()
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(eq(sessions.userId, session.userId), isNull(sessions.revokedAt)),
      );
    expect(live).toHaveLength(0);

    const [row] = await db()
      .select({ at: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.id, session.userId));
    expect(row.at).toBeInstanceOf(Date);
  });

  it("answers an unknown address exactly like a known one, and sends nothing", async () => {
    const known = emailFor("known");
    await register(known);
    const a = await service.requestPasswordReset({ email: known });
    const b = await service.requestPasswordReset({
      email: emailFor("nobody"),
    });
    expect(Object.keys(a)).toEqual(Object.keys(b));
    await b.deliver();
    expect(testOutbox.messages()).toHaveLength(0);
  });

  it("only the newest link works", async () => {
    const email = emailFor("newest");
    await register(email);
    await requestReset(email);
    const first = tokenFromLastMail(email);
    await requestReset(email);
    const second = tokenFromLastMail(email);
    expect(first).not.toBe(second);

    await expectRefused(
      service.resetPassword({ token: first, password: "a brand new password" }),
    );
    await service.resetPassword({
      token: second,
      password: "a brand new password",
    });
  });

  it("refuses an expired link", async () => {
    const email = emailFor("expired");
    const { userId } = await register(email);
    await requestReset(email);
    const token = tokenFromLastMail(email);
    await db()
      .update(emailTokens)
      .set({
        createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
        expiresAt: new Date(Date.now() - 60 * 1000),
      })
      .where(eq(emailTokens.userId, userId));
    await expectRefused(
      service.resetPassword({ token, password: "a brand new password" }),
    );
  });

  it("refuses a link sent to an address the account no longer has, without spending it", async () => {
    const email = emailFor("moved");
    const { userId } = await register(email);
    await requestReset(email);
    const token = tokenFromLastMail(email);
    await db()
      .update(users)
      .set({ email: emailFor("moved-to") })
      .where(eq(users.id, userId));
    await expectRefused(
      service.resetPassword({ token, password: "a brand new password" }),
    );
    const [row] = await db()
      .select({ usedAt: emailTokens.usedAt })
      .from(emailTokens)
      .where(eq(emailTokens.userId, userId));
    expect(row.usedAt).toBeNull();
  });

  it("sends nothing for a suspended account", async () => {
    const email = emailFor("suspended");
    const { userId } = await register(email);
    await db()
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, userId));
    await requestReset(email);
    expect(testOutbox.messages()).toHaveLength(0);
  });

  it("sends nothing for an administrator", async () => {
    const id = randomUUID();
    const email = emailFor("admin");
    await db()
      .insert(users)
      .values({ id, email, role: "admin", status: "active" });
    created.push(id);
    await requestReset(email);
    expect(testOutbox.messages()).toHaveLength(0);
  });

  it("limits requests per email, whether or not it has an account", async () => {
    const email = emailFor("limited");
    for (let i = 0; i < 3; i += 1) {
      await service.requestPasswordReset(
        { email },
        { clientIp: `198.51.100.${i}` },
      );
    }
    await expect(
      service.requestPasswordReset({ email }, { clientIp: "198.51.100.9" }),
    ).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("rejects a malformed token and a short password", async () => {
    await expect(
      service.resetPassword({
        token: "nope",
        password: "a brand new password",
      }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      service.resetPassword({ token: "a".repeat(43), password: "short" }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });
});

describe("email verification", () => {
  it("confirms the address the link was sent to, once", async () => {
    const email = emailFor("verify");
    const { userId } = await register(email);
    await service.sendVerification(userId);
    const mail = testOutbox.messages().at(-1)!;
    expect(mail.kind).toBe("email_verification");

    const actor = await auth.actorFromToken(
      (await auth.signIn({ email, password: "the first password" })).token,
      "cookie",
    );
    await expect(service.verificationStatus(actor)).resolves.toEqual({
      verified: false,
    });

    const token = tokenFromLastMail(email);
    await service.confirmEmail({ token });
    await expect(service.verificationStatus(actor)).resolves.toEqual({
      verified: true,
    });
    await expectRefused(service.confirmEmail({ token }));

    // Already verified: nothing more is sent.
    testOutbox.clear();
    await service.sendVerification(userId);
    expect(testOutbox.messages()).toHaveLength(0);
    await expect(service.resendVerification(actor)).resolves.toEqual({
      alreadyVerified: true,
    });
  });

  it("refuses a link after the account's email changed", async () => {
    const email = emailFor("verify-moved");
    const { userId } = await register(email);
    await service.sendVerification(userId);
    const token = tokenFromLastMail(email);
    await db()
      .update(users)
      .set({ email: emailFor("verify-moved-to") })
      .where(eq(users.id, userId));
    await expectRefused(service.confirmEmail({ token }));
    const [row] = await db()
      .select({ at: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.id, userId));
    expect(row.at).toBeNull();
  });

  it("does not let a reset link verify, or a verification link reset", async () => {
    const email = emailFor("crossed");
    const { userId } = await register(email);
    await service.sendVerification(userId);
    const verifyToken = tokenFromLastMail(email);
    await expectRefused(
      service.resetPassword({
        token: verifyToken,
        password: "a brand new password",
      }),
    );
    await requestReset(email);
    await expectRefused(
      service.confirmEmail({ token: tokenFromLastMail(email) }),
    );
  });

  it("lets a signed-in person ask again, a few times", async () => {
    const email = emailFor("resend");
    await register(email);
    const actor = await auth.actorFromToken(
      (await auth.signIn({ email, password: "the first password" })).token,
      "cookie",
    );
    for (let i = 0; i < 3; i += 1) {
      await expect(service.resendVerification(actor)).resolves.toEqual({
        alreadyVerified: false,
      });
    }
    await expect(service.resendVerification(actor)).rejects.toMatchObject({
      code: "rate_limited",
    });
    expect(
      testOutbox.messages().filter((m) => m.kind === "email_verification"),
    ).toHaveLength(3);
  });

  it("needs a signed-in person to ask again", async () => {
    await expect(
      service.resendVerification({ kind: "anonymous" }),
    ).rejects.toMatchObject({ code: "unauthenticated" });
  });
});
