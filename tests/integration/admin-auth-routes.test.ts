import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hashPassword } from "@/server/auth/password";
import { db } from "@/server/db/client";
import { userCredentials, users } from "@/server/db/schema";
import { resetAdminThrottle } from "@/server/services/admin-auth.service";

/**
 * What the administrator sign-in ROUTES say when the server is not set up: a
 * plain 503 with no setting name, no command and no hint of the cause. (The
 * cause is in the server log.) Only someone holding the right password sees
 * even that.
 */

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    set: () => undefined,
    delete: () => undefined,
  }),
  headers: async () => new Headers(),
}));

const PASSWORD = "an admin test passphrase";
const created: string[] = [];
const NAMES =
  /ADMIN_2FA|ADMIN_BOOTSTRAP|BOOTSTRAP_TOKEN|SECURITY_LOG|admin:reset|admin:promote|reset command|environment variable/i;

beforeEach(async () => {
  process.env.ADMIN_2FA_KEY = Buffer.from(
    Array.from({ length: 32 }, (_, i) => (i * 41 + 3) % 256),
  ).toString("base64");
  await resetAdminThrottle();
});

afterEach(async () => {
  for (const id of created.splice(0)) {
    await db().delete(users).where(eq(users.id, id));
  }
});

async function admin() {
  const id = randomUUID();
  const email = `bk-routes-${id}@example.test`;
  await db()
    .insert(users)
    .values({ id, email, role: "admin", status: "active" });
  await db()
    .insert(userCredentials)
    .values({ userId: id, passwordHash: await hashPassword(PASSWORD) });
  created.push(id);
  return { id, email };
}

const post = (body: unknown) =>
  new Request("http://localhost/api/v1/admin-auth/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("when the server's admin key is missing", () => {
  it("the right password gets a neutral 503; a wrong one the ordinary 401", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    delete process.env.ADMIN_2FA_KEY;
    const { POST } = await import("@/app/api/v1/admin-auth/login/route");
    const who = await admin();

    const wrong = await POST(
      post({ email: who.email, password: "nope nope nope" }),
    );
    expect(wrong.status).toBe(401);

    const right = await POST(post({ email: who.email, password: PASSWORD }));
    const text = await right.text();
    expect(right.status).toBe(503);
    expect(text).not.toMatch(NAMES);
    expect(JSON.parse(text).error.message).toBe(
      "Administrator sign-in is unavailable. Contact the site owner.",
    );
    // The cause is where the operator looks.
    expect(spy.mock.calls.flat().join(" ")).toContain("ADMIN_2FA_KEY");
    spy.mockRestore();
  });

  it("a challenge made earlier, after the key went missing, is the same neutral 503", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { POST: login } = await import("@/app/api/v1/admin-auth/login/route");
    const { POST: verify } =
      await import("@/app/api/v1/admin-auth/verify/route");
    const who = await admin();
    const made = await login(post({ email: who.email, password: PASSWORD }));
    const token = (await made.json()).data.challengeToken as string;

    delete process.env.ADMIN_2FA_KEY;
    const response = await verify(
      post({ challengeToken: token, code: "123456" }),
    );
    const text = await response.text();
    expect(response.status).toBe(503);
    expect(text).not.toMatch(NAMES);
    spy.mockRestore();
  });
});
