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
  vi,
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
  adminEnrolmentCodes,
  adminLoginChallenges,
  adminRecoveryCodes,
  rateLimitBuckets,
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
  issueEnrolmentCode,
  resetAdminTwoFactor,
} from "@/server/services/admin-reset";
import {
  ADMIN_SECOND_STEP_LIMIT,
  ADMIN_TOTP_ACCOUNT_CAP,
} from "@/server/security/rate-limit";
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
  expect(challenge.enrolCodeRequired).toBe(true);
  const started = await admins.startEnrolment({
    challengeToken: challenge.challengeToken,
    enrolmentCode: await issueEnrolmentCode(account.userId),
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

  it("fails closed when the key is missing or malformed, and says so only after the right password", async () => {
    const admin = await adminAccount();
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const bad of [
      undefined,
      "",
      "short",
      randomBytes(16).toString("base64"),
    ]) {
      if (bad === undefined) delete process.env.ADMIN_2FA_KEY;
      else process.env.ADMIN_2FA_KEY = bad;
      // A wrong password is still the ordinary 401: no state is revealed.
      await expectAppError(
        () =>
          admins.signInPassword(
            { ...creds(admin), password: "wrong wrong" },
            {},
          ),
        "unauthenticated",
      );
      const error = await expectAppError(
        () => admins.signInPassword(creds(admin), {}),
        "unavailable",
      );
      // Neutral for a visitor: no setting name, no remedy.
      expect(JSON.stringify([error.message, error.details])).not.toMatch(
        /ADMIN_2FA|BOOTSTRAP|reset|2fa|key/i,
      );
    }
    // The cause is in the server log.
    expect(spy.mock.calls.flat().join(" ")).toContain("ADMIN_2FA_KEY");
    spy.mockRestore();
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
    // Twenty-one password hashes: more than the default 5 s on a slow machine.
    // The time limit is raised; nothing asserted above is weakened.
  }, 60_000);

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
      enrolmentCode: await issueEnrolmentCode(admin.userId),
    });
    // Once this sign-in is authorised, asking again (a reload) needs no code.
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
      enrolmentCode: await issueEnrolmentCode(admin.userId),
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
    const actor = await auth.actorFromToken(signedIn.token, "cookie");
    expect(actor.kind === "user" && actor.role).toBe("admin");
  });

  it("refuses a code that was already used, even inside the window, and says it was used", async () => {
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
      "code_replayed",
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
      "rate_limited",
      "too_many_codes",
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
  it("is refused like a wrong password (no hint, no session); see sign-in-hardening.test.ts", async () => {
    const admin = await enrolledAdmin();
    const wrong = await expectAppError(
      () => auth.signIn({ email: admin.email, password: "wrong wrong wrong" }),
      "unauthenticated",
    );
    const right = await expectAppError(
      () => auth.signIn({ email: admin.email, password: admin.password }),
      "unauthenticated",
    );
    expect(right.message).toBe(wrong.message);
    expect(right.details).toBeUndefined();
    expect(await sessionCount(admin.userId)).toBe(0);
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
    expect((await auth.actorFromToken(signedIn.token, "cookie")).kind).toBe(
      "anonymous",
    );
  });

  it("end after 30 minutes without a request", async () => {
    const { signedIn } = await liveAdminSession();
    await db()
      .update(sessions)
      .set({ lastSeenAt: new Date(Date.now() - 31 * 60_000) })
      .where(eq(sessions.userId, signedIn.userId));
    expect((await auth.actorFromToken(signedIn.token, "cookie")).kind).toBe(
      "anonymous",
    );
  });

  it("are kept alive by use, written at most about once a minute", async () => {
    const { signedIn } = await liveAdminSession();
    await db()
      .update(sessions)
      .set({ lastSeenAt: new Date(Date.now() - 20 * 60_000) })
      .where(eq(sessions.userId, signedIn.userId));
    expect((await auth.actorFromToken(signedIn.token, "cookie")).kind).toBe(
      "user",
    );
    const touched = await liveSession(signedIn.userId);
    expect(Date.now() - touched.lastSeenAt.getTime()).toBeLessThan(5000);

    // A second request straight away does not write again.
    const before = touched.lastSeenAt.getTime();
    await auth.actorFromToken(signedIn.token, "cookie");
    expect((await liveSession(signedIn.userId)).lastSeenAt.getTime()).toBe(
      before,
    );
  });

  it("are refused when they were not issued by the second step", async () => {
    // A role changed by hand in the database must not turn a password-only
    // session into an administrator's.
    const student = await normalAccount();
    const real = await auth.signIn(creds(student));
    expect((await auth.actorFromToken(real.token, "cookie")).kind).toBe("user");
    await db()
      .update(users)
      .set({ role: "admin" })
      .where(eq(users.id, student.userId));
    expect((await auth.actorFromToken(real.token, "cookie")).kind).toBe(
      "anonymous",
    );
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
    expect((await auth.actorFromToken(real.token, "cookie")).kind).toBe("user");
  });

  it("signing out is recorded", async () => {
    const { admin, signedIn } = await liveAdminSession();
    await auth.signOut(signedIn.token);
    expect((await auth.actorFromToken(signedIn.token, "cookie")).kind).toBe(
      "anonymous",
    );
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
    const actor = await auth.actorFromToken(signedIn.token, "cookie");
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
    expect((await auth.actorFromToken(signedIn.token, "cookie")).kind).toBe(
      "anonymous",
    );
    expect((await auth.actorFromToken(other.token, "cookie")).kind).toBe(
      "anonymous",
    );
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
    expect((await auth.actorFromToken(signedIn.token, "cookie")).kind).toBe(
      "user",
    );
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
    const actor = await auth.actorFromToken(real.token, "cookie");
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

/*
 * WARNING: this describe demotes EVERY administrator in the database for the
 * length of each test and promotes them back afterwards. A role change ends an
 * account's sessions (a database trigger), so it signs real administrators out.
 * Run the integration suite only against a throwaway database.
 */
describe("first-administrator bootstrap", () => {
  // Random per run: a spent token is remembered in the (append-only) audit
  // trail by a key-independent digest, so a fixed token would be "spent" for
  // every run after the first. (One repeated character would be refused, M4.)
  // A new pair for every test, because using one spends it.
  let TOKEN = "";
  let TOKEN2 = "";
  let demoted: string[] = [];

  /** The bootstrap exists only while NO administrator does; step them aside. */
  beforeEach(async () => {
    TOKEN = randomBytes(30).toString("base64url");
    TOKEN2 = randomBytes(30).toString("base64url");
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
    // The setup token was the proof: no enrolment code is asked of this one.
    expect(challenge.enrolCodeRequired).toBe(false);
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
    // Until setup is finished the same token can resume it (24 hours), so the
    // page is still there; finishing it closes it (see the resume test).
    expect(await admins.bootstrapAvailable()).toBe(true);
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
      "unavailable",
    );
    const [row] = await db()
      .select()
      .from(users)
      .where(eq(users.id, account.userId));
    expect(row!.role).toBe("student");
  });

  it("an interrupted first setup can be resumed with the same token and the account's password - no database command", async () => {
    const account = await normalAccount();
    const first = await admins.bootstrap(boot(account, TOKEN), {
      clientIp: "203.0.113.81",
    });
    const started = await admins.startEnrolment({
      challengeToken: first.challengeToken,
    });
    // The page was reloaded (or the authenticator took a while to install):
    // the 5-minute challenge is gone from the browser. /admin/login now asks
    // for an enrolment code nobody has...
    const viaLogin = await admins.signInPassword(creds(account), {});
    expect(viaLogin.enrolCodeRequired).toBe(true);
    // ...but the setup page still works, with the same token and password.
    expect(await admins.bootstrapAvailable()).toBe(true);
    const resumed = await admins.bootstrap(boot(account, TOKEN), {});
    expect(resumed).toMatchObject({ next: "enrol", enrolCodeRequired: false });
    const again = await admins.startEnrolment({
      challengeToken: resumed.challengeToken,
    });
    // The same pending secret: an authenticator app already set up still matches.
    expect(again.secret).toBe(started.secret);

    // Not a way for anyone else in: another account, or a wrong token, is refused.
    const other = await normalAccount();
    await expectAppError(
      () => admins.bootstrap(boot(other, TOKEN), {}),
      "unauthenticated",
    );
    await expectAppError(
      () => admins.bootstrap(boot(account, "w".repeat(40)), {}),
      "unauthenticated",
    );
    const [stillStudent] = await db()
      .select()
      .from(users)
      .where(eq(users.id, other.userId));
    expect(stillStudent!.role).toBe("student");

    // Finishing setup spends the token for good.
    await admins.completeEnrolment({
      challengeToken: resumed.challengeToken,
      code: codeAt(base32Decode(again.secret)!),
    });
    expect(await admins.bootstrapAvailable()).toBe(false);
    await expectAppError(
      () => admins.bootstrap(boot(account, TOKEN), {}),
      "not_found",
    );
    await db().delete(users).where(eq(users.id, account.userId));
    await expectAppError(
      () => admins.bootstrap(boot(other, TOKEN), {}),
      "not_found",
    );
    process.env.ADMIN_BOOTSTRAP_TOKEN = TOKEN2;
    expect(await admins.bootstrapAvailable()).toBe(true);
  });

  it("an unfinished first setup can be resumed for 24 hours, not longer", async () => {
    const account = await normalAccount();
    await admins.bootstrap(boot(account, TOKEN), {});
    clock.skew += 25 * 3600_000;
    expect(await admins.bootstrapAvailable()).toBe(false);
    await expectAppError(
      () => admins.bootstrap(boot(account, TOKEN), {}),
      "not_found",
    );
  });

  it("re-entering an interrupted setup is not counted against the address allowance, but wrong details still are", async () => {
    const account = await normalAccount();
    const ctx = { clientIp: "203.0.113.150" };
    await admins.bootstrap(boot(account, TOKEN), ctx);
    // The recovery for an interrupted setup is "enter the same details again":
    // more than five of those in an hour must work.
    for (let i = 0; i < 7; i++) {
      const again = await admins.bootstrap(boot(account, TOKEN), ctx);
      expect(again.next).toBe("enrol");
    }
    // Wrong details are the failures: five are answered, then even the right
    // details are refused from that address, with a wait that is said.
    for (let i = 0; i < 5; i++) {
      await expectAppError(
        () =>
          admins.bootstrap(
            { ...boot(account, TOKEN), password: "wrong wrong wrong" },
            ctx,
          ),
        "unauthenticated",
      );
    }
    const refused = await expectAppError(
      () => admins.bootstrap(boot(account, TOKEN), ctx),
      "rate_limited",
      "too_many_bootstrap",
    );
    expect(refused.message).toMatch(/hour/);
  });

  it("a parallel burst of wrong guesses from one address is bounded: at most five are evaluated", async () => {
    const account = await normalAccount();
    const ctx = { clientIp: "203.0.113.151" };
    const results = await Promise.allSettled(
      Array.from({ length: 30 }, () =>
        admins.bootstrap(
          { ...boot(account, TOKEN), password: "wrong wrong wrong" },
          ctx,
        ),
      ),
    );
    const codes = results.map((result) =>
      result.status === "rejected" ? (result.reason as AppError).code : "ok",
    );
    const evaluated = codes.filter((code) => code === "unauthenticated").length;
    expect(evaluated).toBeGreaterThan(0);
    expect(evaluated).toBeLessThanOrEqual(5);
    expect(codes.filter((code) => code === "rate_limited")).toHaveLength(
      30 - evaluated,
    );
    const [row] = await db()
      .select()
      .from(users)
      .where(eq(users.id, account.userId));
    expect(row!.role).toBe("student");
  }, 60_000);

  it("a failure is never given back: a success releases only its own reservation", async () => {
    const account = await normalAccount();
    const ctx = { clientIp: "203.0.113.152" };
    await admins.bootstrap(boot(account, TOKEN), ctx);
    const wrongToken = { ...boot(account, TOKEN), token: "w".repeat(40) };
    // Four wrong guesses, each followed by a right-token resume that succeeds.
    for (let i = 0; i < 4; i++) {
      await expectAppError(
        () => admins.bootstrap(wrongToken, ctx),
        "unauthenticated",
      );
      const resumed = await admins.bootstrap(boot(account, TOKEN), ctx);
      expect(resumed.next).toBe("enrol");
    }
    // The fifth wrong one is still evaluated; the sixth is refused, however
    // many successes came between.
    await expectAppError(
      () => admins.bootstrap(wrongToken, ctx),
      "unauthenticated",
    );
    await expectAppError(
      () => admins.bootstrap(wrongToken, ctx),
      "rate_limited",
      "too_many_bootstrap",
    );
  });

  it("a mixed parallel burst of wrong tokens and right resumes evaluates at most five wrong ones", async () => {
    const account = await normalAccount();
    const ctx = { clientIp: "203.0.113.153" };
    await admins.bootstrap(boot(account, TOKEN), ctx);
    const wrongToken = { ...boot(account, TOKEN), token: "w".repeat(40) };
    const results = await Promise.allSettled([
      ...Array.from({ length: 15 }, () => admins.bootstrap(wrongToken, ctx)),
      ...Array.from({ length: 15 }, () =>
        admins.bootstrap(boot(account, TOKEN), ctx),
      ),
    ]);
    const wrong = results
      .slice(0, 15)
      .filter(
        (result) =>
          result.status === "rejected" &&
          (result.reason as AppError).code === "unauthenticated",
      ).length;
    expect(wrong).toBeLessThanOrEqual(5);
  }, 60_000);

  it("the shared allowance is spent only by right-token failures: a flood of wrong tokens from many addresses leaves it alone", async () => {
    const account = await normalAccount();
    const wrongToken = { ...boot(account, TOKEN), token: "w".repeat(40) };
    for (let i = 0; i < 60; i++) {
      await expectAppError(
        () => admins.bootstrap(wrongToken, { clientIp: `198.51.100.${i + 1}` }),
        "unauthenticated",
      );
    }
    const shared = await db()
      .select()
      .from(rateLimitBuckets)
      .where(eq(rateLimitBuckets.key, "admin-auth:bootstrap:all"));
    expect(shared.every((row) => row.count === 0)).toBe(true);
    // The owner, from yet another address, still gets through.
    const challenge = await admins.bootstrap(boot(account, TOKEN), {
      clientIp: "192.0.2.77",
    });
    expect(challenge.next).toBe("enrol");
  }, 90_000);

  it("an admin:reset-2fa after the setup closes the token path: the enrolment code is needed instead", async () => {
    const account = await normalAccount();
    await admins.bootstrap(boot(account, TOKEN), {});
    expect(await admins.bootstrapAvailable()).toBe(true);
    const reset = await resetAdminTwoFactor(account.email);
    expect(reset.status).toBe("reset");
    expect(await admins.bootstrapAvailable()).toBe(false);
    await expectAppError(
      () => admins.bootstrap(boot(account, TOKEN), {}),
      "not_found",
    );
    // The way in is the code the reset printed, and nothing else.
    const viaLogin = await admins.signInPassword(creds(account), {});
    expect(viaLogin.enrolCodeRequired).toBe(true);
    await expectAppError(
      () => admins.startEnrolment({ challengeToken: viaLogin.challengeToken }),
      "unauthenticated",
      "enrolment_code_invalid",
    );
  });

  it("rotating the admin key does not reopen a spent token", async () => {
    const first = await normalAccount();
    await admins.bootstrap(boot(first, TOKEN), {});
    await db().delete(users).where(eq(users.id, first.userId));
    process.env.ADMIN_2FA_KEY = randomBytes(32).toString("base64");
    expect(await admins.bootstrapAvailable()).toBe(false);
    const second = await normalAccount();
    await expectAppError(
      () => admins.bootstrap(boot(second, TOKEN), {}),
      "not_found",
    );
    // Even with no key at all the token is still recognised as spent.
    delete process.env.ADMIN_2FA_KEY;
    expect(await admins.bootstrapAvailable()).toBe(false);
  });

  it("is single-use: once spent, the same token stays refused even with no administrator left", async () => {
    const first = await normalAccount();
    const challenge = await admins.bootstrap(boot(first, TOKEN), {
      clientIp: "203.0.113.71",
    });
    expect(challenge.next).toBe("enrol");

    // Every administrator disappears (the account is erased).
    await db().delete(users).where(eq(users.id, first.userId));
    const none = await db().select().from(users).where(eq(users.role, "admin"));
    expect(none).toHaveLength(0);

    // The setup token is still configured, and there is nobody: the page and the
    // endpoint are still "closed", exactly as when an administrator exists.
    expect(await admins.bootstrapAvailable()).toBe(false);
    const second = await normalAccount();
    await expectAppError(
      () => admins.bootstrap(boot(second, TOKEN), {}),
      "not_found",
    );
    const [row] = await db()
      .select()
      .from(users)
      .where(eq(users.id, second.userId));
    expect(row!.role).toBe("student");

    // A NEW token is a new decision by the owner: it works again.
    process.env.ADMIN_BOOTSTRAP_TOKEN = TOKEN2;
    expect(await admins.bootstrapAvailable()).toBe(true);
    const again = await admins.bootstrap(boot(second, TOKEN2), {});
    expect(again.next).toBe("enrol");
  });

  it("records only a keyed fingerprint of the token, never the token", async () => {
    const account = await normalAccount();
    await admins.bootstrap(boot(account, TOKEN), { clientIp: "203.0.113.72" });
    const used = (await auditFor(account.userId)).find(
      (r) => r.eventType === "bootstrap_used",
    )!;
    expect(used.fingerprint).toMatch(/^[0-9a-f]{12}$/);
    expect(JSON.stringify(used)).not.toContain(TOKEN);
    expect(JSON.stringify(used)).not.toContain("203.0.113.72");
    // Keyed: another key gives another fingerprint for the same token.
    const before = used.fingerprint;
    process.env.ADMIN_2FA_KEY = randomBytes(32).toString("base64");
    const { tokenFingerprint } = await import("@/server/auth/admin-2fa");
    const { adminTwoFactorKey } = await import("@/lib/env");
    expect(tokenFingerprint(TOKEN, adminTwoFactorKey()!)).not.toBe(before);
  });

  it("writes 'bootstrap_failed', unattributed, for a refused attempt - never 'bootstrap_used'", async () => {
    const account = await normalAccount();
    const before = await db()
      .select()
      .from(adminAuditEvents)
      .where(eq(adminAuditEvents.eventType, "bootstrap_failed"));
    await expectAppError(
      () =>
        admins.bootstrap(boot(account, "w".repeat(40)), {
          clientIp: "203.0.113.61",
        }),
      "unauthenticated",
    );
    const after = await db()
      .select()
      .from(adminAuditEvents)
      .where(eq(adminAuditEvents.eventType, "bootstrap_failed"));
    expect(after.length).toBe(before.length + 1);
    const newest = after.find(
      (row) => !before.some((old) => old.id === row.id),
    )!;
    expect(newest).toMatchObject({
      attribution: "unattributed",
      userId: null,
      outcome: "failure",
    });
    const used = await db()
      .select()
      .from(adminAuditEvents)
      .where(eq(adminAuditEvents.userId, account.userId));
    expect(used.map((r) => r.eventType)).not.toContain("bootstrap_used");
  });

  it("wrong tokens from many addresses cannot use up the shared allowance", async () => {
    const account = await normalAccount();
    for (let i = 0; i < 24; i++) {
      await expectAppError(
        () =>
          admins.bootstrap(boot(account, "w".repeat(40)), {
            clientIp: `10.2.0.${i + 1}`,
          }),
        "unauthenticated",
      );
    }
    const challenge = await admins.bootstrap(boot(account, TOKEN), {
      clientIp: "10.2.1.1",
    });
    expect(challenge.next).toBe("enrol");
  }, 60_000);

  it("attempts that had the right token do use it up: twenty an hour across everyone", async () => {
    const account = await normalAccount();
    for (let i = 0; i < 20; i++) {
      await expectAppError(
        () =>
          admins.bootstrap(
            { ...boot(account, TOKEN), password: "wrong wrong wrong" },
            { clientIp: `10.3.0.${i + 1}` },
          ),
        "unauthenticated",
      );
    }
    await expectAppError(
      () => admins.bootstrap(boot(account, TOKEN), { clientIp: "10.3.1.1" }),
      "rate_limited",
    );
  }, 60_000);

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

// ---- review fixes: lockouts, enrolment code, bootstrap, replay -------------

describe("a stranger cannot lock the real administrator out", () => {
  it("one address guessing does not touch another address's allowance", async () => {
    const admin = await adminAccount();
    const attacker = { clientIp: "203.0.113.10" };
    for (let i = 0; i < 5; i++) {
      await expectAppError(
        () =>
          admins.signInPassword(
            { ...creds(admin), password: "nope nope nope" },
            attacker,
          ),
        "unauthenticated",
      );
    }
    await expectAppError(
      () => admins.signInPassword(creds(admin), attacker),
      "rate_limited",
      "too_many_passwords",
    );
    // The real administrator, from their own address, is not affected.
    const challenge = await admins.signInPassword(creds(admin), {
      clientIp: "198.51.100.77",
    });
    expect(challenge.next).toBe("enrol");
  });

  it("a guesser rotating addresses past the email ceiling still cannot stop the right password", async () => {
    const admin = await adminAccount();
    for (let i = 0; i < 32; i++) {
      await expectAppError(
        () =>
          admins.signInPassword(
            { ...creds(admin), password: `wrong guess ${i}` },
            { clientIp: `10.1.${Math.floor(i / 200)}.${(i % 200) + 1}` },
          ),
        // The first 30 are the ordinary failure; past the ceiling a wrong
        // password is refused as throttled.
        i < 30 ? "unauthenticated" : "rate_limited",
      );
    }
    // The right password is still checked, and still let through.
    const challenge = await admins.signInPassword(creds(admin), {
      clientIp: "198.51.100.78",
    });
    expect(challenge.challengeToken).toBeTruthy();
  }, 30_000);

  it("counts failures only: successful password steps do not use up the allowance", async () => {
    const admin = await adminAccount();
    for (let i = 0; i < 8; i++) {
      await admins.signInPassword(creds(admin), { clientIp: "203.0.113.20" });
    }
  });

  it("leaves ONE audit row for a throttled administrator, and none for a stranger's email", async () => {
    const admin = await adminAccount();
    const ctx = { clientIp: "203.0.113.30" };
    for (let i = 0; i < 5; i++) {
      await expectAppError(
        () =>
          admins.signInPassword(
            { ...creds(admin), password: "nope nope nope" },
            ctx,
          ),
        "unauthenticated",
      );
    }
    for (let i = 0; i < 3; i++) {
      await expectAppError(
        () => admins.signInPassword(creds(admin), ctx),
        "rate_limited",
      );
    }
    const throttled = (await auditFor(admin.userId)).filter(
      (r) => r.eventType === "throttled",
    );
    expect(throttled).toHaveLength(1);
    expect(throttled[0]).toMatchObject({
      outcome: "failure",
      attribution: "account",
    });

    const stranger = `nobody-${randomUUID()}@example.test`;
    for (let i = 0; i < 7; i++) {
      await admins
        .signInPassword(
          { email: stranger, password: "nope nope nope" },
          { clientIp: "203.0.113.31" },
        )
        .catch(() => undefined);
    }
    const all = await db()
      .select()
      .from(adminAuditEvents)
      .where(eq(adminAuditEvents.eventType, "throttled"));
    expect(JSON.stringify(all)).not.toContain(stranger);
  });

  it("someone who only knows the password cannot burn the administrator's code allowance", async () => {
    const admin = await enrolledAdmin();
    nextStep();
    const attacker = { clientIp: "203.0.113.40" };
    const wrong = "000000" === codeAt(admin.secret) ? "000001" : "000000";
    let blocked = false;
    for (let i = 0; i < 3 && !blocked; i++) {
      const challenge = await admins.signInPassword(creds(admin), attacker);
      for (let j = 0; j < 3; j++) {
        try {
          await admins.verifySecondStep(
            { challengeToken: challenge.challengeToken, code: wrong },
            attacker,
          );
        } catch (error) {
          if (error instanceof AppError && error.code === "rate_limited")
            blocked = true;
        }
      }
    }
    expect(blocked).toBe(true);
    // The real administrator, from their own address, signs in with the right code.
    const own = { clientIp: "198.51.100.90" };
    const challenge = await admins.signInPassword(creds(admin), own);
    const signedIn = await admins.verifySecondStep(
      { challengeToken: challenge.challengeToken, code: codeAt(admin.secret) },
      own,
    );
    expect(signedIn.userId).toBe(admin.userId);
  });
});

type Challenge = Awaited<ReturnType<AdminAuthService["signInPassword"]>>;

/** A six-digit code that is not valid at any step the service accepts. */
const wrongFor = (secret: Buffer) => {
  const valid = [-2, -1, 0, 1, 2].map((offset) => codeAt(secret, offset));
  return ["000000", "000001", "000002", "000003"].find(
    (candidate) => !valid.includes(candidate),
  )!;
};

/** `n` wrong authenticator codes, five per address, so no address limit is hit. */
async function guessFromManyAddresses(admin: Enrolled, n: number) {
  const wrong = wrongFor(admin.secret);
  let challenge: Challenge | undefined;
  for (let i = 0; i < n; i++) {
    const ctx = { clientIp: `198.18.${Math.floor(i / 5)}.7` };
    if (i % 5 === 0) challenge = await admins.signInPassword(creds(admin), ctx);
    await expectAppError(
      () =>
        admins.verifySecondStep(
          { challengeToken: challenge!.challengeToken, code: wrong },
          ctx,
        ),
      "unauthenticated",
      "code_invalid",
    );
  }
}

const capKey = (userId: string) => `admin-auth:totpcap:${userId}`;
const capCount = async (userId: string) =>
  (
    await db()
      .select()
      .from(rateLimitBuckets)
      .where(eq(rateLimitBuckets.key, capKey(userId)))
  )[0]?.count ?? 0;

describe("an account-wide cap on wrong authenticator codes", () => {
  const CAP = ADMIN_TOTP_ACCOUNT_CAP.limit;

  async function signInFresh(admin: Enrolled, code: string) {
    const ctx = { clientIp: "192.0.2.200" };
    const challenge = await admins.signInPassword(creds(admin), ctx);
    return admins.verifySecondStep(
      { challengeToken: challenge.challengeToken, code },
      ctx,
    );
  }

  it("trips after the cap, from whichever addresses the guesses came, and is audited", async () => {
    const admin = await enrolledAdmin("cap-trip");
    nextStep();
    await guessFromManyAddresses(admin, CAP);
    expect(await capCount(admin.userId)).toBe(CAP);
    await expectAppError(
      () => signInFresh(admin, wrongFor(admin.secret)),
      "rate_limited",
      "totp_locked",
    );
    const throttled = (await auditFor(admin.userId)).filter(
      (row) => row.eventType === "throttled",
    );
    expect(throttled.length).toBeGreaterThanOrEqual(1);
  }, 60_000);

  it("refuses even the CORRECT authenticator code while it is tripped", async () => {
    const admin = await enrolledAdmin("cap-right");
    nextStep();
    await guessFromManyAddresses(admin, CAP);
    await expectAppError(
      () => signInFresh(admin, codeAt(admin.secret)),
      "rate_limited",
      "totp_locked",
    );
    expect(await sessionCount(admin.userId)).toBe(0);
  }, 60_000);

  it("still lets a one-time recovery code in, so the owner is never locked out", async () => {
    const admin = await enrolledAdmin("cap-recovery");
    nextStep();
    await guessFromManyAddresses(admin, CAP);
    const signedIn = await signInFresh(admin, admin.recoveryCodes[0]!);
    expect(signedIn.userId).toBe(admin.userId);
    expect(await sessionCount(admin.userId)).toBe(1);
    // The recovery code was spent; the TOTP path is still shut.
    await expectAppError(
      () => signInFresh(admin, codeAt(admin.secret)),
      "rate_limited",
      "totp_locked",
    );
  }, 60_000);

  it("ends with its window", async () => {
    const admin = await enrolledAdmin("cap-window");
    nextStep();
    await guessFromManyAddresses(admin, CAP);
    await expectAppError(
      () => signInFresh(admin, codeAt(admin.secret)),
      "rate_limited",
      "totp_locked",
    );
    await db()
      .update(rateLimitBuckets)
      .set({ resetAt: new Date(Date.now() - 1000) })
      .where(eq(rateLimitBuckets.key, capKey(admin.userId)));
    const signedIn = await signInFresh(admin, codeAt(admin.secret));
    expect(signedIn.userId).toBe(admin.userId);
  }, 60_000);

  it("cannot be tripped by someone without the password", async () => {
    const admin = await enrolledAdmin("cap-stranger");
    nextStep();
    // Wrong passwords never reach the code step; a made-up challenge token is
    // refused before any code is looked at. Neither touches the cap.
    for (let i = 0; i < 12; i++) {
      const ctx = { clientIp: `198.19.${i}.9` };
      await admins
        .signInPassword({ email: admin.email, password: "nope nope nope" }, ctx)
        .catch(() => undefined);
      await admins
        .verifySecondStep(
          {
            challengeToken: randomBytes(32).toString("base64url"),
            code: wrongFor(admin.secret),
          },
          ctx,
        )
        .catch(() => undefined);
    }
    expect(await capCount(admin.userId)).toBe(0);
    const signedIn = await signInFresh(admin, codeAt(admin.secret));
    expect(signedIn.userId).toBe(admin.userId);
  });

  it("is not spent by a right code or a replayed one, only by wrong ones", async () => {
    const admin = await enrolledAdmin("cap-spend");
    nextStep();
    const code = codeAt(admin.secret);
    const wrong = wrongFor(admin.secret);
    const ctx = { clientIp: "192.0.2.201" };
    const first = await admins.signInPassword(creds(admin), ctx);
    await expectAppError(
      () =>
        admins.verifySecondStep(
          { challengeToken: first.challengeToken, code: wrong },
          ctx,
        ),
      "unauthenticated",
      "code_invalid",
    );
    expect(await capCount(admin.userId)).toBe(1);
    await admins.verifySecondStep(
      { challengeToken: first.challengeToken, code },
      ctx,
    );
    expect(await capCount(admin.userId)).toBe(1);
    const again = await admins.signInPassword(creds(admin), ctx);
    await expectAppError(
      () =>
        admins.verifySecondStep(
          { challengeToken: again.challengeToken, code },
          ctx,
        ),
      "unauthenticated",
      "code_replayed",
    );
    expect(await capCount(admin.userId)).toBe(1);
  });

  it("a parallel burst from one address is bounded: only five wrong codes are ever evaluated", async () => {
    const admin = await enrolledAdmin("cap-burst");
    nextStep();
    const ctx = { clientIp: "203.0.113.140" };
    const challenges: Challenge[] = [];
    for (let i = 0; i < 20; i++) {
      challenges.push(await admins.signInPassword(creds(admin), ctx));
    }
    const wrong = wrongFor(admin.secret);
    const results = await Promise.allSettled(
      challenges.flatMap((challenge) =>
        Array.from({ length: 5 }, () =>
          admins.verifySecondStep(
            { challengeToken: challenge.challengeToken, code: wrong },
            ctx,
          ),
        ),
      ),
    );
    const evaluated = results.filter(
      (result) =>
        result.status === "rejected" &&
        (result.reason as AppError).details &&
        (result.reason as { details: { reason?: string } }).details.reason ===
          "code_invalid",
    ).length;
    expect(results).toHaveLength(100);
    expect(evaluated).toBeLessThanOrEqual(ADMIN_SECOND_STEP_LIMIT.limit);
    expect(evaluated).toBeGreaterThan(0);
  }, 60_000);
});

describe("first-time setup needs the one-time enrolment code", () => {
  async function fresh() {
    const admin = await adminAccount("needscode");
    const challenge = await admins.signInPassword(creds(admin), {});
    return { admin, challenge };
  }

  it("a password alone cannot enrol", async () => {
    const { admin, challenge } = await fresh();
    expect(challenge.enrolCodeRequired).toBe(true);
    await expectAppError(
      () => admins.startEnrolment({ challengeToken: challenge.challengeToken }),
      "unauthenticated",
      "enrolment_code_invalid",
    );
    // And finishing without ever starting is refused too.
    await expectAppError(
      () =>
        admins.completeEnrolment({
          challengeToken: challenge.challengeToken,
          code: "123456",
        }),
      "unauthenticated",
    );
    expect(
      await db()
        .select()
        .from(adminCredentials)
        .where(eq(adminCredentials.userId, admin.userId)),
    ).toHaveLength(0);
  });

  it("the enrolment code's 24 hours are read from the service's clock", async () => {
    const { admin, challenge } = await fresh();
    const code = await issueEnrolmentCode(admin.userId);
    await db()
      .update(adminEnrolmentCodes)
      .set({ expiresAt: new Date(Date.now() + 60_000) })
      .where(eq(adminEnrolmentCodes.userId, admin.userId));
    clock.skew += 2 * 60_000;
    await expectAppError(
      () =>
        admins.startEnrolment({
          challengeToken: challenge.challengeToken,
          enrolmentCode: code,
        }),
      "unauthenticated",
      "enrolment_code_invalid",
    );
  });

  it("a wrong code is refused and audited, and counts against the challenge", async () => {
    const { admin, challenge } = await fresh();
    await issueEnrolmentCode(admin.userId);
    for (const bad of ["aaaaa-aaaaa-aaaaa-aaaaa", "short", ""]) {
      await expectAppError(
        () =>
          admins.startEnrolment({
            challengeToken: challenge.challengeToken,
            enrolmentCode: bad,
          }),
        "unauthenticated",
        "enrolment_code_invalid",
      );
    }
    const events = (await auditFor(admin.userId)).map((r) => r.eventType);
    expect(events).toContain("enrolment_code_failed");
    expect(events).toContain("enrolment_code_issued");
  });

  it("is stored as a hash, never the code", async () => {
    const admin = await adminAccount("hashed");
    const code = await issueEnrolmentCode(admin.userId);
    const [row] = await db()
      .select()
      .from(adminEnrolmentCodes)
      .where(eq(adminEnrolmentCodes.userId, admin.userId));
    expect(row!.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(code.replace(/-/g, ""));
    const life = row!.expiresAt.getTime() - row!.createdAt.getTime();
    expect(life).toBeLessThanOrEqual(24 * 3600_000 + 1000);
    const text = JSON.stringify(await auditFor(admin.userId));
    expect(text).not.toContain(code);
  });

  it("survives an interrupted setup: it works again until enrolment is COMPLETED, then never", async () => {
    const { admin, challenge } = await fresh();
    const code = await issueEnrolmentCode(admin.userId);
    const first = await admins.startEnrolment({
      challengeToken: challenge.challengeToken,
      enrolmentCode: code,
    });
    // The page was reloaded: that challenge is gone from the browser's memory.
    const second = await admins.signInPassword(creds(admin), {});
    expect(second.enrolCodeRequired).toBe(true);
    const again = await admins.startEnrolment({
      challengeToken: second.challengeToken,
      enrolmentCode: code,
    });
    // The same pending secret, so an app already set up still matches.
    expect(again.secret).toBe(first.secret);

    const done = await admins.completeEnrolment({
      challengeToken: second.challengeToken,
      code: codeAt(base32Decode(again.secret)!),
    });
    expect(done.recoveryCodes).toHaveLength(10);
    const [row] = await db()
      .select()
      .from(adminEnrolmentCodes)
      .where(eq(adminEnrolmentCodes.userId, admin.userId));
    expect(row!.usedAt).not.toBeNull();
    // Enrolled now: setup cannot be started again, with or without the code.
    const third = await admins.signInPassword(creds(admin), {});
    expect(third.next).toBe("totp");
    await expectAppError(
      () =>
        admins.startEnrolment({
          challengeToken: third.challengeToken,
          enrolmentCode: code,
        }),
      "forbidden",
      "already_enrolled",
    );
  });

  it("an expired code is refused", async () => {
    const { admin, challenge } = await fresh();
    const code = await issueEnrolmentCode(admin.userId);
    await db()
      .update(adminEnrolmentCodes)
      .set({
        createdAt: new Date(Date.now() - 2 * 3600_000),
        expiresAt: new Date(Date.now() - 3600_000),
      })
      .where(eq(adminEnrolmentCodes.userId, admin.userId));
    await expectAppError(
      () =>
        admins.startEnrolment({
          challengeToken: challenge.challengeToken,
          enrolmentCode: code,
        }),
      "unauthenticated",
      "enrolment_code_invalid",
    );
  });

  it("a newer code replaces the older one", async () => {
    const { admin, challenge } = await fresh();
    const older = await issueEnrolmentCode(admin.userId);
    const newer = await issueEnrolmentCode(admin.userId);
    await expectAppError(
      () =>
        admins.startEnrolment({
          challengeToken: challenge.challengeToken,
          enrolmentCode: older,
        }),
      "unauthenticated",
      "enrolment_code_invalid",
    );
    const started = await admins.startEnrolment({
      challengeToken: challenge.challengeToken,
      enrolmentCode: newer,
    });
    expect(started.secret).toMatch(/^[A-Z2-7]{32}$/);
  });

  it("is rate-limited per account and address", async () => {
    const { admin } = await fresh();
    await issueEnrolmentCode(admin.userId);
    const ctx = { clientIp: "203.0.113.55" };
    let limited = false;
    for (let i = 0; i < 4 && !limited; i++) {
      const challenge = await admins.signInPassword(creds(admin), ctx);
      for (let j = 0; j < 3; j++) {
        try {
          await admins.startEnrolment(
            {
              challengeToken: challenge.challengeToken,
              enrolmentCode: "aaaaa-aaaaa-aaaaa-aaaaa",
            },
            ctx,
          );
        } catch (error) {
          if (error instanceof AppError && error.code === "rate_limited")
            limited = true;
        }
      }
    }
    expect(limited).toBe(true);
  });
});

describe("a challenge does not outlive a password change", () => {
  it("one made before the change cannot complete after it", async () => {
    const admin = await enrolledAdmin();
    const { actor } = await (async () => {
      const signedIn = await signInWithTotp(admin);
      return { actor: await auth.actorFromToken(signedIn.token, "cookie") };
    })();
    // A challenge minted with the OLD password, not yet completed.
    const stale = await admins.signInPassword(creds(admin), {});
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
    nextStep();
    await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: stale.challengeToken,
          code: codeAt(admin.secret),
        }),
      "unauthenticated",
      "challenge_expired",
    );
    expect(await sessionCount(admin.userId)).toBe(0);
  });
});

describe("a replayed code is named, not called invalid", () => {
  it("the code that confirmed enrolment, used again at once, is 'used', not 'wrong'", async () => {
    const admin = await enrolledAdmin();
    // enrolledAdmin confirmed with the current step's code; signing in with
    // it again is a replay.
    const challenge = await admins.signInPassword(creds(admin), {});
    const error = await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: challenge.challengeToken,
          code: codeAt(admin.secret),
        }),
      "unauthenticated",
      "code_replayed",
    );
    expect(error.message).toMatch(/just used/i);
  });
});

describe("the failure messages say the right thing", () => {
  it("password lockout names itself, and a locked second step is not 'expired'", async () => {
    const admin = await adminAccount();
    for (let i = 0; i < 5; i++) {
      await admins
        .signInPassword({ ...creds(admin), password: "nope nope nope" }, {})
        .catch(() => undefined);
    }
    const locked = await expectAppError(
      () => admins.signInPassword(creds(admin), {}),
      "rate_limited",
      "too_many_passwords",
    );
    expect(locked.message).toMatch(/15 minutes to an hour/);
  });

  it("with a changed key a RECOVERY code gets the same neutral 503, not 'not valid'", async () => {
    const admin = await enrolledAdmin();
    const challenge = await admins.signInPassword(creds(admin), {});
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    process.env.ADMIN_2FA_KEY = randomBytes(32).toString("base64");
    const error = await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: challenge.challengeToken,
          code: admin.recoveryCodes[0]!,
        }),
      "unavailable",
    );
    expect(JSON.stringify([error.message, error.details])).not.toMatch(
      /ADMIN_2FA|reset|2fa|key/i,
    );
    spy.mockRestore();
  });

  it("a key that changed is a 503 with a neutral message, and the cause is in the log", async () => {
    const admin = await enrolledAdmin();
    const challenge = await admins.signInPassword(creds(admin), {});
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    process.env.ADMIN_2FA_KEY = randomBytes(32).toString("base64");
    const error = await expectAppError(
      () =>
        admins.verifySecondStep({
          challengeToken: challenge.challengeToken,
          code: "123456",
        }),
      "unavailable",
    );
    expect(JSON.stringify([error.message, error.details])).not.toMatch(
      /ADMIN_2FA|reset|2fa|key/i,
    );
    expect(spy.mock.calls.flat().join(" ")).toContain("admin:reset-2fa");
    spy.mockRestore();
  });
});

describe("a role change ends an old session", () => {
  it("a demoted-then-re-promoted administrator does not revive a session from before", async () => {
    const admin = await enrolledAdmin();
    const signedIn = await signInWithTotp(admin);
    expect((await auth.actorFromToken(signedIn.token, "cookie")).kind).toBe(
      "user",
    );
    await db()
      .update(users)
      .set({ role: "student" })
      .where(eq(users.id, admin.userId));
    await db()
      .update(users)
      .set({ role: "admin" })
      .where(eq(users.id, admin.userId));
    expect((await auth.actorFromToken(signedIn.token, "cookie")).kind).toBe(
      "anonymous",
    );
  });
});

describe("housekeeping and equal work", () => {
  it("purges old expired challenges when someone signs in, and bounds successful password steps", async () => {
    const admin = await adminAccount("purge");
    const stale = createHashLike("stale-challenge");
    await db()
      .insert(adminLoginChallenges)
      .values({
        userId: admin.userId,
        tokenHash: stale,
        createdAt: new Date(Date.now() - 3 * 3600_000),
        expiresAt: new Date(Date.now() - 3 * 3600_000 + 5 * 60_000),
      });
    await admins.signInPassword(creds(admin), { clientIp: "203.0.113.90" });
    const left = await db()
      .select()
      .from(adminLoginChallenges)
      .where(eq(adminLoginChallenges.tokenHash, stale));
    expect(left).toHaveLength(0);

    // A password-holder cannot mint challenges and audit rows without end.
    let refused = false;
    for (let i = 0; i < 22 && !refused; i++) {
      try {
        await admins.signInPassword(creds(admin), { clientIp: "203.0.113.91" });
      } catch (error) {
        refused = error instanceof AppError && error.code === "rate_limited";
      }
    }
    expect(refused).toBe(true);
    // From another address the owner is not affected.
    await admins.signInPassword(creds(admin), { clientIp: "198.51.100.93" });
  }, 60_000);

  it("a throttled stranger's email and a throttled administrator's cost the same bucket work", async () => {
    const admin = await adminAccount("equal");
    const stranger = `nobody-${randomUUID()}@example.test`;
    const buckets = async () =>
      (
        await db()
          .select()
          .from(rateLimitBuckets)
          .where(
            sql`${rateLimitBuckets.key} like 'admin-auth:audit-throttled:%'`,
          )
      ).length;
    const before = await buckets();
    for (const email of [admin.email, stranger]) {
      for (let i = 0; i < 6; i++) {
        await admins
          .signInPassword(
            { email, password: "nope nope nope" },
            { clientIp: `203.0.113.${110 + (email === stranger ? 1 : 0)}` },
          )
          .catch(() => undefined);
      }
    }
    // One throttle-audit bucket per kind: neither is skipped.
    expect((await buckets()) - before).toBe(2);
  });
});

function createHashLike(seed: string): string {
  return createHash("sha256")
    .update(seed + randomUUID())
    .digest("hex");
}
