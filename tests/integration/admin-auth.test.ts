import { createHash, randomBytes, randomUUID } from "node:crypto";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  base32Decode,
  hotp,
  totpStepAt,
  TOTP_STEP_SECONDS,
} from "@/server/auth/admin-2fa";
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
 * Administrator sign-in (D-0052): the two steps, the enrolment, the bootstrap,
 * and above all what each of them REFUSES. A passing happy path proves little
 * here; the refusals are the feature.
 */

const PASSWORD = "an admin test passphrase";
const NEW_PASSWORD = "a different admin passphrase";

/** The service's clock, movable, so a code can be "30 seconds later". */
const clock = { skew: 0 };
const now = () => Date.now() + clock.skew;
const admins = new AdminAuthService({ now });
const auth = new AuthService();

const created: string[] = [];
let originalKey: string | undefined;
let originalToken: string | undefined;

beforeAll(() => {
  originalKey = process.env.ADMIN_2FA_KEY;
  originalToken = process.env.ADMIN_BOOTSTRAP_TOKEN;
});

beforeEach(async () => {
  clock.skew = 0;
  process.env.ADMIN_2FA_KEY = randomBytes(32).toString("base64");
  delete process.env.ADMIN_BOOTSTRAP_TOKEN;
  await resetAdminThrottle();
  await resetSignInThrottle();
});

afterEach(async () => {
  for (const id of created.splice(0)) {
    await db().delete(users).where(eq(users.id, id));
  }
});

afterAll(() => {
  if (originalKey === undefined) delete process.env.ADMIN_2FA_KEY;
  else process.env.ADMIN_2FA_KEY = originalKey;
  if (originalToken === undefined) delete process.env.ADMIN_BOOTSTRAP_TOKEN;
  else process.env.ADMIN_BOOTSTRAP_TOKEN = originalToken;
});

// ---- fixtures -------------------------------------------------------------

interface Account {
  userId: string;
  email: string;
  password: string;
}

async function normalAccount(
  role: "student" | "parent" | "school" = "student",
  label = "acct",
): Promise<Account> {
  const email = `bk-adm-${label}-${randomUUID()}@example.test`;
  const session = await auth.register({
    email,
    password: PASSWORD,
    role: role === "school" ? "student" : role,
    firstName: "Test",
    lastName: "Admin",
  });
  created.push(session.userId);
  return { userId: session.userId, email, password: PASSWORD };
}

async function adminAccount(label = "admin"): Promise<Account> {
  const account = await normalAccount("student", label);
  await db()
    .update(users)
    .set({ role: "admin" })
    .where(eq(users.id, account.userId));
  // Registration signed the person in as a student; a promoted account loses
  // those sessions, as `pnpm admin:promote` does.
  await db()
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.userId, account.userId));
  return account;
}

const creds = (account: Account) => ({
  email: account.email,
  password: account.password,
});
const boot = (account: Account, token: string) => ({
  ...creds(account),
  token,
});

const codeAt = (secret: Buffer, offsetSteps = 0) =>
  hotp(secret, totpStepAt(now()) + offsetSteps);

/** Move the service's clock on one TOTP step, so the next code is a new one. */
const nextStep = () => {
  clock.skew += TOTP_STEP_SECONDS * 1000;
};

interface Enrolled extends Account {
  secret: Buffer;
  recoveryCodes: string[];
}

/** An administrator who has finished enrolment. */
async function enrolledAdmin(label = "enrolled"): Promise<Enrolled> {
  const account = await adminAccount(label);
  const challenge = await admins.signInPassword(creds(account), {});
  expect(challenge.next).toBe("enrol");
  const started = await admins.startEnrolment({
    challengeToken: challenge.challengeToken,
  });
  const secret = base32Decode(started.secret)!;
  const done = await admins.completeEnrolment({
    challengeToken: challenge.challengeToken,
    code: codeAt(secret),
  });
  return { ...account, secret, recoveryCodes: done.recoveryCodes };
}

/** Password step then the code of the CURRENT step of the service's clock. */
async function signInWithTotp(admin: Enrolled) {
  nextStep();
  const challenge = await admins.signInPassword(creds(admin), {});
  return admins.verifySecondStep({
    challengeToken: challenge.challengeToken,
    code: codeAt(admin.secret),
  });
}

async function expectAppError(
  run: () => Promise<unknown>,
  code: AppError["code"],
  reason?: string,
): Promise<AppError> {
  let caught: unknown;
  try {
    await run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(AppError);
  const error = caught as AppError;
  expect(error.code).toBe(code);
  if (reason) {
    expect((error.details as { reason?: string } | undefined)?.reason).toBe(
      reason,
    );
  }
  return error;
}

/** Live (not revoked) sessions: sign-up made one, a promotion ended it. */
const sessionCount = async (userId: string) =>
  (
    await db()
      .select()
      .from(sessions)
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
  ).length;

const liveSession = async (userId: string) => {
  const [row] = await db()
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  return row!;
};

const auditFor = (userId: string) =>
  db()
    .select()
    .from(adminAuditEvents)
    .where(eq(adminAuditEvents.userId, userId));

// ---- the password step ----------------------------------------------------

describe("step one: the password", () => {
  it("creates a challenge and NO session", async () => {
    const admin = await adminAccount();
    const challenge = await admins.signInPassword(creds(admin), {});

    expect(challenge.challengeToken.length).toBeGreaterThanOrEqual(40);
    expect(await sessionCount(admin.userId)).toBe(0);
    const rows = await db()
      .select()
      .from(adminLoginChallenges)
      .where(eq(adminLoginChallenges.userId, admin.userId));
    expect(rows).toHaveLength(1);
    // Only a hash of the token is kept.
    expect(rows[0]!.tokenHash).toBe(
      createHash("sha256").update(challenge.challengeToken).digest("hex"),
    );
    expect(rows[0]!.tokenHash).not.toContain(challenge.challengeToken);
    // Five minutes, not more.
    const ttl = rows[0]!.expiresAt.getTime() - rows[0]!.createdAt.getTime();
    expect(ttl).toBeLessThanOrEqual(5 * 60 * 1000 + 1000);
  });

  it("answers a wrong password, an unknown address and a non-admin alike", async () => {
    const admin = await adminAccount();
    const student = await normalAccount();
    const failures = [];
    for (const attempt of [
      { email: admin.email, password: "wrong wrong wrong" },
      { email: `nobody-${randomUUID()}@example.test`, password: PASSWORD },
      // A real, CORRECT password, but not an administrator's account.
      { email: student.email, password: student.password },
    ]) {
      failures.push(
        await expectAppError(
          () => admins.signInPassword(attempt, {}),
          "unauthenticated",
        ),
      );
    }
    expect(new Set(failures.map((f) => f.message)).size).toBe(1);
    expect(new Set(failures.map((f) => JSON.stringify(f.details))).size).toBe(
      1,
    );
    expect(await sessionCount(student.userId)).toBe(1); // only its own, from sign-up
    const challenges = await db()
      .select()
      .from(adminLoginChallenges)
      .where(
        inArray(adminLoginChallenges.userId, [admin.userId, student.userId]),
      );
    expect(challenges).toHaveLength(0);
  });

  it("fails closed when ADMIN_2FA_KEY is missing or malformed", async () => {
    const admin = await adminAccount();
    for (const bad of [
      undefined,
      "",
      "short",
      randomBytes(16).toString("base64"),
    ]) {
      if (bad === undefined) delete process.env.ADMIN_2FA_KEY;
      else process.env.ADMIN_2FA_KEY = bad;
      await expectAppError(
        () => admins.signInPassword(creds(admin), {}),
        "internal",
        "admin_2fa_not_configured",
      );
    }
    expect(await sessionCount(admin.userId)).toBe(0);
    const challenges = await db()
      .select()
      .from(adminLoginChallenges)
      .where(eq(adminLoginChallenges.userId, admin.userId));
    expect(challenges).toHaveLength(0);
  });

  it("limits password attempts per email: five, then refused", async () => {
    const admin = await adminAccount();
    for (let i = 0; i < 5; i++) {
      await expectAppError(
        () =>
          admins.signInPassword(
            { ...creds(admin), password: "wrong wrong" },
            {},
          ),
        "unauthenticated",
      );
    }
    // The sixth is refused even with the right password.
    await expectAppError(
      () => admins.signInPassword(creds(admin), {}),
      "rate_limited",
    );
  });

  it("limits attempts per client address: twenty an hour", async () => {
    const clientIp = "203.0.113.77";
    for (let i = 0; i < 20; i++) {
      await expectAppError(
        () =>
          admins.signInPassword(
            {
              email: `nobody-${i}-${randomUUID()}@example.test`,
              password: "x",
            },
            { clientIp },
          ),
        "unauthenticated",
      );
    }
    await expectAppError(
      () =>
        admins.signInPassword(
          { email: `nobody-last-${randomUUID()}@example.test`, password: "x" },
          { clientIp },
        ),
      "rate_limited",
    );
  });

  it("records the attempt without an address, an email or a password", async () => {
    const admin = await adminAccount();
    await expectAppError(
      () =>
        admins.signInPassword(
          { email: admin.email, password: "wrong wrong wrong" },
          { clientIp: "198.51.100.23" },
        ),
      "unauthenticated",
    );
    await admins.signInPassword(creds(admin), { clientIp: "198.51.100.23" });

    const rows = await auditFor(admin.userId);
    expect(rows.map((r) => [r.eventType, r.outcome]).sort()).toEqual([
      ["challenge_created", "success"],
      ["password_failed", "failure"],
    ]);
    const text = JSON.stringify(rows);
    expect(text).not.toContain("198.51.100.23");
    expect(text).not.toContain(admin.email);
    expect(text).not.toContain(PASSWORD);
    for (const row of rows) expect(row.fingerprint).toMatch(/^[0-9a-f]{12}$/);
  });
});

// ---- enrolment ------------------------------------------------------------

describe("enrolment", () => {
  it("shows a secret and an otpauth link, the same one if asked again", async () => {
    const admin = await adminAccount();
    const challenge = await admins.signInPassword(creds(admin), {});
    const first = await admins.startEnrolment({
      challengeToken: challenge.challengeToken,
    });
    const again = await admins.startEnrolment({
      challengeToken: challenge.challengeToken,
    });

    expect(first.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(again.secret).toBe(first.secret);
    expect(first.otpauthUri).toContain(`secret=${first.secret}`);
    expect(first.otpauthUri.startsWith("otpauth://totp/")).toBe(true);

    // Stored encrypted, not as the secret.
    const [row] = await db()
      .select()
      .from(adminCredentials)
      .where(eq(adminCredentials.userId, admin.userId));
    expect(row!.totpSecretEnc.startsWith("v1.")).toBe(true);
    expect(row!.totpSecretEnc).not.toContain(first.secret);
    expect(row!.enrolledAt).toBeNull();
  });

  it("is not finished by a wrong code, and a pending secret signs nobody in", async () => {
    const admin = await adminAccount();
    const challenge = await admins.signInPassword(creds(admin), {});
    const started = await admins.startEnrolment({
      challengeToken: challenge.challengeToken,
    });
    const secret = base32Decode(started.secret)!;
    const wrong = codeAt(secret) === "000000" ? "000001" : "000000";
    await expectAppError(
      () =>
        admins.completeEnrolment({
          challengeToken: challenge.challengeToken,
          code: wrong,
        }),
      "unauthenticated",
      "code_invalid",
    );

    // Even the RIGHT code does not sign in while enrolment is unfinished.
    const second = await admins.signInPassword(creds(admin), {});
    expect(second.next).toBe("enrol");
    await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: second.challengeToken,
          code: codeAt(secret),
        }),
      "unauthenticated",
    );
    expect(await sessionCount(admin.userId)).toBe(0);
  });

  it("finishing it gives ten recovery codes, once, stored only as hashes - and no session", async () => {
    const admin = await enrolledAdmin();

    expect(admin.recoveryCodes).toHaveLength(10);
    const stored = await db()
      .select()
      .from(adminRecoveryCodes)
      .where(eq(adminRecoveryCodes.userId, admin.userId));
    expect(stored).toHaveLength(10);
    for (const code of admin.recoveryCodes) {
      expect(JSON.stringify(stored)).not.toContain(code.replace(/-/g, ""));
      expect(JSON.stringify(stored)).not.toContain(code);
    }
    expect(await sessionCount(admin.userId)).toBe(0);
    const [credential] = await db()
      .select()
      .from(adminCredentials)
      .where(eq(adminCredentials.userId, admin.userId));
    expect(credential!.enrolledAt).not.toBeNull();
    expect(credential!.lastTotpStep).toBe(totpStepAt(now()));

    const events = (await auditFor(admin.userId)).map((r) => r.eventType);
    expect(events).toContain("enrolment_completed");
  });

  it("cannot be started again once finished", async () => {
    const admin = await enrolledAdmin();
    const challenge = await admins.signInPassword(creds(admin), {});
    expect(challenge.next).toBe("totp");
    await expectAppError(
      () => admins.startEnrolment({ challengeToken: challenge.challengeToken }),
      "forbidden",
      "already_enrolled",
    );
  });
});

// ---- step two -------------------------------------------------------------

describe("step two: the code", () => {
  it("signs in with an authenticator code and issues a bounded, 2FA-marked session", async () => {
    const admin = await enrolledAdmin();
    const signedIn = await signInWithTotp(admin);

    expect(signedIn.userId).toBe(admin.userId);
    const row = await liveSession(admin.userId);
    expect(row.twoFactorAt).not.toBeNull();
    const life = row.expiresAt.getTime() - row.createdAt.getTime();
    expect(life).toBeLessThanOrEqual(8 * 60 * 60 * 1000 + 1000);
    expect(signedIn.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(
      8 * 60 * 60 * 1000 + clock.skew + 1000,
    );
    const actor = await auth.actorFromToken(signedIn.token);
    expect(actor.kind === "user" && actor.role).toBe("admin");
  });

  it("refuses a code that was already used, even inside the window", async () => {
    const admin = await enrolledAdmin();
    nextStep();
    const code = codeAt(admin.secret);
    const first = await admins.signInPassword(creds(admin), {});
    await admins.verifySecondStep({
      challengeToken: first.challengeToken,
      code,
    });
    const second = await admins.signInPassword(creds(admin), {});
    await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: second.challengeToken,
          code,
        }),
      "unauthenticated",
      "code_invalid",
    );
  });

  it("refuses a code of a wrong secret and a malformed one", async () => {
    const admin = await enrolledAdmin();
    nextStep();
    for (const code of [
      codeAt(randomBytes(20)),
      "abc",
      "1234567",
      "zzzz-zzzz-zzzz",
    ]) {
      const challenge = await admins.signInPassword(creds(admin), {});
      await expectAppError(
        () =>
          admins.verifySecondStep({
            challengeToken: challenge.challengeToken,
            code,
          }),
        "unauthenticated",
        "code_invalid",
      );
    }
    expect(await sessionCount(admin.userId)).toBe(0);
  });

  it("accepts each recovery code once, and says so in the audit trail", async () => {
    const admin = await enrolledAdmin();
    const code = admin.recoveryCodes[0]!;
    const first = await admins.signInPassword(creds(admin), {});
    const signedIn = await admins.verifySecondStep({
      challengeToken: first.challengeToken,
      code: code.toUpperCase(),
    });
    expect(signedIn.userId).toBe(admin.userId);

    const second = await admins.signInPassword(creds(admin), {});
    await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: second.challengeToken,
          code,
        }),
      "unauthenticated",
      "code_invalid",
    );
    const events = (await auditFor(admin.userId)).map((r) => r.eventType);
    expect(events).toContain("recovery_code_used");
    expect(events).toContain("sign_in_succeeded");
    // A different recovery code still works.
    const third = await admins.signInPassword(creds(admin), {});
    await admins.verifySecondStep({
      challengeToken: third.challengeToken,
      code: admin.recoveryCodes[1]!,
    });
  });

  it("makes a challenge single-use", async () => {
    const admin = await enrolledAdmin();
    nextStep();
    const challenge = await admins.signInPassword(creds(admin), {});
    await admins.verifySecondStep({
      challengeToken: challenge.challengeToken,
      code: codeAt(admin.secret),
    });
    nextStep();
    await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: challenge.challengeToken,
          code: codeAt(admin.secret),
        }),
      "unauthenticated",
      "challenge_expired",
    );
  });

  it("lets a challenge expire after five minutes", async () => {
    const admin = await enrolledAdmin();
    nextStep();
    const challenge = await admins.signInPassword(creds(admin), {});
    const code = codeAt(admin.secret);
    clock.skew += 5 * 60 * 1000 + 1000;
    await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: challenge.challengeToken,
          code: hotp(admin.secret, totpStepAt(now())),
        }),
      "unauthenticated",
      "challenge_expired",
    );
    expect(code).toHaveLength(6);
    expect(await sessionCount(admin.userId)).toBe(0);
  });

  it("allows five wrong codes per challenge, then the challenge is dead", async () => {
    const admin = await enrolledAdmin();
    nextStep();
    const challenge = await admins.signInPassword(creds(admin), {});
    for (let i = 0; i < 5; i++) {
      await expectAppError(
        () =>
          admins.verifySecondStep({
            challengeToken: challenge.challengeToken,
            code: "000000" === codeAt(admin.secret) ? "000001" : "000000",
          }),
        "unauthenticated",
        "code_invalid",
      );
    }
    // The sixth - with the RIGHT code - is refused.
    await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: challenge.challengeToken,
          code: codeAt(admin.secret),
        }),
      "unauthenticated",
      "challenge_expired",
    );
    expect(await sessionCount(admin.userId)).toBe(0);
  });

  it("holds the five-attempt bound under concurrent guesses", async () => {
    const admin = await enrolledAdmin();
    nextStep();
    const challenge = await admins.signInPassword(creds(admin), {});
    const wrong = "000000" === codeAt(admin.secret) ? "000001" : "000000";
    const results = await Promise.allSettled(
      Array.from({ length: 12 }, () =>
        admins.verifySecondStep({
          challengeToken: challenge.challengeToken,
          code: wrong,
        }),
      ),
    );
    expect(results.every((r) => r.status === "rejected")).toBe(true);
    const [row] = await db()
      .select()
      .from(adminLoginChallenges)
      .where(
        and(
          eq(adminLoginChallenges.userId, admin.userId),
          isNull(adminLoginChallenges.usedAt),
        ),
      );
    expect(row!.attempts).toBe(5);
    const failures = (await auditFor(admin.userId)).filter(
      (r) => r.eventType === "totp_failed",
    );
    expect(failures.length).toBeLessThanOrEqual(5);
  });

  it("limits wrong codes per account across challenges", async () => {
    const admin = await enrolledAdmin();
    nextStep();
    const wrong = "000000" === codeAt(admin.secret) ? "000001" : "000000";
    let limited = false;
    for (let i = 0; i < 4 && !limited; i++) {
      const challenge = await admins.signInPassword(creds(admin), {});
      for (let j = 0; j < 3; j++) {
        try {
          await admins.verifySecondStep({
            challengeToken: challenge.challengeToken,
            code: wrong,
          });
        } catch (error) {
          if (error instanceof AppError && error.code === "rate_limited") {
            limited = true;
            break;
          }
        }
      }
    }
    expect(limited).toBe(true);
    expect(await sessionCount(admin.userId)).toBe(0);
  });

  it("refuses a demoted account at the second step", async () => {
    const admin = await enrolledAdmin();
    nextStep();
    const challenge = await admins.signInPassword(creds(admin), {});
    await db()
      .update(users)
      .set({ role: "student" })
      .where(eq(users.id, admin.userId));
    await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: challenge.challengeToken,
          code: codeAt(admin.secret),
        }),
      "unauthenticated",
    );
    expect(await sessionCount(admin.userId)).toBe(0);
  });

  it("refuses an unknown or empty challenge token", async () => {
    await expectAppError(
      () => admins.verifySecondStep({ challengeToken: "nope", code: "123456" }),
      "unauthenticated",
      "challenge_expired",
    );
    await expectAppError(
      () => admins.verifySecondStep({ code: "123456" }),
      "validation_failed",
    );
  });
});

// ---- the public doors never issue an administrator session ----------------

describe("the public sign-in and an administrator's password", () => {
  it("refuses with a pointer to /admin/login and issues nothing", async () => {
    const admin = await enrolledAdmin();
    const error = await expectAppError(
      () => auth.signIn({ email: admin.email, password: admin.password }),
      "forbidden",
      "use_admin_sign_in",
    );
    expect(error.message).toContain("/admin/login");
    expect(await sessionCount(admin.userId)).toBe(0);
  });

  it("still gives a wrong password the ordinary failure, not the pointer", async () => {
    const admin = await adminAccount();
    await expectAppError(
      () => auth.signIn({ email: admin.email, password: "wrong wrong wrong" }),
      "unauthenticated",
    );
  });
});

// ---- the session an administrator gets ------------------------------------

describe("administrator sessions", () => {
  async function liveAdminSession() {
    const admin = await enrolledAdmin();
    const signedIn = await signInWithTotp(admin);
    return { admin, signedIn };
  }

  it("end 8 hours after they began, however busy", async () => {
    const { signedIn } = await liveAdminSession();
    await db()
      .update(sessions)
      .set({
        createdAt: new Date(Date.now() - 8 * 3600_000 - 60_000),
        lastSeenAt: new Date(),
      })
      .where(eq(sessions.userId, signedIn.userId));
    expect((await auth.actorFromToken(signedIn.token)).kind).toBe("anonymous");
  });

  it("end after 30 minutes without a request", async () => {
    const { signedIn } = await liveAdminSession();
    await db()
      .update(sessions)
      .set({ lastSeenAt: new Date(Date.now() - 31 * 60_000) })
      .where(eq(sessions.userId, signedIn.userId));
    expect((await auth.actorFromToken(signedIn.token)).kind).toBe("anonymous");
  });

  it("are kept alive by use, written at most about once a minute", async () => {
    const { signedIn } = await liveAdminSession();
    await db()
      .update(sessions)
      .set({ lastSeenAt: new Date(Date.now() - 20 * 60_000) })
      .where(eq(sessions.userId, signedIn.userId));
    expect((await auth.actorFromToken(signedIn.token)).kind).toBe("user");
    const touched = await liveSession(signedIn.userId);
    expect(Date.now() - touched.lastSeenAt.getTime()).toBeLessThan(5000);

    // A second request straight away does not write again.
    const before = touched.lastSeenAt.getTime();
    await auth.actorFromToken(signedIn.token);
    expect((await liveSession(signedIn.userId)).lastSeenAt.getTime()).toBe(
      before,
    );
  });

  it("are refused when they were not issued by the second step", async () => {
    // A role changed by hand in the database must not turn a password-only
    // session into an administrator's.
    const student = await normalAccount();
    const real = await auth.signIn(creds(student));
    expect((await auth.actorFromToken(real.token)).kind).toBe("user");
    await db()
      .update(users)
      .set({ role: "admin" })
      .where(eq(users.id, student.userId));
    expect((await auth.actorFromToken(real.token)).kind).toBe("anonymous");
  });

  it("do not change how a student's session works", async () => {
    const student = await normalAccount();
    const real = await auth.signIn(creds(student));
    await db()
      .update(sessions)
      .set({
        createdAt: new Date(Date.now() - 10 * 3600_000),
        lastSeenAt: new Date(Date.now() - 3 * 3600_000),
      })
      .where(eq(sessions.userId, student.userId));
    expect((await auth.actorFromToken(real.token)).kind).toBe("user");
  });

  it("signing out is recorded", async () => {
    const { admin, signedIn } = await liveAdminSession();
    await auth.signOut(signedIn.token);
    expect((await auth.actorFromToken(signedIn.token)).kind).toBe("anonymous");
    const events = (await auditFor(admin.userId)).map((r) => r.eventType);
    expect(events).toContain("sign_out");
  });
});

// ---- the one auth path that issues sessions -------------------------------

describe("no other path issues an administrator session", () => {
  it("refuses to register an administrator", async () => {
    const email = `bk-adm-reg-${randomUUID()}@example.test`;
    await expectAppError(
      () =>
        auth.register({
          email,
          password: PASSWORD,
          role: "admin",
          firstName: "No",
          lastName: "Way",
        }),
      "validation_failed",
    );
    const rows = await db().select().from(users).where(eq(users.email, email));
    expect(rows).toHaveLength(0);
  });
});

// ---- password change ------------------------------------------------------

describe("changing the password", () => {
  async function actorFor(admin: Enrolled) {
    const signedIn = await signInWithTotp(admin);
    const actor = await auth.actorFromToken(signedIn.token);
    return { signedIn, actor };
  }

  it("needs the current password and a valid authenticator code, then ends every session", async () => {
    const admin = await enrolledAdmin();
    const { signedIn, actor } = await actorFor(admin);
    const other = await (async () => {
      nextStep();
      const c = await admins.signInPassword(creds(admin), {});
      return admins.verifySecondStep({
        challengeToken: c.challengeToken,
        code: codeAt(admin.secret),
      });
    })();
    nextStep();

    await admins.changePassword(
      actor,
      {
        currentPassword: admin.password,
        newPassword: NEW_PASSWORD,
        code: codeAt(admin.secret),
      },
      {},
    );

    // Every session is gone, including the one that made the change.
    expect((await auth.actorFromToken(signedIn.token)).kind).toBe("anonymous");
    expect((await auth.actorFromToken(other.token)).kind).toBe("anonymous");
    // The new password is the one that works at step one.
    nextStep();
    await expectAppError(
      () => admins.signInPassword(creds(admin), {}),
      "unauthenticated",
    );
    const challenge = await admins.signInPassword(
      { email: admin.email, password: NEW_PASSWORD },
      {},
    );
    expect(challenge.next).toBe("totp");
    const events = (await auditFor(admin.userId)).map((r) => r.eventType);
    expect(events).toContain("password_changed");
  });

  it("refuses a wrong current password or a wrong code, and changes nothing", async () => {
    const admin = await enrolledAdmin();
    const { signedIn, actor } = await actorFor(admin);
    nextStep();
    const wrongCode = "000000" === codeAt(admin.secret) ? "000001" : "000000";

    await expectAppError(
      () =>
        admins.changePassword(
          actor,
          {
            currentPassword: "not the password",
            newPassword: NEW_PASSWORD,
            code: codeAt(admin.secret),
          },
          {},
        ),
      "unauthenticated",
    );
    await expectAppError(
      () =>
        admins.changePassword(
          actor,
          {
            currentPassword: admin.password,
            newPassword: NEW_PASSWORD,
            code: wrongCode,
          },
          {},
        ),
      "unauthenticated",
    );
    // A recovery code is not an authenticator code here.
    await expectAppError(
      () =>
        admins.changePassword(
          actor,
          {
            currentPassword: admin.password,
            newPassword: NEW_PASSWORD,
            code: admin.recoveryCodes[2]!,
          },
          {},
        ),
      "unauthenticated",
    );
    expect((await auth.actorFromToken(signedIn.token)).kind).toBe("user");
    const [credential] = await db()
      .select()
      .from(userCredentials)
      .where(eq(userCredentials.userId, admin.userId));
    expect(credential!.passwordHash.startsWith("scrypt$")).toBe(true);
    const challenge = await admins.signInPassword(creds(admin), {});
    expect(challenge.next).toBe("totp");
  });

  it("is for administrators only, and not for the anonymous", async () => {
    const student = await normalAccount();
    const real = await auth.signIn(creds(student));
    const actor = await auth.actorFromToken(real.token);
    const params = {
      currentPassword: student.password,
      newPassword: NEW_PASSWORD,
      code: "123456",
    };
    await expectAppError(
      () => admins.changePassword(actor, params, {}),
      "forbidden",
    );
    await expectAppError(
      () => admins.changePassword({ kind: "anonymous" }, params, {}),
      "unauthenticated",
    );
  });

  it("does not take a new password equal to the old one", async () => {
    const admin = await enrolledAdmin();
    const { actor } = await actorFor(admin);
    nextStep();
    await expectAppError(
      () =>
        admins.changePassword(
          actor,
          {
            currentPassword: admin.password,
            newPassword: admin.password,
            code: codeAt(admin.secret),
          },
          {},
        ),
      "validation_failed",
    );
  });
});

// ---- bootstrap ------------------------------------------------------------

describe("first-administrator bootstrap", () => {
  const TOKEN = "t".repeat(40);
  let demoted: string[] = [];

  /** The bootstrap exists only while NO administrator does; step them aside. */
  beforeEach(async () => {
    const existing = await db()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, "admin"));
    demoted = existing.map((row) => row.id);
    if (demoted.length > 0) {
      await db()
        .update(users)
        .set({ role: "student" })
        .where(inArray(users.id, demoted));
    }
    process.env.ADMIN_BOOTSTRAP_TOKEN = TOKEN;
  });

  afterEach(async () => {
    // Anyone the test promoted goes back, then the earlier admins return.
    await db()
      .update(users)
      .set({ role: "student" })
      .where(and(eq(users.role, "admin"), sql`${users.email} like 'bk-adm-%'`));
    if (demoted.length > 0) {
      await db()
        .update(users)
        .set({ role: "admin" })
        .where(inArray(users.id, demoted));
    }
  });

  it("is invisible without the token configured", async () => {
    delete process.env.ADMIN_BOOTSTRAP_TOKEN;
    const account = await normalAccount();
    expect(await admins.bootstrapAvailable()).toBe(false);
    await expectAppError(
      () => admins.bootstrap(boot(account, TOKEN), {}),
      "not_found",
    );
    const [row] = await db()
      .select()
      .from(users)
      .where(eq(users.id, account.userId));
    expect(row!.role).toBe("student");
  });

  it("promotes the account, ends its sessions and sends it to enrolment", async () => {
    const account = await normalAccount();
    expect(await admins.bootstrapAvailable()).toBe(true);
    const challenge = await admins.bootstrap(boot(account, TOKEN), {});

    expect(challenge.next).toBe("enrol");
    const [row] = await db()
      .select()
      .from(users)
      .where(eq(users.id, account.userId));
    expect(row!.role).toBe("admin");
    const live = (
      await db()
        .select()
        .from(sessions)
        .where(eq(sessions.userId, account.userId))
    ).filter((s) => s.revokedAt === null);
    expect(live).toHaveLength(0);
    // Not an administrator in any usable sense yet: no session, no credential.
    const started = await admins.startEnrolment({
      challengeToken: challenge.challengeToken,
    });
    expect(started.secret).toMatch(/^[A-Z2-7]{32}$/);
    const events = (await auditFor(account.userId)).map((r) => r.eventType);
    expect(events).toContain("bootstrap_used");
    expect(await admins.bootstrapAvailable()).toBe(false);
  });

  it("answers a wrong token, a wrong password and an unknown account alike - and promotes no one", async () => {
    const account = await normalAccount();
    const failures = [];
    for (const attempt of [
      boot(account, "w".repeat(40)),
      { ...boot(account, TOKEN), password: "wrong wrong wrong" },
      {
        email: `nobody-${randomUUID()}@example.test`,
        password: PASSWORD,
        token: TOKEN,
      },
    ]) {
      failures.push(
        await expectAppError(
          () => admins.bootstrap(attempt, {}),
          "unauthenticated",
        ),
      );
    }
    expect(new Set(failures.map((f) => f.message)).size).toBe(1);
    const [row] = await db()
      .select()
      .from(users)
      .where(eq(users.id, account.userId));
    expect(row!.role).toBe("student");
  });

  it("is a 404 once any administrator exists, and the token is worthless", async () => {
    await adminAccount("existing");
    const account = await normalAccount();
    expect(await admins.bootstrapAvailable()).toBe(false);
    await expectAppError(
      () => admins.bootstrap(boot(account, TOKEN), {}),
      "not_found",
    );
    const [row] = await db()
      .select()
      .from(users)
      .where(eq(users.id, account.userId));
    expect(row!.role).toBe("student");
  });

  it("lets exactly one of two simultaneous requests win", async () => {
    const [a, b] = [await normalAccount(), await normalAccount()];
    const results = await Promise.allSettled([
      admins.bootstrap(boot(a, TOKEN), {}),
      admins.bootstrap(boot(b, TOKEN), {}),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const loser = results.find(
      (r): r is PromiseRejectedResult => r.status === "rejected",
    )!;
    expect((loser.reason as AppError).code).toBe("not_found");
    const promoted = await db()
      .select()
      .from(users)
      .where(inArray(users.id, [a.userId, b.userId]));
    expect(promoted.filter((u) => u.role === "admin")).toHaveLength(1);
  });

  it("fails closed, and promotes no one, when ADMIN_2FA_KEY is missing", async () => {
    delete process.env.ADMIN_2FA_KEY;
    const account = await normalAccount();
    await expectAppError(
      () => admins.bootstrap(boot(account, TOKEN), {}),
      "internal",
      "admin_2fa_not_configured",
    );
    const [row] = await db()
      .select()
      .from(users)
      .where(eq(users.id, account.userId));
    expect(row!.role).toBe("student");
  });

  it("is strictly rate-limited per client address", async () => {
    const account = await normalAccount();
    const clientIp = "203.0.113.200";
    for (let i = 0; i < 5; i++) {
      await expectAppError(
        () => admins.bootstrap(boot(account, "w".repeat(40)), { clientIp }),
        "unauthenticated",
      );
    }
    await expectAppError(
      () => admins.bootstrap(boot(account, TOKEN), { clientIp }),
      "rate_limited",
    );
  });
});
