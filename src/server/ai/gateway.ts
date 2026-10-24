import type { ZodType } from "zod";

import {
  DEFAULT_MAX_OUTPUT_TOKENS,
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
 *  - a daily token budget (a refusal, not a surprise bill). Each attempt HOLDS
 *    its worst case (input / 3 plus the output it asked for) before it calls,
 *    in one atomic step with the check, and settles to the real figures after.
 *    So parallel calls cannot all pass the check and then spend: committed
 *    spend for the day stays within the limit except where the input estimate
 *    is too low (see D-0059). A failed call, or one that reported no usage,
 *    keeps its hold: spend is never unrecorded;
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
  /**
   * Atomically: if the tokens recorded since `since` plus this row's would pass
   * `limit`, store nothing and return null; otherwise store the row (the hold)
   * and return its id. No `limit` means no cap. Two parallel callers must never
   * both be told yes for room that only one of them fits in.
   */
  reserve(
    since: Date,
    limit: number | undefined,
    row: UsageRecord,
  ): Promise<string | number | null>;
  /** Replace a hold with what the call actually was. */
  settle(id: string | number, row: UsageRecord): Promise<void>;
}

/** Tokens for one model call, as figures the budget can add. */
export interface TokenFigures {
  inputTokens: number;
  outputTokens: number;
}

/** Used when nobody sets GEMINI_DAILY_TOKEN_LIMIT and a model is configured (D-0059). */
export const DEFAULT_DAILY_TOKEN_LIMIT = 50_000;

/** The effective daily limit, and whether it is the built-in default. */
export function resolveDailyTokenLimit(configured: number | undefined): {
  limit: number;
  isDefault: boolean;
} {
  return configured === undefined
    ? { limit: DEFAULT_DAILY_TOKEN_LIMIT, isDefault: true }
    : { limit: configured, isDefault: false };
}

/**
 * The most a call can cost, for the hold. Input is characters / 3 (a token is
 * about 4 characters of English, fewer for other scripts, so this errs high);
 * output is what the caller allowed.
 */
export function estimateTokens(
  request: Pick<ModelRequest, "system" | "prompt" | "maxOutputTokens">,
): TokenFigures {
  return {
    inputTokens: Math.ceil((request.system.length + request.prompt.length) / 3),
    outputTokens: request.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
  };
}

export interface GatewayConfig {
  /** Most tokens per UTC day across all agents. Unset: no cap (the app always sets one). */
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

  /**
   * The row for a call. Tokens are the provider's when it reported them,
   * otherwise `held` (the estimate), so a call that failed or reported nothing
   * still counts. A cost comes only from reported tokens, never from a guess.
   */
  private row(
    context: CallContext,
    outcome: UsageOutcome,
    result: ModelResult | null,
    startedMs: number,
    held: TokenFigures | null,
  ): UsageRecord {
    const counted = result?.usage ?? held;
    return {
      agentKey: context.agentKey ?? null,
      purpose: context.purpose,
      provider: this.provider.id,
      model: result?.model ?? "unknown",
      inputTokens: counted?.inputTokens ?? null,
      outputTokens: counted?.outputTokens ?? null,
      estimatedCostMicroUsd: estimateCostMicroUsd(
        result?.usage ?? null,
        this.config.inputUsdPerMTok,
        this.config.outputUsdPerMTok,
      ),
      outcome,
      latencyMs: Math.max(0, Date.now() - startedMs),
    };
  }

  private async log(
    context: CallContext,
    outcome: UsageOutcome,
    startedMs: number,
  ): Promise<void> {
    await this.store
      .record(this.row(context, outcome, null, startedMs, null))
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

    const held = estimateTokens(request);
    const retries = Math.max(0, this.config.maxRetries ?? 1);
    for (let attempt = 0; ; attempt += 1) {
      // Every attempt is a call that can spend, so every attempt holds room.
      const hold = await this.store.reserve(
        startOfUtcDay(this.now()),
        this.config.dailyTokenLimit,
        this.row(context, "unavailable", null, Date.now(), held),
      );
      if (hold === null) {
        await this.log(context, "over_budget", Date.now());
        throw new ProviderError(
          "over_budget",
          "The daily model budget has been used.",
        );
      }
      const settle = (
        outcome: UsageOutcome,
        result: ModelResult | null,
        startedMs: number,
      ) =>
        this.store
          .settle(hold, this.row(context, outcome, result, startedMs, held))
          // If this fails the hold stands, which over-counts and never under-counts.
          .catch(() => undefined);

      const started = Date.now();
      try {
        const result = await this.provider.generate(request);
        await settle("ok", result, started);
        return result;
      } catch (error) {
        const kind: ProviderFailure =
          error instanceof ProviderError ? error.kind : "unavailable";
        await settle(kind as UsageOutcome, null, started);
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
      await this.log(context, "invalid_output", Date.now());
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
