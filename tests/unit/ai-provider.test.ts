import { describe, expect, it, vi } from "vitest";

import {
  GeminiProvider,
  MockProvider,
  ProviderError,
  UnavailableProvider,
} from "@/server/ai/provider";

const ok = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

const geminiReply = {
  candidates: [{ content: { parts: [{ text: "Hello " }, { text: "there" }] } }],
  usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 3 },
  modelVersion: "test-model-001",
};

describe("UnavailableProvider", () => {
  it("refuses with a plain, safe reason instead of answering", async () => {
    const error = await new UnavailableProvider()
      .generate()
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect((error as ProviderError).kind).toBe("unavailable");
  });
});

describe("MockProvider", () => {
  it("is labelled a mock and records what it was asked", async () => {
    const mock = new MockProvider(() => "canned");
    expect(mock.isMock).toBe(true);
    const result = await mock.generate({ system: "s", prompt: "p" });
    expect(result).toMatchObject({
      text: "canned",
      model: "mock",
      usage: null,
    });
    expect(mock.calls).toHaveLength(1);
  });
});

describe("GeminiProvider", () => {
  it("sends the key in a header, never in the address, and reads text and usage", async () => {
    const fetchImpl = vi.fn(() => ok(geminiReply));
    const provider = new GeminiProvider("k".repeat(20), "m-1", fetchImpl);
    const result = await provider.generate({
      system: "be brief",
      prompt: "hi",
      json: true,
    });
    expect(result).toEqual({
      text: "Hello there",
      usage: { inputTokens: 12, outputTokens: 3 },
      model: "test-model-001",
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).not.toContain("kkkkkkkk");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(
      "k".repeat(20),
    );
    expect(JSON.parse(init.body as string).generationConfig).toMatchObject({
      responseMimeType: "application/json",
    });
    expect(provider.isMock).toBe(false);
  });

  it("counts thinking tokens as output, so a thinking model cannot spend uncounted", async () => {
    const reply = (usageMetadata: Record<string, unknown>) => ({
      candidates: geminiReply.candidates,
      usageMetadata,
    });
    const usageOf = async (usageMetadata: Record<string, unknown>) =>
      (
        await new GeminiProvider("k".repeat(20), "m-1", () =>
          ok(reply(usageMetadata)),
        ).generate({ system: "s", prompt: "p" })
      ).usage;

    // 12 in, 3 visible, 40 thinking: 43 are billed as output.
    expect(
      await usageOf({
        promptTokenCount: 12,
        candidatesTokenCount: 3,
        thoughtsTokenCount: 40,
        totalTokenCount: 55,
      }),
    ).toEqual({ inputTokens: 12, outputTokens: 43 });
    // No thinking reported and the total adds up: unchanged.
    expect(
      await usageOf({
        promptTokenCount: 12,
        candidatesTokenCount: 3,
        totalTokenCount: 15,
      }),
    ).toEqual({ inputTokens: 12, outputTokens: 3 });
  });

  it("keeps the worst-case hold (usage null) when the figures do not add up", async () => {
    const usageOf = async (usageMetadata: Record<string, unknown>) =>
      (
        await new GeminiProvider("k".repeat(20), "m-1", () =>
          ok({ candidates: geminiReply.candidates, usageMetadata }),
        ).generate({ system: "s", prompt: "p" })
      ).usage;

    // The total is more than the parts: something unreported was billed.
    expect(
      await usageOf({
        promptTokenCount: 12,
        candidatesTokenCount: 3,
        totalTokenCount: 90,
      }),
    ).toBeNull();
    // A thinking figure that is not a whole number cannot be trusted.
    expect(
      await usageOf({
        promptTokenCount: 12,
        candidatesTokenCount: 3,
        thoughtsTokenCount: "many",
      }),
    ).toBeNull();
  });

  it("does not invent usage when the provider reports none", async () => {
    const provider = new GeminiProvider("k".repeat(20), "m-1", () =>
      ok({ candidates: geminiReply.candidates }),
    );
    expect(
      (await provider.generate({ system: "s", prompt: "p" })).usage,
    ).toBeNull();
  });

  it.each([
    [429, "rate_limited"],
    [401, "rejected"],
    [400, "rejected"],
    [503, "unavailable"],
  ])("maps status %i to %s without echoing the body", async (status, kind) => {
    const provider = new GeminiProvider("k".repeat(20), "m-1", () =>
      ok({ error: { message: "SECRET-IN-BODY" } }, status),
    );
    const error = (await provider
      .generate({ system: "s", prompt: "p" })
      .catch((e: unknown) => e)) as ProviderError;
    expect(error.kind).toBe(kind);
    expect(error.message).not.toContain("SECRET-IN-BODY");
  });

  it("maps a network failure and a timeout", async () => {
    const down = new GeminiProvider("k".repeat(20), "m", () =>
      Promise.reject(new TypeError("fetch failed")),
    );
    expect(
      (
        (await down
          .generate({ system: "s", prompt: "p" })
          .catch((e) => e)) as ProviderError
      ).kind,
    ).toBe("unavailable");
    const slow = new GeminiProvider("k".repeat(20), "m", () =>
      Promise.reject(Object.assign(new Error("t"), { name: "TimeoutError" })),
    );
    expect(
      (
        (await slow
          .generate({ system: "s", prompt: "p" })
          .catch((e) => e)) as ProviderError
      ).kind,
    ).toBe("timeout");
  });

  it("rejects an empty or non-JSON reply as a bad response", async () => {
    const empty = new GeminiProvider("k".repeat(20), "m", () =>
      ok({ candidates: [{ content: { parts: [{ text: "  " }] } }] }),
    );
    expect(
      (
        (await empty
          .generate({ system: "s", prompt: "p" })
          .catch((e) => e)) as ProviderError
      ).kind,
    ).toBe("bad_response");
    const html = new GeminiProvider("k".repeat(20), "m", () =>
      Promise.resolve(new Response("<html>", { status: 200 })),
    );
    expect(
      (
        (await html
          .generate({ system: "s", prompt: "p" })
          .catch((e) => e)) as ProviderError
      ).kind,
    ).toBe("bad_response");
  });
});
