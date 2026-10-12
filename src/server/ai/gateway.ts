import type { ZodType } from "zod";

import {
  ProviderError,
  type ModelProvider,
  type ModelRequest,
  type ModelResult,
  type ProviderFailure,
} from "./provider";

/**
 * The model gateway (D-0046): the one place every agent's model call goes
 * through. It adds, around ANY provider:
 *
 *  - a daily token budget (a refusal, not a surprise bill);
 *  - one bounded retry for a rate limit, timeout or outage, with a pause;
 *  - a record of every call (tokens as the provider reported them; a cost only
 *    when prices were configured, never guessed);
 *  - validated structured output with one corrective retry;
 *  - nothing else: it does not decide what an agent may ask, and it never sees
 *    more than the request it is handed. Minimising what goes in is the
 *    caller's job; the gateway never logs prompts or replies.
 *
 * With no model configured it fails at once with `unavailable` and records
 * nothing, so a missing key costs nothing and shows up as exactly that.
 */

export type UsageOutcome =
  | "ok"
  | "rate_limited"
  | "timeout"
  | "rejected"
  | "bad_response"
  | "unavailable"
  | "over_budget"
  | "invalid_output";

export interface UsageRecord {
  agentKey: string | null;
  purpose: string;
  provider: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostMicroUsd: number | null;
  outcome: UsageOutcome;
  latencyMs: number;
}

export interface UsageStore {
  record(row: UsageRecord): Promise<void>;
  /** Total tokens (input + output) recorded since `since`. */
  tokensSince(since: Date): Promise<number>;
}

export interface GatewayConfig {
  /** Most tokens per UTC day across all agents. Unset: no cap. */
  dailyTokenLimit?: number;
  /** US dollars per million tokens. Both needed for a cost estimate. */
  inputUsdPerMTok?: number;
  outputUsdPerMTok?: number;
  /** Extra attempts after the first for a retryable failure. Default 1. */
  maxRetries?: number;
  /** Pause before a retry. Default 800 ms. */
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
}

export interface CallContext {
  agentKey?: string | null;
  /** What the call is for, e.g. `advisor.reword`. Appears in usage. */
  purpose: string;
}

const RETRYABLE: readonly ProviderFailure[] = [
  "rate_limited",
  "timeout",
  "unavailable",
];

/** Millionths of a US dollar, or null when prices or usage are missing. */
export function estimateCostMicroUsd(
  usage: { inputTokens: number; outputTokens: number } | null,
  inputUsdPerMTok: number | undefined,
  outputUsdPerMTok: number | undefined,
): number | null {
  if (
    !usage ||
    inputUsdPerMTok === undefined ||
    outputUsdPerMTok === undefined
  ) {
    return null;
  }
  // $/M tokens equals micro-dollars per token.
  return Math.round(
    usage.inputTokens * inputUsdPerMTok + usage.outputTokens * outputUsdPerMTok,
  );
}

export function startOfUtcDay(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

/** Pull the JSON object out of a reply that may be wrapped in a code fence. */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return JSON.parse(fenced ? fenced[1] : trimmed);
}

export class ModelGateway {
  constructor(
    private readonly provider: ModelProvider,
    private readonly store: UsageStore,
    private readonly config: GatewayConfig = {},
  ) {}

  get id(): ModelProvider["id"] {
    return this.provider.id;
  }

  get isMock(): boolean {
    return this.provider.isMock;
  }

  private now(): Date {
    return (this.config.now ?? (() => new Date()))();
  }

  private async pause(ms: number): Promise<void> {
    await (this.config.sleep ?? ((n) => new Promise((r) => setTimeout(r, n))))(
      ms,
    );
  }

  private async log(
    context: CallContext,
    outcome: UsageOutcome,
    result: ModelResult | null,
    startedMs: number,
  ): Promise<void> {
    await this.store
      .record({
        agentKey: context.agentKey ?? null,
        purpose: context.purpose,
        provider: this.provider.id,
        model: result?.model ?? "unknown",
        inputTokens: result?.usage?.inputTokens ?? null,
        outputTokens: result?.usage?.outputTokens ?? null,
        estimatedCostMicroUsd: estimateCostMicroUsd(
          result?.usage ?? null,
          this.config.inputUsdPerMTok,
          this.config.outputUsdPerMTok,
        ),
        outcome,
        latencyMs: Math.max(0, Date.now() - startedMs),
      })
      // Recording must never turn a good answer into a failure.
      .catch(() => undefined);
  }

  /** One model call with the budget, a bounded retry and a usage record. */
  async generate(
    request: ModelRequest,
    context: CallContext,
  ): Promise<ModelResult> {
    // No model: nothing to spend, nothing to record.
    if (this.provider.id === "unavailable") {
      return this.provider.generate(request);
    }

    const limit = this.config.dailyTokenLimit;
    if (limit !== undefined) {
      const used = await this.store.tokensSince(startOfUtcDay(this.now()));
      if (used >= limit) {
        await this.log(context, "over_budget", null, Date.now());
        throw new ProviderError(
          "over_budget",
          "The daily model budget has been used.",
        );
      }
    }

    const retries = Math.max(0, this.config.maxRetries ?? 1);
    for (let attempt = 0; ; attempt += 1) {
      const started = Date.now();
      try {
        const result = await this.provider.generate(request);
        await this.log(context, "ok", result, started);
        return result;
      } catch (error) {
        const kind: ProviderFailure =
          error instanceof ProviderError ? error.kind : "unavailable";
        await this.log(context, kind as UsageOutcome, null, started);
        if (attempt < retries && RETRYABLE.includes(kind)) {
          await this.pause((this.config.retryDelayMs ?? 800) * (attempt + 1));
          continue;
        }
        throw error instanceof ProviderError
          ? error
          : new ProviderError("unavailable", "The model could not be reached.");
      }
    }
  }

  /**
   * A reply that must be JSON of a known shape. Parsed and checked against
   * `schema`; if it is not valid, ONE corrective retry names only which fields
   * were wrong (never the reply itself), then it gives up with `bad_response`.
   */
  async generateStructured<T>(
    request: ModelRequest,
    schema: ZodType<T>,
    context: CallContext,
  ): Promise<{ data: T; result: ModelResult }> {
    let prompt = request.prompt;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const result = await this.generate(
        { ...request, prompt, json: true },
        context,
      );
      let problem: string;
      try {
        const parsed = schema.safeParse(extractJson(result.text));
        if (parsed.success) return { data: parsed.data, result };
        problem = parsed.error.issues
          .slice(0, 5)
          .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
          .join("; ");
      } catch {
        problem = "the reply was not valid JSON";
      }
      await this.log(context, "invalid_output", null, Date.now());
      prompt = `${request.prompt}\n\nYour previous reply was rejected: ${problem}. Reply with valid JSON only, in the exact shape requested.`;
    }
    throw new ProviderError(
      "bad_response",
      "The model's reply did not match the expected shape.",
    );
  }

  /**
   * This gateway as a plain `ModelProvider` bound to an agent and a purpose, so
   * code written against the provider interface gains the budget, the retry
   * and the usage record without changing.
   */
  asProvider(context: CallContext): ModelProvider {
    return {
      id: this.provider.id,
      isMock: this.provider.isMock,
      generate: (request) => this.generate(request, context),
    };
  }
}
