import { createHash, randomBytes, randomUUID } from "node:crypto";

import { and, eq, isNull } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { hashPassword } from "@/server/auth/password";
import { insertSession } from "@/server/auth/session-store";
import { db } from "@/server/db/client";
import {
  adminAuditEvents,
  adminCredentials,
  adminLoginChallenges,
  adminRecoveryCodes,
  sessions,
  userCredentials,
  users,
} from "@/server/db/schema";
import { resetAdminTwoFactor } from "@/server/services/admin-reset";
import {
  AdminAuthService,
  resetAdminThrottle,
} from "@/server/services/admin-auth.service";

/** `pnpm admin:reset-2fa` (D-0052): the recovery of last resort, with DB access. */

const PASSWORD = "an admin test passphrase";
const created: string[] = [];

beforeEach(async () => {
  process.env.ADMIN_2FA_KEY = randomBytes(32).toString("base64");
  await resetAdminThrottle();
});

afterEach(async () => {
  for (const id of created.splice(0)) {
    await db().delete(users).where(eq(users.id, id));
  }
});

async function enrolledAdmin(role: "admin" | "student" = "admin") {
  const id = randomUUID();
  const email = `bk-reset-${id}@example.test`;
  await db().insert(users).values({ id, email, role, status: "active" });
  await db()
    .insert(userCredentials)
    .values({ userId: id, passwordHash: await hashPassword(PASSWORD) });
  await db().insert(adminCredentials).values({
    userId: id,
    totpSecretEnc: "v1.x.y.z",
    enrolledAt: new Date(),
    lastTotpStep: 5,
  });
  await db()
    .insert(adminRecoveryCodes)
    .values({
      userId: id,
      codeHash: createHash("sha256").update(id).digest("hex"),
    });
  await db()
    .insert(adminLoginChallenges)
    .values({
      userId: id,
      tokenHash: createHash("sha256").update(`c${id}`).digest("hex"),
      expiresAt: new Date(Date.now() + 60_000),
    });
  await insertSession(db(), {
    userId: id,
    ttlMs: 60_000,
    twoFactorAt: new Date(),
  });
  created.push(id);
  return { id, email };
}

describe("resetAdminTwoFactor", () => {
  it("clears the authenticator and codes, ends every session, and leaves an audit row", async () => {
    const admin = await enrolledAdmin();
    const result = await resetAdminTwoFactor(admin.email.toUpperCase());
    expect(result).toMatchObject({ status: "reset", userId: admin.id });
    const code = (result as { enrolmentCode: string }).enrolmentCode;
    expect(code).toMatch(/^[a-z2-9]{5}(-[a-z2-9]{5}){3}$/);

    for (const table of [
      adminCredentials,
      adminRecoveryCodes,
      adminLoginChallenges,
    ]) {
      expect(
        await db().select().from(table).where(eq(table.userId, admin.id)),
      ).toHaveLength(0);
    }
    expect(
      await db()
        .select()
        .from(sessions)
        .where(and(eq(sessions.userId, admin.id), isNull(sessions.revokedAt))),
    ).toHaveLength(0);
    const events = await db()
      .select()
      .from(adminAuditEvents)
      .where(eq(adminAuditEvents.userId, admin.id));
    expect(events.map((e) => e.eventType).sort()).toEqual([
      "enrolment_code_issued",
      "two_factor_reset",
    ]);
    // The code is shown once and never stored or audited in the clear.
    expect(JSON.stringify(events)).not.toContain(code.replace(/-/g, ""));

    // They are now an unenrolled administrator: the password step sends them
    // to enrolment, and the password itself is untouched.
    const challenge = await new AdminAuthService().signInPassword({
      email: admin.email,
      password: PASSWORD,
    });
    expect(challenge.next).toBe("enrol");
    // And a password alone cannot enrol: the code that was printed can.
    expect(challenge.enrolCodeRequired).toBe(true);
    const started = await new AdminAuthService().startEnrolment({
      challengeToken: challenge.challengeToken,
      enrolmentCode: code,
    });
    expect(started.secret).toMatch(/^[A-Z2-7]{32}$/);
  });

  it("refuses an account that is not an administrator, and changes nothing", async () => {
    const student = await enrolledAdmin("student");
    expect(await resetAdminTwoFactor(student.email)).toEqual({
      status: "not_admin",
    });
    expect(
      await db()
        .select()
        .from(adminCredentials)
        .where(eq(adminCredentials.userId, student.id)),
    ).toHaveLength(1);
  });

  it("says so for an unknown address", async () => {
    expect(
      await resetAdminTwoFactor(`nobody-${randomUUID()}@example.test`),
    ).toEqual({ status: "not_found" });
  });
});
