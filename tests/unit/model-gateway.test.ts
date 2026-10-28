import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  DEFAULT_DAILY_TOKEN_LIMIT,
  ModelGateway,
  estimateCostMicroUsd,
  estimateTokens,
  resolveDailyTokenLimit,
  extractJson,
  startOfUtcDay,
  type UsageRecord,
  type UsageStore,
} from "@/server/ai/gateway";
import {
  DEFAULT_MAX_OUTPUT_TOKENS,
  MockProvider,
  ProviderError,
  UnavailableProvider,
  type ModelProvider,
  type ModelRequest,
  type ModelResult,
  type ProviderFailure,
} from "@/server/ai/provider";

class MemoryStore implements UsageStore {
  rows: UsageRecord[] = [];
  used = 0;
  failWrites = false;
  sinceSeen: Date | null = null;
  async record(row: UsageRecord) {
    if (this.failWrites) throw new Error("db down");
    this.rows.push(row);
  }
  /** Same contract as the database store: check and hold in one step. */
  async reserve(since: Date, limit: number | undefined, row: UsageRecord) {
    this.sinceSeen = since;
    const held = this.rows.reduce(
      (n, r) => n + (r.inputTokens ?? 0) + (r.outputTokens ?? 0),
      0,
    );
    const wanted = (row.inputTokens ?? 0) + (row.outputTokens ?? 0);
    if (limit !== undefined && this.used + held + wanted > limit) return null;
    this.rows.push(row);
    return this.rows.length - 1;
  }
  async settle(id: string | number, row: UsageRecord) {
    if (this.failWrites) throw new Error("db down");
    this.rows[Number(id)] = row;
  }
}

/** A provider that plays a script: each entry is a result or a failure kind. */
class ScriptedProvider implements ModelProvider {
  readonly id = "gemini" as const;
  readonly isMock = false;
  calls: ModelRequest[] = [];
  constructor(private readonly script: (ModelResult | ProviderFailure)[]) {}
  async generate(request: ModelRequest): Promise<ModelResult> {
    this.calls.push(request);
    const step = this.script.shift();
    if (step === undefined) throw new Error("script exhausted");
    if (typeof step === "string") throw new ProviderError(step, "scripted");
    return step;
  }
}

const reply = (
  text: string,
  usage: ModelResult["usage"] = { inputTokens: 100, outputTokens: 50 },
): ModelResult => ({ text, usage, model: "test-model" });

const quick = { sleep: async () => undefined, retryDelayMs: 0 };
const ctx = { agentKey: "sales-advisor", purpose: "test.call" };

describe("with no model configured", () => {
  it("fails at once as unavailable and records nothing", async () => {
    const store = new MemoryStore();
    const gateway = new ModelGateway(new UnavailableProvider(), store, quick);
    await expect(
      gateway.generate({ system: "s", prompt: "p" }, ctx),
    ).rejects.toMatchObject({ kind: "unavailable" });
    expect(store.rows).toHaveLength(0);
    expect(gateway.id).toBe("unavailable");
  });
});

describe("usage records", () => {
  it("stores the tokens the provider reported and what the call was for", async () => {
    const store = new MemoryStore();
    const gateway = new ModelGateway(
      new ScriptedProvider([reply("hi")]),
      store,
      quick,
    );
    await gateway.generate({ system: "s", prompt: "p" }, ctx);
    expect(store.rows).toHaveLength(1);
    expect(store.rows[0]).toMatchObject({
      agentKey: "sales-advisor",
      purpose: "test.call",
      provider: "gemini",
      model: "test-model",
      inputTokens: 100,
      outputTokens: 50,
      outcome: "ok",
    });
  });

  it("never stores the prompt or the reply", async () => {
    const store = new MemoryStore();
    const gateway = new ModelGateway(
      new ScriptedProvider([reply("a secret reply")]),
      store,
      quick,
    );
    await gateway.generate({ system: "sys", prompt: "a secret prompt" }, ctx);
    const text = JSON.stringify(store.rows);
    expect(text).not.toContain("secret");
    expect(text).not.toContain("sys");
  });

  it("estimates a cost only when both prices are set and usage was reported", async () => {
    const withPrices = new MemoryStore();
    await new ModelGateway(new ScriptedProvider([reply("x")]), withPrices, {
      ...quick,
      inputUsdPerMTok: 0.3,
      outputUsdPerMTok: 2.5,
    }).generate({ system: "s", prompt: "p" }, ctx);
    // 100 * 0.30 + 50 * 2.50 = 155 micro-dollars.
    expect(withPrices.rows[0].estimatedCostMicroUsd).toBe(155);

    const noPrices = new MemoryStore();
    await new ModelGateway(
      new ScriptedProvider([reply("x")]),
      noPrices,
      quick,
    ).generate({ system: "s", prompt: "p" }, ctx);
    expect(noPrices.rows[0].estimatedCostMicroUsd).toBeNull();

    const noUsage = new MemoryStore();
    await new ModelGateway(new ScriptedProvider([reply("x", null)]), noUsage, {
      ...quick,
      inputUsdPerMTok: 1,
      outputUsdPerMTok: 1,
    }).generate({ system: "s", prompt: "p" }, ctx);
    // Counted against the budget with an estimate, but never priced: a cost is
    // only ever computed from tokens the provider reported.
    expect(noUsage.rows[0].inputTokens).toBeGreaterThan(0);
    expect(noUsage.rows[0].estimatedCostMicroUsd).toBeNull();
  });

  it("a failing usage store never turns a good answer into an error", async () => {
    const store = new MemoryStore();
    store.failWrites = true;
    const gateway = new ModelGateway(
      new ScriptedProvider([reply("fine")]),
      store,
      quick,
    );
    await expect(
      gateway.generate({ system: "s", prompt: "p" }, ctx),
    ).resolves.toMatchObject({ text: "fine" });
  });

  it("cost maths", () => {
    expect(
      estimateCostMicroUsd(
        { inputTokens: 1_000_000, outputTokens: 0 },
        0.3,
        2.5,
      ),
    ).toBe(300_000);
    expect(estimateCostMicroUsd(null, 1, 1)).toBeNull();
    expect(
      estimateCostMicroUsd({ inputTokens: 5, outputTokens: 5 }, undefined, 1),
    ).toBeNull();
  });
});

describe("retries", () => {
  it("retries a rate limit once, then succeeds", async () => {
    const store = new MemoryStore();
    const provider = new ScriptedProvider(["rate_limited", reply("ok")]);
    let paused = 0;
    const gateway = new ModelGateway(provider, store, {
      retryDelayMs: 10,
      sleep: async () => {
        paused += 1;
      },
    });
    await expect(
      gateway.generate({ system: "s", prompt: "p" }, ctx),
    ).resolves.toMatchObject({ text: "ok" });
    expect(provider.calls).toHaveLength(2);
    expect(paused).toBe(1);
    expect(store.rows.map((r) => r.outcome)).toEqual(["rate_limited", "ok"]);
  });

  it("gives up after the bounded retry (retry exhaustion)", async () => {
    const store = new MemoryStore();
    const provider = new ScriptedProvider([
      "timeout",
      "timeout",
      reply("late"),
    ]);
    const gateway = new ModelGateway(provider, store, quick);
    await expect(
      gateway.generate({ system: "s", prompt: "p" }, ctx),
    ).rejects.toMatchObject({ kind: "timeout" });
    expect(provider.calls).toHaveLength(2);
    expect(store.rows.map((r) => r.outcome)).toEqual(["timeout", "timeout"]);
  });

  it("does not retry a refusal or an unusable reply", async () => {
    for (const kind of ["rejected", "bad_response"] as const) {
      const provider = new ScriptedProvider([kind, reply("never")]);
      const gateway = new ModelGateway(provider, new MemoryStore(), quick);
      await expect(
        gateway.generate({ system: "s", prompt: "p" }, ctx),
      ).rejects.toMatchObject({ kind });
      expect(provider.calls).toHaveLength(1);
    }
  });

  it("maxRetries 0 means a single attempt", async () => {
    const provider = new ScriptedProvider(["unavailable", reply("never")]);
    const gateway = new ModelGateway(provider, new MemoryStore(), {
      ...quick,
      maxRetries: 0,
    });
    await expect(
      gateway.generate({ system: "s", prompt: "p" }, ctx),
    ).rejects.toMatchObject({ kind: "unavailable" });
    expect(provider.calls).toHaveLength(1);
  });

  it("turns an unexpected exception into a safe unavailable error", async () => {
    const boom: ModelProvider = {
      id: "gemini",
      isMock: false,
      generate: async () => {
        throw new Error("socket hang up with key=abc123");
      },
    };
    const gateway = new ModelGateway(boom, new MemoryStore(), {
      ...quick,
      maxRetries: 0,
    });
    const error = await gateway
      .generate({ system: "s", prompt: "p" }, ctx)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect((error as ProviderError).kind).toBe("unavailable");
    expect((error as Error).message).not.toContain("abc123");
  });
});

describe("the daily budget", () => {
  const now = new Date("2026-05-05T15:30:00Z");

  it("counts from the start of the UTC day", async () => {
    const store = new MemoryStore();
    const gateway = new ModelGateway(
      new ScriptedProvider([reply("ok")]),
      store,
      { ...quick, dailyTokenLimit: 1000, now: () => now },
    );
    await gateway.generate({ system: "s", prompt: "p" }, ctx);
    expect(store.sinceSeen?.toISOString()).toBe("2026-05-05T00:00:00.000Z");
    expect(startOfUtcDay(new Date("2026-05-05T23:59:59Z")).toISOString()).toBe(
      "2026-05-05T00:00:00.000Z",
    );
  });

  it("refuses without calling the model once the limit is reached", async () => {
    const store = new MemoryStore();
    store.used = 1000;
    const provider = new ScriptedProvider([reply("must not run")]);
    const gateway = new ModelGateway(provider, store, {
      ...quick,
      dailyTokenLimit: 1000,
      now: () => now,
    });
    await expect(
      gateway.generate({ system: "s", prompt: "p" }, ctx),
    ).rejects.toMatchObject({ kind: "over_budget" });
    expect(provider.calls).toHaveLength(0);
    expect(store.rows.map((r) => r.outcome)).toEqual(["over_budget"]);
  });

  it("allows a call under the limit, and has no cap when none is set", async () => {
    const under = new MemoryStore();
    under.used = 100;
    await expect(
      new ModelGateway(new ScriptedProvider([reply("ok")]), under, {
        ...quick,
        dailyTokenLimit: 1000,
      }).generate({ system: "s", prompt: "p" }, ctx),
    ).resolves.toBeDefined();

    const uncapped = new MemoryStore();
    uncapped.used = 10 ** 9;
    await expect(
      new ModelGateway(
        new ScriptedProvider([reply("ok")]),
        uncapped,
        quick,
      ).generate({ system: "s", prompt: "p" }, ctx),
    ).resolves.toBeDefined();
  });
});

describe("structured output", () => {
  const schema = z.object({ summary: z.string(), picks: z.array(z.string()) });
  const request = { system: "s", prompt: "the task" };

  it("returns validated data, including from a fenced reply", async () => {
    const gateway = new ModelGateway(
      new ScriptedProvider([
        reply('```json\n{"summary":"hi","picks":["a"]}\n```'),
      ]),
      new MemoryStore(),
      quick,
    );
    const { data } = await gateway.generateStructured(request, schema, ctx);
    expect(data).toEqual({ summary: "hi", picks: ["a"] });
  });

  it("asks once more when the shape is wrong, without echoing the bad reply", async () => {
    const provider = new ScriptedProvider([
      reply('{"summary": 5, "leak":"SECRET-TEXT"}'),
      reply('{"summary":"fixed","picks":[]}'),
    ]);
    const store = new MemoryStore();
    const gateway = new ModelGateway(provider, store, quick);
    const { data } = await gateway.generateStructured(request, schema, ctx);
    expect(data.summary).toBe("fixed");
    expect(provider.calls).toHaveLength(2);
    expect(provider.calls[1].prompt).toContain("rejected");
    expect(provider.calls[1].prompt).toContain("summary");
    expect(provider.calls[1].prompt).not.toContain("SECRET-TEXT");
    expect(provider.calls.every((c) => c.json === true)).toBe(true);
    expect(store.rows.map((r) => r.outcome)).toEqual([
      "ok",
      "invalid_output",
      "ok",
    ]);
  });

  it("gives up with bad_response after the corrective retry (invalid model output)", async () => {
    const provider = new ScriptedProvider([reply("not json"), reply("{}")]);
    const gateway = new ModelGateway(provider, new MemoryStore(), quick);
    await expect(
      gateway.generateStructured(request, schema, ctx),
    ).rejects.toMatchObject({ kind: "bad_response" });
    expect(provider.calls).toHaveLength(2);
  });

  it("does not turn a provider failure into a shape error", async () => {
    const gateway = new ModelGateway(
      new ScriptedProvider(["rejected"]),
      new MemoryStore(),
      quick,
    );
    await expect(
      gateway.generateStructured(request, schema, ctx),
    ).rejects.toMatchObject({ kind: "rejected" });
  });

  it("extractJson reads plain and fenced JSON and throws on junk", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('```\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson("nope")).toThrow();
  });
});

describe("as a provider", () => {
  it("binds the agent and purpose so existing code needs no change", async () => {
    const store = new MemoryStore();
    const gateway = new ModelGateway(
      new MockProvider(() => "{}"),
      store,
      quick,
    );
    const provider = gateway.asProvider({
      agentKey: "complaints",
      purpose: "complaints.draft",
    });
    expect(provider.id).toBe("mock");
    expect(provider.isMock).toBe(true);
    await provider.generate({ system: "s", prompt: "p" });
    expect(store.rows[0]).toMatchObject({
      agentKey: "complaints",
      purpose: "complaints.draft",
      provider: "mock",
    });
  });
});

describe("a call that cannot fit is refused before it is made", () => {
  it("refuses when used plus the worst case for this call would pass the limit", async () => {
    const store = new MemoryStore();
    store.used = 999; // 1 token left; one call can cost up to 800 output tokens
    const provider = new ScriptedProvider([reply("must not run")]);
    await expect(
      new ModelGateway(provider, store, {
        ...quick,
        dailyTokenLimit: 1000,
      }).generate({ system: "s", prompt: "p" }, ctx),
    ).rejects.toMatchObject({ kind: "over_budget" });
    expect(provider.calls).toHaveLength(0);
  });

  it("estimates input as characters / 3 plus the requested output", () => {
    expect(
      estimateTokens({ system: "a".repeat(30), prompt: "b".repeat(60) }),
    ).toEqual({ inputTokens: 30, outputTokens: DEFAULT_MAX_OUTPUT_TOKENS });
    expect(
      estimateTokens({ system: "", prompt: "xxxx", maxOutputTokens: 8 }),
    ).toEqual({ inputTokens: 2, outputTokens: 8 });
  });
});

describe("spend that was not reported is still counted", () => {
  const request = { system: "s".repeat(300), prompt: "p".repeat(600) };
  const estimate = {
    inputTokens: 300,
    outputTokens: DEFAULT_MAX_OUTPUT_TOKENS,
  };

  it("counts a failed call with the conservative estimate", async () => {
    for (const kind of ["timeout", "unavailable", "bad_response"] as const) {
      const store = new MemoryStore();
      const gateway = new ModelGateway(new ScriptedProvider([kind]), store, {
        ...quick,
        maxRetries: 0,
      });
      await gateway.generate(request, ctx).catch(() => undefined);
      expect(store.rows).toHaveLength(1);
      expect(store.rows[0]).toMatchObject({
        outcome: kind,
        inputTokens: estimate.inputTokens,
        outputTokens: estimate.outputTokens,
        estimatedCostMicroUsd: null,
      });
    }
  });

  it("counts a successful call that reported no usage with the same estimate", async () => {
    const store = new MemoryStore();
    await new ModelGateway(new ScriptedProvider([reply("x", null)]), store, {
      ...quick,
      inputUsdPerMTok: 1,
      outputUsdPerMTok: 1,
    }).generate(request, ctx);
    expect(store.rows[0]).toMatchObject({
      outcome: "ok",
      inputTokens: estimate.inputTokens,
      outputTokens: estimate.outputTokens,
      estimatedCostMicroUsd: null,
    });
  });

  it("uses the provider's own figures when it reports them", async () => {
    const store = new MemoryStore();
    await new ModelGateway(
      new ScriptedProvider([reply("x", { inputTokens: 7, outputTokens: 3 })]),
      store,
      quick,
    ).generate(request, ctx);
    expect(store.rows[0]).toMatchObject({ inputTokens: 7, outputTokens: 3 });
  });

  it("a day of failing calls runs the budget out and then stops calling", async () => {
    const store = new MemoryStore();
    const provider = new ScriptedProvider(
      Array.from({ length: 20 }, () => "timeout" as const),
    );
    const gateway = new ModelGateway(provider, store, {
      ...quick,
      maxRetries: 0,
      dailyTokenLimit: 5000,
    });
    const outcomes: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      outcomes.push(
        await gateway.generate(request, ctx).then(
          () => "ok",
          (e: ProviderError) => e.kind,
        ),
      );
    }
    // 1100 estimated tokens per failed call: four fit in 5000, then refusals.
    expect(provider.calls).toHaveLength(4);
    expect(outcomes.slice(0, 4)).toEqual(Array(4).fill("timeout"));
    expect(outcomes.slice(4)).toEqual(Array(6).fill("over_budget"));
  });
});

describe("concurrent calls cannot overshoot the limit", () => {
  it("holds the estimate before the call, so N parallel calls make only as many as fit", async () => {
    const store = new MemoryStore();
    let inFlight = 0;
    let peak = 0;
    const slow: ModelProvider = {
      id: "gemini",
      isMock: false,
      generate: async () => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 20));
        inFlight -= 1;
        return reply("ok", null); // usage-less: the hold stays as the count
      },
    };
    // Each call holds 100 input + 900 output = 1000; the limit fits exactly 3.
    const request = {
      system: "",
      prompt: "x".repeat(300),
      maxOutputTokens: 900,
    };
    const gateway = new ModelGateway(slow, store, {
      ...quick,
      dailyTokenLimit: 3000,
    });
    const results = await Promise.allSettled(
      Array.from({ length: 12 }, () => gateway.generate(request, ctx)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(peak).toBe(3);
    const counted = store.rows
      .filter((r) => r.outcome !== "over_budget")
      .reduce((n, r) => n + (r.inputTokens ?? 0) + (r.outputTokens ?? 0), 0);
    expect(counted).toBeLessThanOrEqual(3000);
  });

  it("settles a hold down to the real usage so a cheap call frees the rest", async () => {
    const store = new MemoryStore();
    const gateway = new ModelGateway(
      new ScriptedProvider([
        reply("a", { inputTokens: 10, outputTokens: 10 }),
        reply("b", { inputTokens: 10, outputTokens: 10 }),
      ]),
      store,
      { ...quick, dailyTokenLimit: 1000 },
    );
    const request = {
      system: "",
      prompt: "x".repeat(30),
      maxOutputTokens: 900,
    };
    await gateway.generate(request, ctx);
    await expect(gateway.generate(request, ctx)).resolves.toBeDefined();
  });
});

describe("the daily limit has a safe default", () => {
  it("is 50,000 tokens, applied when nothing is configured", () => {
    expect(DEFAULT_DAILY_TOKEN_LIMIT).toBe(50_000);
    expect(resolveDailyTokenLimit(undefined)).toEqual({
      limit: 50_000,
      isDefault: true,
    });
  });

  it("an explicit value overrides it and is not reported as the default", () => {
    expect(resolveDailyTokenLimit(2_000_000)).toEqual({
      limit: 2_000_000,
      isDefault: false,
    });
    expect(resolveDailyTokenLimit(1000)).toEqual({
      limit: 1000,
      isDefault: false,
    });
  });
});
