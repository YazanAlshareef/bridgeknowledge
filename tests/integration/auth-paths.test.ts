import { randomUUID } from "node:crypto";

import { and, eq, isNull } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hashPassword } from "@/server/auth/password";
import { db } from "@/server/db/client";
import {
  agentProfiles,
  sessions,
  userCredentials,
  users,
} from "@/server/db/schema";
import { AppError } from "@/server/errors";
import {
  AuthService,
  resetSignInThrottle,
} from "@/server/services/auth.service";

/**
 * Every door that can start a session, and who each of them refuses (D-0052):
 * the registration form and API, the cookie sign-in, and the bearer-token
 * sign-in. An administrator gets no session from any of them, and an agency
 * account (paused) gets none from the sign-ins.
 */

// The routes set cookies through next/headers, which only exists inside Next.
const cookieStore = {
  get: vi.fn(() => undefined),
  set: vi.fn(),
  delete: vi.fn(),
};
vi.mock("next/headers", () => ({
  cookies: async () => cookieStore,
  headers: async () => new Headers(),
}));

const PASSWORD = "a long enough password";
const auth = new AuthService();
const created: string[] = [];

beforeEach(async () => {
  cookieStore.set.mockClear();
  await resetSignInThrottle();
});

afterEach(async () => {
  for (const id of created.splice(0)) {
    await db().delete(users).where(eq(users.id, id));
  }
});

/** A user row of any role, with a password, bypassing registration. */
async function accountWithRole(role: "admin" | "agent" | "student") {
  const id = randomUUID();
  const email = `bk-paths-${role}-${id}@example.test`;
  await db().insert(users).values({ id, email, role, status: "active" });
  await db()
    .insert(userCredentials)
    .values({ userId: id, passwordHash: await hashPassword(PASSWORD) });
  if (role === "agent") {
    await db().insert(agentProfiles).values({ userId: id, fullName: "Agency" });
  }
  created.push(id);
  return { id, email };
}

const liveSessions = async (userId: string) =>
  (
    await db()
      .select()
      .from(sessions)
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
  ).length;

function post(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function bodyOf(response: Response) {
  return (await response.json()) as {
    data?: Record<string, unknown>;
    error?: { code: string; message: string; details?: { reason?: string } };
  };
}

describe("registration", () => {
  for (const role of ["agent", "admin"]) {
    it(`refuses role "${role}" in the service and creates nothing`, async () => {
      const email = `bk-paths-reg-${role}-${randomUUID()}@example.test`;
      await expect(
        auth.register({
          email,
          password: PASSWORD,
          role,
          firstName: "No",
          lastName: "Way",
        }),
      ).rejects.toMatchObject({ code: "validation_failed" });
      expect(
        await db().select().from(users).where(eq(users.email, email)),
      ).toHaveLength(0);
    });

    it(`refuses role "${role}" at /api/v1/auth/register with a 422, no cookie and no row`, async () => {
      const { POST } = await import("@/app/api/v1/auth/register/route");
      const email = `bk-paths-route-${role}-${randomUUID()}@example.test`;
      const response = await POST(
        post("/api/v1/auth/register", {
          email,
          password: PASSWORD,
          role,
          firstName: "No",
          lastName: "Way",
          acceptTerms: true,
        }),
      );
      expect(response.status).toBe(422);
      expect(cookieStore.set).not.toHaveBeenCalled();
      expect(
        await db().select().from(users).where(eq(users.email, email)),
      ).toHaveLength(0);
    });
  }

  it("still registers the three public roles", async () => {
    for (const role of ["student", "parent"] as const) {
      const session = await auth.register({
        email: `bk-paths-ok-${role}-${randomUUID()}@example.test`,
        password: PASSWORD,
        role,
        firstName: "Fine",
        lastName: "Person",
      });
      created.push(session.userId);
      expect(session.role).toBe(role);
    }
  });
});

describe("an administrator's correct password at the public doors", () => {
  it("is refused by the cookie sign-in route: 403, a pointer, no cookie, no session", async () => {
    const admin = await accountWithRole("admin");
    const { POST } = await import("@/app/api/v1/auth/login/route");
    const response = await POST(
      post("/api/v1/auth/login", { email: admin.email, password: PASSWORD }),
    );
    const body = await bodyOf(response);
    expect(response.status).toBe(403);
    expect(body.error?.details?.reason).toBe("use_admin_sign_in");
    expect(body.error?.message).toContain("/admin/login");
    expect(cookieStore.set).not.toHaveBeenCalled();
    expect(await liveSessions(admin.id)).toBe(0);
  });

  it("is refused by the bearer-token route: 403, no token in the body, no session", async () => {
    const admin = await accountWithRole("admin");
    const { POST } = await import("@/app/api/v1/auth/token/route");
    const response = await POST(
      post("/api/v1/auth/token", { email: admin.email, password: PASSWORD }),
    );
    const body = await bodyOf(response);
    expect(response.status).toBe(403);
    expect(body.error?.details?.reason).toBe("use_admin_sign_in");
    expect(JSON.stringify(body)).not.toMatch(/"token"|Bearer/);
    expect(await liveSessions(admin.id)).toBe(0);
  });

  it("is the ordinary failure for a wrong password", async () => {
    const admin = await accountWithRole("admin");
    const { POST } = await import("@/app/api/v1/auth/token/route");
    const response = await POST(
      post("/api/v1/auth/token", {
        email: admin.email,
        password: "definitely not it",
      }),
    );
    expect(response.status).toBe(401);
    expect((await bodyOf(response)).error?.code).toBe("unauthenticated");
  });

  it("still signs a student in at the token route", async () => {
    const student = await accountWithRole("student");
    const { POST } = await import("@/app/api/v1/auth/token/route");
    const response = await POST(
      post("/api/v1/auth/token", { email: student.email, password: PASSWORD }),
    );
    expect(response.status).toBe(200);
    expect(typeof (await bodyOf(response)).data?.token).toBe("string");
  });
});

describe("paused agency accounts", () => {
  it("are refused at sign-in with a plain, translatable reason - after a correct password only", async () => {
    const agency = await accountWithRole("agent");

    const refused = await auth
      .signIn({ email: agency.email, password: PASSWORD })
      .catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(AppError);
    expect((refused as AppError).code).toBe("forbidden");
    expect((refused as AppError).message).toMatch(/paused/i);
    expect(((refused as AppError).details as { reason: string }).reason).toBe(
      "agency_paused",
    );
    expect(await liveSessions(agency.id)).toBe(0);

    // A wrong password is still the ordinary failure: nothing is disclosed.
    await expect(
      auth.signIn({ email: agency.email, password: "not the password" }),
    ).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("are refused at both HTTP sign-ins", async () => {
    const agency = await accountWithRole("agent");
    const { POST: token } = await import("@/app/api/v1/auth/token/route");
    const { POST: login } = await import("@/app/api/v1/auth/login/route");
    for (const handler of [token, login]) {
      const response = await handler(
        post("/api/v1/auth/x", { email: agency.email, password: PASSWORD }),
      );
      expect(response.status).toBe(403);
      expect((await bodyOf(response)).error?.details?.reason).toBe(
        "agency_paused",
      );
    }
    expect(await liveSessions(agency.id)).toBe(0);
  });

  it("keep every row; an open session stops resolving but is not revoked", async () => {
    const agency = await accountWithRole("agent");
    // A session the account already held when agency sign-in was paused.
    const { insertSession } = await import("@/server/auth/session-store");
    const held = await insertSession(db(), {
      userId: agency.id,
      ttlMs: 60 * 60 * 1000,
    });

    expect((await auth.actorFromToken(held.token)).kind).toBe("anonymous");

    const [user] = await db()
      .select()
      .from(users)
      .where(eq(users.id, agency.id));
    expect(user?.role).toBe("agent");
    expect(
      await db()
        .select()
        .from(agentProfiles)
        .where(eq(agentProfiles.userId, agency.id)),
    ).toHaveLength(1);
    // Nothing was revoked: switching agency sign-in back on restores it.
    expect(await liveSessions(agency.id)).toBe(1);
  });

  it("come back when the one switch is turned on", async () => {
    vi.resetModules();
    vi.doMock("@/server/domain/agency-access", () => ({
      AGENCY_SIGN_IN_ENABLED: true,
    }));
    try {
      const fresh = await import("@/server/services/auth.service");
      const service = new fresh.AuthService();
      const agency = await accountWithRole("agent");

      const signedIn = await service.signIn({
        email: agency.email,
        password: PASSWORD,
      });
      expect(signedIn.role).toBe("agent");
      expect((await service.actorFromToken(signedIn.token)).kind).toBe("user");

      const registered = await service.register({
        email: `bk-paths-back-${randomUUID()}@example.test`,
        password: PASSWORD,
        role: "agent",
        firstName: "Back",
        lastName: "Again",
      });
      created.push(registered.userId);
      expect(registered.role).toBe("agent");
    } finally {
      vi.doUnmock("@/server/domain/agency-access");
      vi.resetModules();
    }
  });
});
