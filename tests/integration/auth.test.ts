import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import { schools, sessions, userCredentials, users } from "@/server/db/schema";
import { AppError } from "@/server/errors";
import {
  AuthService,
  resetSignInThrottle,
} from "@/server/services/auth.service";

/**
 * Registration, sign-in and session resolution.
 *
 * The assertions here are mostly about what the system REFUSES to do, because
 * that is where authentication goes wrong: an enumeration oracle, a session
 * that outlives a suspension, a password that reaches the database.
 */

const auth = new AuthService();

/** Unique per run, so a failed run never collides with the next. */
function emailFor(label: string): string {
  return `bk-auth-${label}-${randomUUID()}@example.test`;
}

const created: string[] = [];

async function register(email: string, password = "a long enough password") {
  const session = await auth.register({
    email,
    password,
    role: "student",
    firstName: "Test",
    lastName: "Student",
  });
  created.push(session.userId);
  return session;
}

beforeEach(() => resetSignInThrottle());

afterEach(async () => {
  for (const id of created.splice(0)) {
    await db().delete(users).where(eq(users.id, id));
  }
});

describe("registration", () => {
  it("creates an account and signs it in", async () => {
    const session = await register(emailFor("basic"));

    expect(session.token).toBeTruthy();
    expect(session.role).toBe("student");
    expect(session.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("never stores the password", async () => {
    const password = "a memorable long passphrase";
    const session = await register(emailFor("nostore"), password);

    const [row] = await db()
      .select({ hash: userCredentials.passwordHash })
      .from(userCredentials)
      .where(eq(userCredentials.userId, session.userId));

    expect(row.hash).not.toContain(password);
    expect(row.hash.startsWith("scrypt$")).toBe(true);
  });

  it("never stores the session token", async () => {
    // The cookie value is a bearer credential. A dump of `sessions` must not
    // let anyone sign in as anybody.
    const session = await register(emailFor("tokenhash"));

    const rows = await db()
      .select({ tokenHash: sessions.tokenHash })
      .from(sessions)
      .where(eq(sessions.userId, session.userId));

    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(session.token);
    expect(rows[0].tokenHash).toHaveLength(64);
  });

  it("treats email as case-insensitive for uniqueness", async () => {
    const email = emailFor("case");
    await register(email);

    await expect(register(email.toUpperCase())).rejects.toThrow(
      /already exists/i,
    );
  });

  it("refuses a password shorter than the minimum", async () => {
    await expect(register(emailFor("short"), "short")).rejects.toThrow(
      /at least/i,
    );
  });

  it("refuses to self-register an admin", async () => {
    // A self-service endpoint that mints an admin is a self-service endpoint
    // that hands over the platform.
    await expect(
      auth.register({
        email: emailFor("admin"),
        password: "a long enough password",
        role: "admin",
        firstName: "Not",
        lastName: "Allowed",
      }),
    ).rejects.toThrow(AppError);
  });

  it("rejects unknown fields rather than ignoring them", async () => {
    await expect(
      auth.register({
        email: emailFor("strict"),
        password: "a long enough password",
        role: "student",
        firstName: "Test",
        lastName: "Student",
        status: "active",
      }),
    ).rejects.toThrow(/Invalid details/);
  });
});

describe("the account's language", () => {
  it("is returned at sign-in, so it can follow the account", async () => {
    // The route sets the locale cookie from this. Before, the column was
    // written by the language switch and read by nothing.
    const email = emailFor("locale");
    const registered = await auth.register({
      email,
      password: "a long enough password",
      role: "student",
      firstName: "Test",
      lastName: "Student",
      preferredLocale: "ar",
    });
    created.push(registered.userId);
    expect(registered.preferredLocale).toBe("ar");

    const signedIn = await auth.signIn({
      email,
      password: "a long enough password",
    });
    expect(signedIn.preferredLocale).toBe("ar");
  });

  it("defaults to English when none was given", async () => {
    const session = await register(emailFor("locale-default"));
    expect(session.preferredLocale).toBe("en");
  });
});

describe("sign-in", () => {
  it("accepts the right password", async () => {
    const email = emailFor("signin");
    await register(email, "a long enough password");

    const session = await auth.signIn({
      email,
      password: "a long enough password",
    });
    expect(session.token).toBeTruthy();
  });

  it("gives the same error for a wrong password and an unknown account", async () => {
    // Different messages here would turn the login form into an
    // account-enumeration oracle.
    const email = emailFor("oracle");
    await register(email);

    const wrongPassword = await auth
      .signIn({ email, password: "not the password" })
      .catch((error: AppError) => error);
    await resetSignInThrottle();
    const unknownAccount = await auth
      .signIn({ email: emailFor("nobody"), password: "not the password" })
      .catch((error: AppError) => error);

    expect((wrongPassword as AppError).publicMessage).toBe(
      (unknownAccount as AppError).publicMessage,
    );
    expect((wrongPassword as AppError).code).toBe(
      (unknownAccount as AppError).code,
    );
  });

  it("throttles repeated failures", async () => {
    const email = emailFor("throttle");
    await register(email);

    let rateLimited = false;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      try {
        await auth.signIn({ email, password: "wrong password here" });
      } catch (error) {
        if ((error as AppError).code === "rate_limited") {
          rateLimited = true;
          break;
        }
      }
    }

    expect(rateLimited).toBe(true);
  });

  it("keys the limit on email and address, so a stranger cannot lock the owner out", async () => {
    const email = emailFor("lockout");
    await register(email);
    const attacker = "203.0.113.50";
    const owner = "198.51.100.7";

    // The attacker uses up their own allowance...
    let attackerBlocked = false;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      try {
        await auth.signIn(
          { email, password: "wrong password here" },
          { clientIp: attacker },
        );
      } catch (error) {
        if ((error as AppError).code === "rate_limited") {
          attackerBlocked = true;
          break;
        }
      }
    }
    expect(attackerBlocked).toBe(true);

    // ...and the owner, from their own address, still gets in.
    const session = await auth.signIn(
      { email, password: "a long enough password" },
      { clientIp: owner },
    );
    expect(session.userId).toBeTruthy();
  });

  it("refuses a suspended account", async () => {
    const email = emailFor("suspended");
    const session = await register(email);

    await db()
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, session.userId));

    await expect(
      auth.signIn({ email, password: "a long enough password" }),
    ).rejects.toThrow(/incorrect/i);
  });
});

describe("registration bot trap", () => {
  it("refuses a request that filled the hidden field, and creates nothing", async () => {
    const email = emailFor("honeypot");
    await expect(
      auth.register({
        email,
        password: "a long enough password",
        role: "student",
        firstName: "Test",
        lastName: "Bot",
        bkTrap: "https://spam.example",
      }),
    ).rejects.toMatchObject({ code: "validation_failed" });

    const rows = await db()
      .select({ id: users.id })
      .from(users)
      .where(eq(sql`lower(${users.email})`, email));
    expect(rows).toHaveLength(0);
  });

  it("accepts the same request with the field empty or absent", async () => {
    await register(emailFor("honeypot-ok"));
    const session = await auth.register({
      email: emailFor("honeypot-empty"),
      password: "a long enough password",
      role: "student",
      firstName: "Test",
      lastName: "Person",
      bkTrap: "",
    });
    created.push(session.userId);
    expect(session.token).toBeTruthy();
  });
});

describe("actorFromToken", () => {
  it("resolves a live token to that user", async () => {
    const session = await register(emailFor("actor"));
    const actor = await auth.actorFromToken(session.token, "cookie");

    expect(actor.kind).toBe("user");
    if (actor.kind !== "user") throw new Error("unreachable");
    expect(actor.userId).toBe(session.userId);
    expect(actor.role).toBe("student");
    // A student administers no school and guards no other student.
    expect(actor.schoolIds).toEqual([]);
    expect(actor.guardedStudentIds).toEqual([]);
  });

  it("is anonymous for a missing, empty or forged token", async () => {
    for (const token of [undefined, "", "not-a-real-token"]) {
      const actor = await auth.actorFromToken(token, "cookie");
      expect(actor.kind, `token ${JSON.stringify(token)}`).toBe("anonymous");
    }
  });

  it("is anonymous once the session is revoked", async () => {
    const session = await register(emailFor("revoked"));
    await auth.signOut(session.token);

    expect((await auth.actorFromToken(session.token, "cookie")).kind).toBe(
      "anonymous",
    );
  });

  it("is anonymous once the session has expired", async () => {
    const session = await register(emailFor("expired"));

    await db()
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.userId, session.userId));

    expect((await auth.actorFromToken(session.token, "cookie")).kind).toBe(
      "anonymous",
    );
  });

  it("drops access the moment an account is suspended", async () => {
    // Suspension must not wait for outstanding sessions to expire.
    const session = await register(emailFor("suspend-live"));
    expect((await auth.actorFromToken(session.token, "cookie")).kind).toBe(
      "user",
    );

    await db()
      .update(users)
      .set({ status: "suspended" })
      .where(eq(users.id, session.userId));

    expect((await auth.actorFromToken(session.token, "cookie")).kind).toBe(
      "anonymous",
    );
  });

  it("drops access for a soft-deleted account", async () => {
    const session = await register(emailFor("deleted"));

    await db()
      .update(users)
      .set({ deletedAt: new Date() })
      .where(eq(users.id, session.userId));

    expect((await auth.actorFromToken(session.token, "cookie")).kind).toBe(
      "anonymous",
    );
  });
});

describe("signing out", () => {
  it("revokes only the session it was given", async () => {
    const email = emailFor("multi");
    const first = await register(email);
    const second = await auth.signIn({
      email,
      password: "a long enough password",
    });

    await auth.signOut(first.token);

    expect((await auth.actorFromToken(first.token, "cookie")).kind).toBe(
      "anonymous",
    );
    expect((await auth.actorFromToken(second.token, "cookie")).kind).toBe(
      "user",
    );
  });

  it("signs out everywhere when asked", async () => {
    const email = emailFor("everywhere");
    const first = await register(email);
    const second = await auth.signIn({
      email,
      password: "a long enough password",
    });

    await auth.signOutEverywhere(first.userId);

    expect((await auth.actorFromToken(first.token, "cookie")).kind).toBe(
      "anonymous",
    );
    expect((await auth.actorFromToken(second.token, "cookie")).kind).toBe(
      "anonymous",
    );
  });

  it("does not throw on an unknown token", async () => {
    await expect(auth.signOut("never-existed")).resolves.toBeUndefined();
    await expect(auth.signOut(undefined)).resolves.toBeUndefined();
  });
});

describe("account cleanup", () => {
  it("removes credentials and sessions with the user", async () => {
    // Cascades matter here: an orphaned credential row is a password hash
    // with no owner and no reason to exist.
    const session = await register(emailFor("cascade"));
    await db().delete(users).where(eq(users.id, session.userId));
    created.length = 0;

    const [{ count: credentialCount }] = await db()
      .select({ count: sql<number>`count(*)::int` })
      .from(userCredentials)
      .where(eq(userCredentials.userId, session.userId));
    const [{ count: sessionCount }] = await db()
      .select({ count: sql<number>`count(*)::int` })
      .from(sessions)
      .where(eq(sessions.userId, session.userId));

    expect(credentialCount).toBe(0);
    expect(sessionCount).toBe(0);
  });
});

describe("school registration", () => {
  it("records a claim on the chosen school, which grants nothing yet", async () => {
    const [school] = await db()
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.status, "published"))
      .limit(1);

    const email = emailFor("school");
    const session = await auth.register({
      email,
      password: "a long enough password",
      role: "school",
      firstName: "Admissions",
      lastName: "Team",
      schoolId: school.id,
    });
    created.push(session.userId);

    const actor = await auth.actorFromToken(session.token, "cookie");
    expect(actor.kind).toBe("user");
    if (actor.kind !== "user") throw new Error("unreachable");
    // Pending until an administrator approves it (D-0022). Under D-0018 the
    // claim took effect at once, which let any account act as any school.
    expect(actor.schoolIds).toEqual([]);
  });

  it("refuses a school registration with no schoolId", async () => {
    await expect(
      auth.register({
        email: emailFor("school-none"),
        password: "a long enough password",
        role: "school",
        firstName: "Admissions",
        lastName: "Team",
      }),
    ).rejects.toThrow(/school/i);
  });

  it("refuses an unknown or unpublished schoolId", async () => {
    await expect(
      auth.register({
        email: emailFor("school-bad"),
        password: "a long enough password",
        role: "school",
        firstName: "Admissions",
        lastName: "Team",
        schoolId: randomUUID(),
      }),
    ).rejects.toThrow(/school/i);
  });

  it("lets a second account join an already-claimed school", async () => {
    // Real admissions teams have more than one person. The unique index is
    // on (schoolId, userId), not on schoolId alone.
    const [school] = await db()
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.status, "published"))
      .limit(1);

    const first = await auth.register({
      email: emailFor("school-a"),
      password: "a long enough password",
      role: "school",
      firstName: "First",
      lastName: "Staffer",
      schoolId: school.id,
    });
    created.push(first.userId);

    const second = await auth.register({
      email: emailFor("school-b"),
      password: "a long enough password",
      role: "school",
      firstName: "Second",
      lastName: "Staffer",
      schoolId: school.id,
    });
    created.push(second.userId);

    const actor = await auth.actorFromToken(second.token, "cookie");
    if (actor.kind !== "user") throw new Error("unreachable");
    // Pending until an administrator approves it (D-0022). Under D-0018 the
    // claim took effect at once, which let any account act as any school.
    expect(actor.schoolIds).toEqual([]);
  });

  it("does not give a student or parent a schoolId", async () => {
    // schoolId is a school-only field; a strict schema must reject it from
    // any other role rather than silently ignoring it.
    await expect(
      auth.register({
        email: emailFor("student-schoolid"),
        password: "a long enough password",
        role: "student",
        firstName: "Test",
        lastName: "Student",
        schoolId: randomUUID(),
      }),
    ).rejects.toThrow(/Invalid details/);
  });
});

describe("registration trap and timing", () => {
  const base = (email: string) => ({
    email,
    password: "correct-horse-battery-1",
    role: "student",
    firstName: "Test",
    lastName: "Person",
  });

  it("refuses a filled trap submitted too fast", async () => {
    await expect(
      auth.register({
        ...base(emailFor("trap-fast")),
        bkTrap: "filled",
        bkElapsedMs: 300,
      }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("lets a person through whose password manager filled the trap", async () => {
    const session = await auth.register({
      ...base(emailFor("trap-slow")),
      bkTrap: "filled-by-extension",
      bkElapsedMs: 8000,
    });
    created.push(session.userId);
    expect(session.token).toBeTruthy();
  });
});
