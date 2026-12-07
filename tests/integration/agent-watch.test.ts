import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import { aiRuntimeSettings, aiWorkerHeartbeats } from "@/server/db/schema";
import { AgentJobService } from "@/server/services/agent-jobs.service";
import { AgentWatchService } from "@/server/services/agent-watch.service";
import { GET } from "@/app/api/v1/agents/watch/route";

import {
  anonymous,
  createAdmin,
  expectAppError,
  purgeTestData,
  userActor,
} from "./ai-agents-kit";

/**
 * The agent watch (D-0074) against a real Postgres: who may read the reasons,
 * that the reasons follow the runtime tables, and that the public route says
 * one word and nothing more.
 */

const watch = new AgentWatchService();
let admin: Awaited<ReturnType<typeof createAdmin>>;

async function cleanup() {
  await db()
    .delete(aiWorkerHeartbeats)
    .where(like(aiWorkerHeartbeats.worker, "it-watch%"));
  await db()
    .update(aiRuntimeSettings)
    .set({
      paused: false,
      pausedAt: null,
      pausedByUserId: null,
      pauseReason: null,
    })
    .where(eq(aiRuntimeSettings.id, 1));
}

beforeAll(async () => {
  admin = await createAdmin();
  await new AgentJobService().getSettings();
  await cleanup();
});

afterAll(async () => {
  await cleanup();
  await purgeTestData();
});

describe("AgentWatchService.forAdmin", () => {
  it("refuses anyone who is not an administrator", async () => {
    await expectAppError(() => watch.forAdmin(anonymous), "unauthenticated");
    await expectAppError(
      () => watch.forAdmin(userActor("student")),
      "forbidden",
    );
  });

  it("reports a fresh heartbeat as a running worker and a pause as a reason", async () => {
    const now = new Date();
    await db()
      .insert(aiWorkerHeartbeats)
      .values({ worker: "it-watch", lastTickAt: now });
    await db()
      .update(aiRuntimeSettings)
      .set({ paused: true, pausedAt: now })
      .where(eq(aiRuntimeSettings.id, 1));

    const result = await watch.forAdmin(admin.actor, now);
    const codes = result.reasons.map((r) => r.code);
    expect(result.lastTickAt?.getTime()).toBeGreaterThanOrEqual(
      now.getTime() - 1000,
    );
    expect(codes).toContain("paused");
    expect(codes).not.toContain("worker_stopped");
    expect(codes).not.toContain("worker_never_run");
  });

  it("reports a worker as stopped when its last heartbeat is old", async () => {
    // Seen from three hours on, the newest heartbeat (written just above or
    // by the worker suite moments ago) is old. No row is deleted.
    const later = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const result = await watch.forAdmin(admin.actor, later);
    expect(result.reasons.map((r) => r.code)).toContain("worker_stopped");
  });
});

describe("GET /api/v1/agents/watch", () => {
  it("answers one word and no reasons", async () => {
    const response = await GET();
    const body = (await response.json()) as { data: Record<string, unknown> };
    expect(Object.keys(body.data)).toEqual(["status"]);
    expect(["ok", "attention", "down", "off"]).toContain(body.data.status);
    expect(response.status).toBe(body.data.status === "down" ? 503 : 200);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
