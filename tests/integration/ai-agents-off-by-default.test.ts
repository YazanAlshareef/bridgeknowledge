import { randomUUID } from "node:crypto";

import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { resetServerEnvCache } from "@/lib/env";
import { DbUsageStore, modelGateway } from "@/server/ai";
import { startOfUtcDay } from "@/server/ai/gateway";
import { MockProvider } from "@/server/ai/provider";
import { checkConfiguration } from "@/server/jobs/handlers";
import { systemActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  aiAgentExecutions,
  aiAgentFindings,
  aiAgentJobs,
  aiAgents,
  aiModelUsage,
} from "@/server/db/schema";
import { AgentRuntimeOverviewService } from "@/server/services/agent-runtime-overview.service";
import { AgentWorkerService } from "@/server/services/agent-worker.service";
import { AgentJobService } from "@/server/services/agent-jobs.service";
import { beginTask } from "@/server/services/ai-agent-inprocess";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";
import { SalesAdvisorService } from "@/server/services/sales-advisor.service";
import { SupportAgentService } from "@/server/services/support-agent.service";
import type { JobHandler } from "@/server/jobs/types";

import {
  anonymous,
  createAdmin,
  purgeExecutions,
  purgeTestData,
} from "./ai-agents-kit";

/**
 * D-0059: the in-process agents are OFF unless AI_AGENTS_ENABLED=true. A public
 * request must not connect an agent, call a model, or leave a record that says
 * the agent ran. These tests set the variable themselves; the rest of the
 * suite runs with it on (vitest.integration.config.ts).
 */

const registry = new AiAgentRegistryService();
const advisor = new SalesAdvisorService();
const support = new SupportAgentService();
const overview = new AgentRuntimeOverviewService();
const made: string[] = [];
let admin: Awaited<ReturnType<typeof createAdmin>>;

const IN_PROCESS = [
  "sales-advisor",
  "omnichannel-support",
  "admissions",
  "visa",
  "complaints",
  "marketing",
] as const;
const ORIGINAL = {
  enabled: process.env.AI_AGENTS_ENABLED,
  limit: process.env.GEMINI_DAILY_TOKEN_LIMIT,
};

function setEnv(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
  resetServerEnvCache();
}

/** A planned agent with no runtime: what a fresh database holds. */
async function resetToPlanned() {
  await registry.ensurePlanned(admin.actor);
  await db()
    .update(aiAgents)
    .set({
      implementationStatus: "planned",
      connectedAt: null,
      runtimeLabel: null,
    })
    .where(inArray(aiAgents.key, [...IN_PROCESS]));
}

const statusOf = async (key: string) =>
  (await registry.get(admin.actor, key)).implementationStatus;

const executionsFor = async (key: string) =>
  db()
    .select({ id: aiAgentExecutions.id })
    .from(aiAgentExecutions)
    .innerJoin(aiAgents, eq(aiAgents.id, aiAgentExecutions.agentId))
    .where(eq(aiAgents.key, key));

beforeAll(async () => {
  admin = await createAdmin();
});

afterEach(() => {
  setEnv("AI_AGENTS_ENABLED", ORIGINAL.enabled);
  setEnv("GEMINI_DAILY_TOKEN_LIMIT", ORIGINAL.limit);
});

afterAll(async () => {
  await purgeExecutions(made);
  await purgeTestData();
});

describe("agents are off unless AI_AGENTS_ENABLED is true", () => {
  const brief = {
    locale: "en",
    country: "gb",
    courseType: "ielts_preparation",
    level: "B1",
    budget: { amountMinor: 900000, currency: "GBP", unit: "per_week" },
    startMonth: "2027-01",
  };

  it("a public advisor request is refused, calls no model and connects nothing", async () => {
    setEnv("AI_AGENTS_ENABLED", undefined);
    await resetToPlanned();
    const before = (await executionsFor("sales-advisor")).length;
    const provider = new MockProvider(() => "{}");

    const result = await advisor.advise(brief, { provider });

    expect(result.outcome).toBe("unavailable");
    expect(result.unavailableReason).toBe("disabled");
    expect(result.executionId).toBeNull();
    expect(result.schools).toEqual([]);
    expect(provider.calls).toHaveLength(0);
    expect(await statusOf("sales-advisor")).toBe("planned");
    expect((await executionsFor("sales-advisor")).length).toBe(before);
  });

  it("a public support request is refused and connects nothing", async () => {
    setEnv("AI_AGENTS_ENABLED", "false");
    await resetToPlanned();

    const answer = await support.answer(anonymous, {
      question: "How do I withdraw an application?",
    });

    expect(answer.outcome).toBe("unavailable");
    expect(answer.unavailableReason).toBe("disabled");
    expect(answer.articles).toEqual([]);
    expect(await statusOf("omnichannel-support")).toBe("planned");
  });

  it("no in-process caller can connect an agent: beginTask refuses them all", async () => {
    setEnv("AI_AGENTS_ENABLED", undefined);
    await resetToPlanned();
    for (const agentKey of IN_PROCESS) {
      const taken = await beginTask({
        agentKey,
        runtimeLabel: "test",
        description: "d",
        intendedOutcome: "o",
        inputSummary: "i",
        firstStep: "s",
      });
      expect(taken).toEqual({ ok: false, reason: "disabled" });
      expect(await statusOf(agentKey)).toBe("planned");
    }
  });

  it("the background worker does not connect an agent either, and says why", async () => {
    setEnv("AI_AGENTS_ENABLED", undefined);
    await resetToPlanned();
    const handler: JobHandler = {
      kind: "it.off-agent-job",
      agentKey: "visa",
      description: "A job for an agent that is off.",
      run: async () => ({ summary: "should not run" }),
    };
    const jobs = new AgentJobService();
    const system = systemActor("off-by-default-test");
    const { id } = await jobs.enqueue(system, {
      kind: handler.kind,
      agentKey: "visa",
      dedupeKey: `it-off-${randomUUID()}`,
    });
    const result = await new AgentWorkerService(
      new Map([[handler.kind, handler]]),
      jobs,
    ).tick({ budgetMs: 20_000 });
    const job = await jobs.get(system, id);
    expect(result.succeeded).toBe(0);
    expect(job.status).toBe("failed");
    expect(job.lastError).toMatch(/AI_AGENTS_ENABLED/);
    expect(await statusOf("visa")).toBe("planned");
    await db().delete(aiAgentJobs).where(eq(aiAgentJobs.id, id));
  });

  it("when it is set to true the advisor runs and connects, as before", async () => {
    setEnv("AI_AGENTS_ENABLED", "true");
    await resetToPlanned();
    const provider = new MockProvider(() => "not json");

    const result = await advisor.advise(brief, { provider });
    if (result.executionId) made.push(result.executionId);

    expect(result.outcome).not.toBe("unavailable");
    expect(result.executionId).not.toBeNull();
    expect(await statusOf("sales-advisor")).toBe("connected");
  });
});

describe("the Control Room never shows an agent as connected while they are off", () => {
  it("a row connected by an earlier version reads as implemented, and the counts agree", async () => {
    setEnv("AI_AGENTS_ENABLED", "true");
    await resetToPlanned();
    await db()
      .update(aiAgents)
      .set({
        implementationStatus: "connected",
        connectedAt: new Date(),
        runtimeLabel: "web app, in-process",
      })
      .where(eq(aiAgents.key, "sales-advisor"));
    expect(await statusOf("sales-advisor")).toBe("connected");

    setEnv("AI_AGENTS_ENABLED", undefined);
    expect(await statusOf("sales-advisor")).toBe("implemented");
    const list = await registry.list(admin.actor);
    expect(
      list.find((a) => a.key === "sales-advisor")?.implementationStatus,
    ).toBe("implemented");
    const counts = await registry.overview(admin.actor);
    expect(counts.byImplementation.connected).toBe(
      list.filter((a) => a.implementationStatus === "connected").length,
    );
    expect(counts.inProcessAgentsEnabled).toBe(false);

    setEnv("AI_AGENTS_ENABLED", "true");
    expect((await registry.overview(admin.actor)).inProcessAgentsEnabled).toBe(
      true,
    );
    await resetToPlanned();
  });
});

describe("the daily token limit (D-0059)", () => {
  it("is 50,000 and marked as the default when GEMINI_DAILY_TOKEN_LIMIT is unset or blank", async () => {
    for (const value of [undefined, "", "  "]) {
      setEnv("GEMINI_DAILY_TOKEN_LIMIT", value);
      const { model } = await overview.overview(admin.actor);
      expect(model.dailyTokenLimit).toBe(50_000);
      expect(model.dailyTokenLimitIsDefault).toBe(true);
    }
  });

  it("an explicit value replaces it and is not marked as the default", async () => {
    setEnv("GEMINI_DAILY_TOKEN_LIMIT", "120000");
    const { model } = await overview.overview(admin.actor);
    expect(model.dailyTokenLimit).toBe(120_000);
    expect(model.dailyTokenLimitIsDefault).toBe(false);
  });

  it("the app's own gateway enforces the default: a call that cannot fit is refused unmade", async () => {
    setEnv("GEMINI_DAILY_TOKEN_LIMIT", undefined);
    const provider = new MockProvider(() => "{}");
    const gateway = modelGateway(provider);
    // ~66,700 estimated input tokens: more than the whole default day.
    await expect(
      gateway.generate(
        { system: "s", prompt: "x".repeat(200_000) },
        { agentKey: null, purpose: "it.default-limit" },
      ),
    ).rejects.toMatchObject({ kind: "over_budget" });
    expect(provider.calls).toHaveLength(0);
    await db()
      .delete(aiModelUsage)
      .where(eq(aiModelUsage.purpose, "it.default-limit"));
  });

  it("a limit set explicitly is the one enforced", async () => {
    setEnv("GEMINI_DAILY_TOKEN_LIMIT", "1000000");
    const provider = new MockProvider(() => "{}");
    await modelGateway(provider).generate(
      { system: "s", prompt: "x".repeat(200_000) },
      { agentKey: null, purpose: "it.explicit-limit" },
    );
    expect(provider.calls).toHaveLength(1);
    await db()
      .delete(aiModelUsage)
      .where(eq(aiModelUsage.purpose, "it.explicit-limit"));
  });
});

describe("DbUsageStore holds room atomically", () => {
  const purpose = "it.reserve";
  const row = {
    agentKey: null,
    purpose,
    provider: "gemini",
    model: "unknown",
    inputTokens: 400,
    outputTokens: 600,
    estimatedCostMicroUsd: null,
    outcome: "unavailable" as const,
    latencyMs: 0,
  };
  afterAll(async () => {
    await db().delete(aiModelUsage).where(eq(aiModelUsage.purpose, purpose));
  });

  it("20 parallel requests for room that fits 3 are given exactly 3", async () => {
    const store = new DbUsageStore();
    const since = startOfUtcDay(new Date());
    const [{ n }] = await db()
      .select({
        n: sql<string>`coalesce(sum(${aiModelUsage.inputTokens} + ${aiModelUsage.outputTokens}), 0)`,
      })
      .from(aiModelUsage)
      .where(gte(aiModelUsage.createdAt, since));
    const limit = Number(n) + 3 * 1000;

    const holds = await Promise.all(
      Array.from({ length: 20 }, () => store.reserve(since, limit, row)),
    );

    expect(holds.filter((h) => h !== null)).toHaveLength(3);
    const held = await db()
      .select({ id: aiModelUsage.id })
      .from(aiModelUsage)
      .where(eq(aiModelUsage.purpose, purpose));
    expect(held).toHaveLength(3);
  });

  it("settling a hold replaces its estimate with the real figures", async () => {
    const store = new DbUsageStore();
    const id = await store.reserve(startOfUtcDay(new Date()), undefined, row);
    await store.settle(id!, {
      ...row,
      outcome: "ok",
      inputTokens: 11,
      outputTokens: 5,
    });
    const [saved] = await db()
      .select()
      .from(aiModelUsage)
      .where(and(eq(aiModelUsage.id, id!)));
    expect(saved).toMatchObject({
      outcome: "ok",
      inputTokens: 11,
      outputTokens: 5,
    });
  });
});

describe("the configuration check tells the owner what is in force", () => {
  const run = async () => {
    const signal = new AbortController().signal;
    await checkConfiguration.run({
      job: {} as never,
      actor: systemActor("off-by-default-config-check"),
      now: new Date(),
      signal,
    });
    const rows = await db()
      .select({
        dedupeKey: aiAgentFindings.dedupeKey,
        severity: aiAgentFindings.severity,
        status: aiAgentFindings.status,
      })
      .from(aiAgentFindings)
      .where(eq(aiAgentFindings.kind, "config"));
    return new Map(
      rows.filter((r) => r.status === "open").map((r) => [r.dedupeKey, r]),
    );
  };

  it("says the agents are off, and that the default token limit is in force", async () => {
    setEnv("AI_AGENTS_ENABLED", undefined);
    setEnv("GEMINI_DAILY_TOKEN_LIMIT", undefined);
    process.env.GEMINI_API_KEY = "placeholder-not-a-real-key";
    process.env.GEMINI_MODEL = "placeholder-model";
    resetServerEnvCache();
    try {
      const open = await run();
      expect(open.get("config:agents-off")?.severity).toBe("info");
      expect(open.get("config:gemini-budget")?.severity).toBe("info");

      setEnv("AI_AGENTS_ENABLED", "true");
      setEnv("GEMINI_DAILY_TOKEN_LIMIT", "80000");
      const after = await run();
      expect(after.has("config:agents-off")).toBe(false);
      expect(after.has("config:gemini-budget")).toBe(false);
    } finally {
      delete process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_MODEL;
      resetServerEnvCache();
      await db()
        .delete(aiAgentFindings)
        .where(eq(aiAgentFindings.kind, "config"));
    }
  });

  it("says a non-blank but invalid limit is invalid, not that none is set (review LOW-A)", async () => {
    const budgetDetail = async () => {
      await run();
      const [row] = await db()
        .select({ detail: aiAgentFindings.detail })
        .from(aiAgentFindings)
        .where(eq(aiAgentFindings.dedupeKey, "config:gemini-budget"));
      return row?.detail ?? "";
    };
    setEnv("AI_AGENTS_ENABLED", "true");
    process.env.GEMINI_API_KEY = "placeholder-not-a-real-key";
    process.env.GEMINI_MODEL = "placeholder-model";
    setEnv("GEMINI_DAILY_TOKEN_LIMIT", "500");
    resetServerEnvCache();
    try {
      const invalid = await budgetDetail();
      expect(invalid).toMatch(/is set but not a valid number/);
      expect(invalid).toMatch(/1,000 to 1,000,000,000/);
      expect(invalid).toMatch(/50,000 applies/);
      expect(invalid).not.toMatch(/No GEMINI_DAILY_TOKEN_LIMIT is set/);

      await db()
        .delete(aiAgentFindings)
        .where(eq(aiAgentFindings.kind, "config"));
      setEnv("GEMINI_DAILY_TOKEN_LIMIT", undefined);
      resetServerEnvCache();
      expect(await budgetDetail()).toMatch(
        /No GEMINI_DAILY_TOKEN_LIMIT is set/,
      );
    } finally {
      delete process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_MODEL;
      resetServerEnvCache();
      await db()
        .delete(aiAgentFindings)
        .where(eq(aiAgentFindings.kind, "config"));
    }
  });
});
