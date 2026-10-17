import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { hashPassword } from "@/server/auth/password";
import { db } from "@/server/db/client";
import { sessions, userCredentials, users } from "@/server/db/schema";
import { AppError } from "@/server/errors";
import {
  AdminAuthService,
  resetAdminThrottle,
} from "@/server/services/admin-auth.service";
import {
  AuthService,
  resetSignInThrottle,
} from "@/server/services/auth.service";

/**
 * The public sign-in must not tell anyone that an account is an
 * administrator's, and an unknown address must cost as much as a known one.
 */

const PASSWORD = "a long enough password";
const auth = new AuthService();
const created: string[] = [];

beforeEach(async () => {
  process.env.ADMIN_2FA_KEY = Buffer.from(
    Array.from({ length: 32 }, (_, i) => (i * 29 + 5) % 256),
  ).toString("base64");
  await resetSignInThrottle();
  await resetAdminThrottle();
});

afterEach(async () => {
  for (const id of created.splice(0)) {
    await db().delete(users).where(eq(users.id, id));
  }
});

async function account(role: "admin" | "student") {
  const id = randomUUID();
  const email = `bk-hard-${role}-${id}@example.test`;
  await db().insert(users).values({ id, email, role, status: "active" });
  await db()
    .insert(userCredentials)
    .values({ userId: id, passwordHash: await hashPassword(PASSWORD) });
  created.push(id);
  return { id, email };
}

async function outcome(run: () => Promise<unknown>) {
  try {
    await run();
    return { ok: true as const };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return {
      ok: false as const,
      code: error.code,
      message: error.message,
      details: JSON.stringify(error.details ?? null),
    };
  }
}

describe("the public sign-in and an administrator's account", () => {
  it("answers a correct admin password exactly as it answers a wrong one", async () => {
    const admin = await account("admin");
    const wrong = await outcome(() =>
      auth.signIn({ email: admin.email, password: "definitely wrong" }),
    );
    const right = await outcome(() =>
      auth.signIn({ email: admin.email, password: PASSWORD }),
    );
    expect(wrong).toMatchObject({ ok: false, code: "unauthenticated" });
    expect(right).toEqual(wrong);
    expect(
      (await db().select().from(sessions).where(eq(sessions.userId, admin.id)))
        .length,
    ).toBe(0);
  });

  it("is no oracle: 12 wrong guesses from 12 addresses, then the right password, look the same", async () => {
    const admin = await account("admin");
    const student = await account("student");
    const trace = async (who: { email: string }) => {
      const seen = [];
      for (let i = 0; i < 12; i++) {
        seen.push(
          await outcome(() =>
            auth.signIn(
              { email: who.email, password: `wrong guess number ${i}` },
              { clientIp: `203.0.113.${i + 1}` },
            ),
          ),
        );
      }
      seen.push(
        await outcome(() =>
          auth.signIn(
            { email: who.email, password: PASSWORD },
            { clientIp: "198.51.100.9" },
          ),
        ),
      );
      return seen;
    };
    const adminTrace = await trace(admin);
    // The student's correct password signs in; the admin's must be the same
    // refusal as a wrong password, never a different answer.
    const studentTrace = await trace(student);
    expect(adminTrace.slice(0, 12)).toEqual(studentTrace.slice(0, 12));
    expect(new Set(adminTrace.map((o) => JSON.stringify(o))).size).toBe(1);
    expect(studentTrace[12]).toEqual({ ok: true });
  });

  it("is throttled exactly like any other account, from one address", async () => {
    const admin = await account("admin");
    const student = await account("student");
    const trace = async (who: { email: string }) => {
      const seen: string[] = [];
      for (let i = 0; i < 9; i++) {
        const result = await outcome(() =>
          auth.signIn(
            { email: who.email, password: "wrong wrong wrong" },
            { clientIp: "192.0.2.50" },
          ),
        );
        seen.push(result.ok ? "ok" : result.code);
      }
      return seen;
    };
    await resetSignInThrottle();
    const a = await trace(admin);
    await resetSignInThrottle();
    const s = await trace(student);
    expect(a).toEqual(s);
    expect(a).toContain("rate_limited");
  }, 30_000);
});

describe("an unknown address costs as much as a known wrong password", () => {
  async function median(run: () => Promise<unknown>, times = 5) {
    const taken: number[] = [];
    for (let i = 0; i < times; i++) {
      const start = performance.now();
      await run().catch(() => undefined);
      taken.push(performance.now() - start);
    }
    return taken.sort((x, y) => x - y)[Math.floor(times / 2)]!;
  }

  it("on the public sign-in", async () => {
    const known = await account("student");
    const wrongKnown = await median(() =>
      auth.signIn({ email: known.email, password: "wrong wrong wrong" }),
    );
    const unknown = await median(() =>
      auth.signIn({
        email: `nobody-${randomUUID()}@example.test`,
        password: "wrong wrong wrong",
      }),
    );
    // Generous: a skipped scrypt is about 30 to 60 times faster.
    expect(unknown).toBeGreaterThan(wrongKnown * 0.4);
  });

  it("on the administrator password step", async () => {
    const admins = new AdminAuthService();
    const known = await account("admin");
    const wrongKnown = await median(() =>
      admins.signInPassword({
        email: known.email,
        password: "wrong wrong wrong",
      }),
    );
    const unknown = await median(() =>
      admins.signInPassword({
        email: `nobody-${randomUUID()}@example.test`,
        password: "wrong wrong wrong",
      }),
    );
    expect(unknown).toBeGreaterThan(wrongKnown * 0.4);
  });
});
