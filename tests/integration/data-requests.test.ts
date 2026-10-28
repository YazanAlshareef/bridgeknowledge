import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { dataRequests, users } from "@/server/db/schema";
import { LEGAL_VERSION } from "@/server/domain/legal";
import { clearAttemptsWithPrefix } from "@/server/security/rate-limit";
import { AuthService } from "@/server/services/auth.service";
import { DataRequestsService } from "@/server/services/data-requests.service";

/**
 * Privacy requests: who can make one, who can see it, what the database
 * refuses, and that accepting the terms leaves a time and a version.
 */

const auth = new AuthService();
const service = new DataRequestsService();
const created: string[] = [];

async function account(role: "student" | "parent" = "student") {
  const session = await auth.register({
    email: `bk-dr-${randomUUID()}@example.test`,
    password: "a long enough password",
    role,
    firstName: "Test",
    lastName: "Person",
    acceptTerms: true,
  });
  created.push(session.userId);
  return {
    id: session.userId,
    token: session.token,
    actor: await auth.actorFromToken(session.token, "cookie"),
  };
}

async function admin() {
  const person = await account();
  await db()
    .update(users)
    .set({ role: "admin" })
    .where(eq(users.id, person.id));
  // An administrator's SESSION is only ever made by the two-step sign-in
  // (D-0052), and a role changed by hand does not turn a password session
  // into one, so the actor is built directly. This suite tests the data
  // requests service, not how an administrator signs in.
  const actor: Actor = {
    kind: "user",
    userId: person.id,
    role: "admin",
    schoolIds: [],
    guardedStudentIds: [],
  };
  return { id: person.id, actor };
}

afterEach(async () => {
  await clearAttemptsWithPrefix("data-request:");
  for (const id of created.splice(0)) {
    await db().delete(dataRequests).where(eq(dataRequests.userId, id));
    await db().delete(users).where(eq(users.id, id));
  }
});

describe("accepting the terms", () => {
  it("records when, and which version", async () => {
    const { id } = await account();
    const [row] = await db()
      .select({ at: users.termsAcceptedAt, version: users.termsVersion })
      .from(users)
      .where(eq(users.id, id));
    expect(row.version).toBe(LEGAL_VERSION);
    expect(row.at).toBeInstanceOf(Date);
  });

  it("stays empty when the client did not send it, and refuses a false", async () => {
    const session = await auth.register({
      email: `bk-dr-${randomUUID()}@example.test`,
      password: "a long enough password",
      role: "student",
      firstName: "No",
      lastName: "Box",
    });
    created.push(session.userId);
    const [row] = await db()
      .select({ at: users.termsAcceptedAt, version: users.termsVersion })
      .from(users)
      .where(eq(users.id, session.userId));
    expect(row).toEqual({ at: null, version: null });

    await expect(
      auth.register({
        email: `bk-dr-${randomUUID()}@example.test`,
        password: "a long enough password",
        role: "student",
        firstName: "No",
        lastName: "Box",
        acceptTerms: false,
      }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("the database refuses a time without a version", async () => {
    const { id } = await account();
    await expect(
      db()
        .update(users)
        .set({ termsAcceptedAt: new Date(), termsVersion: null })
        .where(eq(users.id, id)),
    ).rejects.toThrow();
  });
});

describe("making a request", () => {
  it("records a deletion request for the caller", async () => {
    const { actor, id } = await account();
    const request = await service.create(actor, { type: "deletion" });
    expect(request).toMatchObject({ type: "deletion", status: "open" });

    const mine = await service.listMine(actor);
    expect(mine.map((r) => r.id)).toEqual([request.id]);
    const [row] = await db()
      .select({ userId: dataRequests.userId })
      .from(dataRequests)
      .where(eq(dataRequests.id, request.id));
    expect(row.userId).toBe(id);
  });

  it("allows one open request of each kind, not two of the same", async () => {
    const { actor } = await account();
    await service.create(actor, { type: "export" });
    await service.create(actor, { type: "deletion" });
    await expect(
      service.create(actor, { type: "deletion" }),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("needs a signed-in person and a known type", async () => {
    await expect(
      service.create({ kind: "anonymous" }, { type: "export" }),
    ).rejects.toMatchObject({ code: "unauthenticated" });
    const { actor } = await account();
    await expect(
      service.create(actor, { type: "everything" }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      service.create(actor, { type: "export", userId: randomUUID() }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("never shows one person's requests to another", async () => {
    const first = await account();
    const second = await account("parent");
    await service.create(first.actor, { type: "export" });
    expect(await service.listMine(second.actor)).toEqual([]);
  });
});

describe("answering a request", () => {
  it("is for administrators only", async () => {
    const { actor } = await account();
    const request = await service.create(actor, { type: "export" });
    await expect(service.listOpen(actor)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      service.resolve(actor, request.id, {
        status: "completed",
        resolutionNote: "I did it myself",
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("lets an administrator see it, resolve it once, and shows the person the answer", async () => {
    const person = await account();
    const boss = await admin();
    const request = await service.create(person.actor, { type: "deletion" });

    const open = await service.listOpen(boss.actor);
    expect(open.map((r) => r.id)).toContain(request.id);

    const done = await service.resolve(boss.actor, request.id, {
      status: "completed",
      resolutionNote: "Your details were removed.",
    });
    expect(done.status).toBe("completed");

    // A second answer over the first is refused.
    await expect(
      service.resolve(boss.actor, request.id, {
        status: "declined",
        resolutionNote: "Changed my mind",
      }),
    ).rejects.toMatchObject({ code: "not_found" });

    const [seen] = await service.listMine(person.actor);
    expect(seen.resolutionNote).toBe("Your details were removed.");
    expect((await service.listOpen(boss.actor)).map((r) => r.id)).not.toContain(
      request.id,
    );

    // Once answered, the person may ask again.
    await expect(
      service.create(person.actor, { type: "deletion" }),
    ).resolves.toMatchObject({ status: "open" });
  });

  it("keeps the request when the account row is removed", async () => {
    const person = await account();
    const request = await service.create(person.actor, { type: "export" });
    await db().delete(users).where(eq(users.id, person.id));
    const [row] = await db()
      .select({ id: dataRequests.id, userId: dataRequests.userId })
      .from(dataRequests)
      .where(eq(dataRequests.id, request.id));
    expect(row).toEqual({ id: request.id, userId: null });
    await db().delete(dataRequests).where(eq(dataRequests.id, request.id));
    created.splice(created.indexOf(person.id), 1);
  });
});
