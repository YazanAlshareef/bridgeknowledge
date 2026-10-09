import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MockProvider, ProviderError } from "@/server/ai/provider";
import { db } from "@/server/db/client";
import { aiIntegrationChecks } from "@/server/db/schema";
import { clearAttemptsWithPrefix } from "@/server/security/rate-limit";
import { AiIntegrationService } from "@/server/services/ai-integration.service";

import {
  anonymous,
  createAdmin,
  purgeTestData,
  userActor,
} from "./ai-agents-kit";

const integrations = new AiIntegrationService();
let admin: Awaited<ReturnType<typeof createAdmin>>;
const checkedBy = () => admin.userId;

beforeAll(async () => {
  admin = await createAdmin();
});

afterAll(async () => {
  await db()
    .delete(aiIntegrationChecks)
    .where(eq(aiIntegrationChecks.checkedByUserId, checkedBy()));
  await clearAttemptsWithPrefix(`integration-check:${admin.userId}`);
  await purgeTestData();
});

const byKey = async (key: string) =>
  (await integrations.list(admin.actor)).find((i) => i.key === key)!;

describe("integration health", () => {
  it("lists every integration; a planned one is not_built, not down", async () => {
    const list = await integrations.list(admin.actor);
    const keys = list.map((i) => i.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "catalogue",
        "gemini",
        "email",
        "almatar",
        "payments",
      ]),
    );
    for (const key of ["email", "almatar", "payments", "college-channels"]) {
      const item = list.find((i) => i.key === key)!;
      expect(item).toMatchObject({
        built: false,
        configured: false,
        health: "not_built",
      });
    }
  });

  it("the catalogue is verified only after a real check, and the check is stored", async () => {
    const before = await byKey("catalogue");
    expect(before.configured).toBe(true);
    expect(["configured_untested", "verified", "stale"]).toContain(
      before.health,
    );

    const after = await integrations.check(admin.actor, "catalogue");
    expect(after.health).toBe("verified");
    expect(after.lastCheck?.outcome).toBe("ok");
    expect(after.lastCheck?.detail).toMatch(/published schools/);
    const rows = await db()
      .select()
      .from(aiIntegrationChecks)
      .where(eq(aiIntegrationChecks.checkedByUserId, checkedBy()));
    expect(rows).toHaveLength(1);
  });

  it("Gemini without credentials is not_configured, and a check is recorded as skipped, not passed", async () => {
    const result = await integrations.check(admin.actor, "gemini");
    expect(result.configured).toBe(false);
    expect(result.health).toBe("not_configured");
    expect(result.lastCheck).toMatchObject({ outcome: "skipped" });
    expect(result.lastCheck?.detail).toMatch(/Not configured/);
  });

  it("a mock provider's answer is labelled a mock, and still cannot make an unconfigured integration verified", async () => {
    const result = await integrations.check(admin.actor, "gemini", {
      provider: new MockProvider(() => "OK"),
    });
    expect(result.lastCheck?.outcome).toBe("ok");
    expect(result.lastCheck?.detail).toMatch(/MOCK/);
    // No key is set here, so the platform still reports it as not configured.
    expect(result.health).toBe("not_configured");
  });

  it("records a failure with its kind and never the provider's words", async () => {
    const result = await integrations.check(admin.actor, "gemini", {
      provider: new MockProvider(() => {
        throw new ProviderError("rejected", "key sk-SECRET rejected");
      }),
    });
    expect(result.lastCheck).toMatchObject({ outcome: "failed" });
    expect(result.lastCheck?.detail).toBe("The model call failed: rejected.");
    expect(JSON.stringify(result)).not.toContain("SECRET");
  });

  it("refuses to check something that has not been built", async () => {
    await expect(
      integrations.check(admin.actor, "email"),
    ).rejects.toMatchObject({
      code: "conflict",
    });
    await expect(
      integrations.check(admin.actor, "no-such"),
    ).rejects.toMatchObject({
      code: "not_found",
    });
    await expect(
      integrations.check(admin.actor, "Bad Key!"),
    ).rejects.toMatchObject({
      code: "validation_failed",
    });
  });

  it("is for administrators only", async () => {
    await expect(integrations.list(anonymous)).rejects.toMatchObject({
      code: "unauthenticated",
    });
    await expect(integrations.list(userActor("student"))).rejects.toMatchObject(
      { code: "forbidden" },
    );
    await expect(
      integrations.check(userActor("student"), "catalogue"),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      integrations.check(anonymous, "catalogue"),
    ).rejects.toMatchObject({
      code: "unauthenticated",
    });
  });

  it("limits how often a check can run, since one can cost a model call", async () => {
    await clearAttemptsWithPrefix(`integration-check:${admin.userId}`);
    for (let i = 0; i < 10; i++)
      await integrations.check(admin.actor, "catalogue");
    await expect(
      integrations.check(admin.actor, "catalogue"),
    ).rejects.toMatchObject({
      code: "rate_limited",
    });
    await clearAttemptsWithPrefix(`integration-check:${admin.userId}`);
  });
});
