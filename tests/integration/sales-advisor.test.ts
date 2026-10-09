import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MockProvider, ProviderError } from "@/server/ai/provider";
import { db } from "@/server/db/client";
import { aiAgentEvents, aiAgentExecutions } from "@/server/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";
import { SalesAdvisorService } from "@/server/services/sales-advisor.service";

import { createAdmin, purgeExecutions, purgeTestData } from "./ai-agents-kit";

/**
 * The Sales Advisor against the real catalogue and the real execution record.
 * Needs the seeded catalogue (`pnpm db:seed`). Executions these tests make are
 * removed afterwards.
 */

const advisor = new SalesAdvisorService();
const registry = new AiAgentRegistryService();
const executions = new AiAgentExecutionService();
const made: string[] = [];
let admin: Awaited<ReturnType<typeof createAdmin>>;

async function ask(brief: Record<string, unknown>, provider?: MockProvider) {
  const result = await advisor.advise(brief, provider ? { provider } : {});
  if (result.executionId) made.push(result.executionId);
  return result;
}

const eventTypes = async (executionId: string) =>
  (
    await db()
      .select({ type: aiAgentEvents.type, tool: aiAgentEvents.toolKey })
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.executionId, executionId))
      .orderBy(aiAgentEvents.seq)
  ).map((e) => (e.tool ? `${e.type}:${e.tool}` : e.type));

beforeAll(async () => {
  admin = await createAdmin();
  await registry.ensurePlanned(admin.actor);
});

afterAll(async () => {
  await purgeExecutions(made);
  await purgeTestData();
});

describe("Sales Advisor: missing information", () => {
  it("asks for what is missing and searches nothing", async () => {
    const result = await ask({ locale: "en" });
    expect(result.outcome).toBe("need_more_info");
    expect(result.questions).toEqual([
      "country",
      "courseType",
      "level",
      "budget",
      "startMonth",
    ]);
    expect(result.schools).toEqual([]);
    expect(result.narrative).toBeNull();
    const types = await eventTypes(result.executionId!);
    expect(types).not.toContain("tool.requested:catalogue.search");
    expect(types.at(-1)).toBe("task.succeeded");
  });

  it("rejects an invalid brief before any execution exists", async () => {
    const before = await db()
      .select({ id: aiAgentExecutions.id })
      .from(aiAgentExecutions);
    await expect(
      advisor.advise({ country: "gbr", extra: true }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      advisor.advise({
        budget: { amountMinor: 1.5, currency: "GBP", unit: "per_week" },
      }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    const after = await db()
      .select({ id: aiAgentExecutions.id })
      .from(aiAgentExecutions);
    expect(after.length).toBe(before.length);
  });
});

describe("Sales Advisor: recommendations from the real catalogue", () => {
  it("recommends only published schools, records the tools it used, and says what it cannot know", async () => {
    const result = await ask({
      locale: "en",
      country: "gb",
      courseType: "ielts_preparation",
      level: "B1",
    });
    expect(result.outcome).toBe("recommendations");
    expect(result.schools.length).toBeGreaterThan(0);
    expect(result.schools.length).toBeLessThanOrEqual(5);
    for (const school of result.schools) {
      expect(school.countryEn).toBe("United Kingdom");
      expect(school.courseTypes).toContain("ielts_preparation");
      expect(school.unknowns).toContain("start_dates");
    }
    expect(result.notices).toContain("start_dates_not_in_catalogue");
    expect(result.notices).toContain("catalogue_listing_not_verification");
    // No model key in the test environment: said so, not hidden.
    expect(result.notices).toContain("no_model_connected");
    expect(result.narrative?.source).toBe("template");
    expect(result.narrative?.picks.map((p) => p.schoolId).sort()).toEqual(
      result.schools.map((s) => s.id).sort(),
    );

    const types = await eventTypes(result.executionId!);
    expect(types).toEqual(
      expect.arrayContaining([
        "task.created",
        "task.started",
        "tool.requested:catalogue.search",
        "tool.executed:catalogue.search",
        "task.succeeded",
      ]),
    );
    const [row] = await db()
      .select()
      .from(aiAgentExecutions)
      .where(eq(aiAgentExecutions.id, result.executionId!));
    expect(row.status).toBe("succeeded");
    expect(row.inputSummary).toContain("country=gb");
  });

  it("the agent is connected only because it really ran, and shows the in-process runtime", async () => {
    const detail = await registry.get(admin.actor, "sales-advisor");
    expect(detail.implementationStatus).toBe("connected");
    expect(detail.runtimeLabel).toBe("web app, in-process");
    expect(detail.permittedTools).toEqual([
      "catalogue.search",
      "model.generate",
    ]);
    // It was given no way to send anything.
    expect(detail.permittedTools).not.toContain("message.send_customer");
  });

  it("matches a budget only in the same currency and unit", async () => {
    const within = await ask({
      country: "gb",
      budget: { amountMinor: 1_000_000, currency: "GBP", unit: "per_week" },
    });
    expect(within.outcome).toBe("recommendations");
    for (const school of within.schools) {
      const match = school.matches.find((m) => m.kind === "budget");
      expect(match).toMatchObject({ currency: "GBP", unit: "per_week" });
    }
    expect(within.notices).toContain("no_currency_conversion");

    // The same number in a currency no UK school prices in is NOT converted.
    const other = await ask({
      country: "gb",
      budget: { amountMinor: 1_000_000, currency: "SAR", unit: "per_week" },
    });
    expect(other.outcome).toBe("no_match");
    expect(other.schools).toEqual([]);
    expect(other.relaxations).toEqual([
      { dropped: "budget", count: expect.any(Number) },
    ]);
    expect(other.relaxations[0].count).toBeGreaterThan(0);
  });

  it("says when nothing fits and how many schools there would be without one criterion", async () => {
    const result = await ask({
      country: "nz",
      courseType: "general_english",
      level: "A1",
      budget: { amountMinor: 100, currency: "NZD", unit: "per_week" },
    });
    expect(result.outcome).toBe("no_match");
    const budget = result.relaxations.find((r) => r.dropped === "budget");
    expect(budget?.count).toBeGreaterThan(0);
    const types = await eventTypes(result.executionId!);
    expect(types.at(-1)).toBe("task.succeeded");
  });
});

describe("Sales Advisor: topics that need a person", () => {
  it("flags a visa question, still answers the part it can, and never stores the free text", async () => {
    const result = await ask({
      country: "ca",
      goals:
        "Can you guarantee my visa will be approved? My email is sara@example.com",
    });
    expect(result.humanReview).toEqual(
      expect.arrayContaining(["visa", "guarantee"]),
    );
    expect(result.outcome).toBe("recommendations");

    const events = await db()
      .select({ summary: aiAgentEvents.summary, data: aiAgentEvents.data })
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.executionId, result.executionId!));
    const text = JSON.stringify(events);
    expect(text).not.toContain("sara@");
    expect(text).not.toContain("guarantee my visa");
    const [row] = await db()
      .select({ input: aiAgentExecutions.inputSummary })
      .from(aiAgentExecutions)
      .where(eq(aiAgentExecutions.id, result.executionId!));
    expect(row.input).toContain("goals given");
    expect(row.input).not.toContain("visa");
  });
});

describe("Sales Advisor: the model is optional and distrusted", () => {
  const brief = {
    country: "gb",
    courseType: "general_english" as const,
    locale: "en",
  };

  it("uses a model's wording when it adds nothing, labels a mock, and records no cost for it", async () => {
    const mock = new MockProvider((request) => {
      const facts = JSON.parse(request.prompt.split("(data):\n")[1]);
      return JSON.stringify({
        summary: "These schools offer the course you asked for.",
        picks: facts.schools.map((s: { schoolId: string; name: string }) => ({
          schoolId: s.schoolId,
          why: `${s.name} offers general English.`,
        })),
      });
    });
    const result = await ask(brief, mock);
    expect(result.narrative?.source).toBe("model");
    expect(result.narrative?.model).toBe("mock");
    expect(result.notices).not.toContain("no_model_connected");
    expect(mock.calls).toHaveLength(1);
    // The student's free text never reaches a model.
    expect(mock.calls[0].prompt).not.toContain("goals");
    const types = await eventTypes(result.executionId!);
    expect(types).toContain("tool.executed:model.generate");
    const [row] = await db()
      .select({ input: aiAgentExecutions.inputTokens })
      .from(aiAgentExecutions)
      .where(eq(aiAgentExecutions.id, result.executionId!));
    expect(row.input).toBeNull();
  });

  it("throws away wording that names a school it was not given", async () => {
    const mock = new MockProvider(() =>
      JSON.stringify({
        summary: "Try Oxford Royal Academy.",
        picks: [{ schoolId: "not-a-real-id", why: "Great." }],
      }),
    );
    const result = await ask(brief, mock);
    expect(result.narrative?.source).toBe("template");
    expect(result.notices).toContain("model_wording_rejected");
    expect(JSON.stringify(result.narrative)).not.toContain("Oxford Royal");
  });

  it("throws away wording that adds a number or promises an outcome", async () => {
    const withNumber = new MockProvider((request) => {
      const facts = JSON.parse(request.prompt.split("(data):\n")[1]);
      return JSON.stringify({
        summary: "Only 3 places left at 40% off.",
        picks: [{ schoolId: facts.schools[0].schoolId, why: "Nice." }],
      });
    });
    expect((await ask(brief, withNumber)).narrative?.source).toBe("template");

    const promise = new MockProvider((request) => {
      const facts = JSON.parse(request.prompt.split("(data):\n")[1]);
      return JSON.stringify({
        summary: "You will be accepted.",
        picks: [
          { schoolId: facts.schools[0].schoolId, why: "Guaranteed admission." },
        ],
      });
    });
    const result = await ask(brief, promise);
    expect(result.narrative?.source).toBe("template");
    expect(result.notices).toContain("model_wording_rejected");
  });

  it("falls back to the plain answer when the model fails, and records the failed tool call", async () => {
    const down = new MockProvider(() => {
      throw new ProviderError("timeout", "slow");
    });
    const result = await ask(brief, down);
    expect(result.outcome).toBe("recommendations");
    expect(result.narrative?.source).toBe("template");
    expect(result.notices).toContain("model_failed");
    const rows = await db()
      .select({ type: aiAgentEvents.type, outcome: aiAgentEvents.outcome })
      .from(aiAgentEvents)
      .where(
        and(
          eq(aiAgentEvents.executionId, result.executionId!),
          inArray(aiAgentEvents.type, ["tool.executed"]),
        ),
      );
    expect(rows.some((r) => r.outcome === "failure")).toBe(true);
    // The execution as a whole still succeeded: the advisor answered.
    const [exec] = await db()
      .select({ status: aiAgentExecutions.status })
      .from(aiAgentExecutions)
      .where(eq(aiAgentExecutions.id, result.executionId!));
    expect(exec.status).toBe("succeeded");
  });
});

describe("Sales Advisor: administrator controls", () => {
  it("takes no new requests while paused, and works again after resume", async () => {
    await registry.control(admin.actor, "sales-advisor", { action: "pause" });
    const paused = await advisor.advise({ country: "gb" });
    expect(paused).toMatchObject({
      outcome: "unavailable",
      unavailableReason: "paused",
      executionId: null,
    });
    await registry.control(admin.actor, "sales-advisor", { action: "resume" });
    const back = await ask({ country: "gb" });
    expect(back.outcome).toBe("recommendations");
  });

  it("takes no new requests while disabled, and says so", async () => {
    await registry.control(admin.actor, "sales-advisor", { action: "disable" });
    try {
      const result = await advisor.advise({ country: "gb" });
      expect(result).toMatchObject({
        outcome: "unavailable",
        unavailableReason: "disabled",
      });
    } finally {
      await registry.control(admin.actor, "sales-advisor", {
        action: "enable",
      });
    }
    expect((await ask({ country: "gb" })).outcome).toBe("recommendations");
  });

  it("shows its executions to an administrator in the control room's own history", async () => {
    const page = await executions.list(admin.actor, {
      agent: "sales-advisor",
      pageSize: 5,
    });
    expect(page.total).toBeGreaterThan(0);
    expect(page.items[0].agentKey).toBe("sales-advisor");
  });
});
