import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { insertSession } from "@/server/auth/session-store";
import { db } from "@/server/db/client";
import { sessions, users } from "@/server/db/schema";
import { AuthService } from "@/server/services/auth.service";

/**
 * An administrator's session lives in an httpOnly cookie and nowhere else
 * (D-0052: "there is no bearer-token equivalent"). The same token sent as
 * `Authorization: Bearer` must not resolve to an administrator (review
 * finding 7); an ordinary user's bearer token still works for a native app.
 */
const auth = new AuthService();
const created: string[] = [];

async function accountWithSession(role: "admin" | "student") {
  const id = randomUUID();
  await db()
    .insert(users)
    .values({
      id,
      email: `carrier-${id}@example.test`,
      role,
      status: "active",
    });
  created.push(id);
  const { token } = await insertSession(db(), {
    userId: id,
    ttlMs: 60 * 60 * 1000,
    // Only the administrator flow sets this.
    ...(role === "admin" ? { twoFactorAt: new Date() } : {}),
  });
  return { id, token };
}

afterAll(async () => {
  if (created.length === 0) return;
  await db().delete(sessions).where(inArray(sessions.userId, created));
  await db().delete(users).where(inArray(users.id, created));
});

describe("session carriers", () => {
  it("an administrator session resolves from the cookie, never from a bearer header", async () => {
    const admin = await accountWithSession("admin");

    const viaCookie = await auth.actorFromCarriers({ cookie: admin.token });
    expect(viaCookie).toMatchObject({ kind: "user", role: "admin" });

    const viaBearer = await auth.actorFromCarriers({ bearer: admin.token });
    expect(viaBearer.kind).toBe("anonymous");

    // A stale cookie does not make the bearer token count.
    const both = await auth.actorFromCarriers({
      cookie: "stale-cookie",
      bearer: admin.token,
    });
    expect(both.kind).toBe("anonymous");
  });

  it("an ordinary user's bearer token still works for a native app, and a stale cookie does not hide it", async () => {
    const student = await accountWithSession("student");
    expect(
      await auth.actorFromCarriers({ bearer: student.token }),
    ).toMatchObject({ kind: "user", role: "student", userId: student.id });
    expect(
      await auth.actorFromCarriers({
        cookie: "stale-cookie",
        bearer: student.token,
      }),
    ).toMatchObject({ kind: "user", userId: student.id });
  });

  it("the /api/v1/auth/me route applies the same rule", async () => {
    const admin = await accountWithSession("admin");
    const { GET } = await import("@/app/api/v1/auth/me/route");
    const ask = async (headers: Record<string, string>) =>
      (
        await (
          await GET(new Request("http://localhost/api/v1/auth/me", { headers }))
        ).json()
      ).data.actor as { kind: string };

    expect((await ask({ authorization: `Bearer ${admin.token}` })).kind).toBe(
      "anonymous",
    );
    expect(
      (await ask({ cookie: `bk_session=${encodeURIComponent(admin.token)}` }))
        .kind,
    ).toBe("user");
    // Sanity: the row is still live; only the carrier decided.
    const [row] = await db()
      .select()
      .from(sessions)
      .where(eq(sessions.userId, admin.id));
    expect(row?.revokedAt).toBeNull();
  });
});
