/**
 * The model-provider abstraction for the AI agents (D-0037).
 *
 * An agent never imports a vendor SDK. It asks a `ModelProvider` for text, and
 * is told plainly when there is none. Three providers exist and say what they are:
 *
 *  - `GeminiProvider`: calls Google's Gemini API. Used only when a key is set.
 *    Being configured is NOT being verified: the integration check (a real call)
 *    decides that, and its result is stored.
 *  - `MockProvider`: for tests and development only. `isMock` is true, and
 *    anything it returns is labelled so by whoever shows it.
 *  - `UnavailableProvider`: no key, no model. Every call throws
 *    `ProviderUnavailableError`, which the agents turn into a plain-language
 *    fallback instead of an invented answer.
 *
 * Nothing here decides what an agent may do or believes what the model says:
 * grounding and validation of model output belong to the agent that uses it.
 */

/** What a request may produce when the caller does not say. One number for the provider and the budget. */
export const DEFAULT_MAX_OUTPUT_TOKENS = 800;

export interface ModelRequest {
  /** Instructions. Never put customer text here. */
  system: string;
  /** The task, with any untrusted text clearly delimited as data. */
  prompt: string;
  maxOutputTokens?: number;
  /** Ask for a JSON document. The caller still validates it. */
  json?: boolean;
}

export interface ModelResult {
  text: string;
  /** `null` when the provider did not report usage. Never estimated. */
  usage: { inputTokens: number; outputTokens: number } | null;
  /** The model the provider says it used. */
  model: string;
}

export type ProviderId = "gemini" | "mock" | "unavailable";

export interface ModelProvider {
  readonly id: ProviderId;
  readonly isMock: boolean;
  generate(request: ModelRequest): Promise<ModelResult>;
}

export type ProviderFailure =
  | "unavailable" // no provider is configured
  | "timeout"
  | "rate_limited"
  | "rejected" // the provider refused the request (bad key, bad model, blocked)
  | "bad_response" // the reply was not usable
  | "over_budget"; // the daily token budget is used (raised by the gateway)

/** Always safe to show an administrator: it carries a kind, never a key or a body. */
export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderFailure,
    message: string,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export class UnavailableProvider implements ModelProvider {
  readonly id = "unavailable" as const;
  readonly isMock = false;
  async generate(): Promise<ModelResult> {
    throw new ProviderError("unavailable", "No model provider is configured.");
  }
}

export class MockProvider implements ModelProvider {
  readonly id = "mock" as const;
  readonly isMock = true;
  readonly calls: ModelRequest[] = [];
  constructor(
    private readonly respond: (
      request: ModelRequest,
    ) => string | Promise<string> = () => "{}",
  ) {}
  async generate(request: ModelRequest): Promise<ModelResult> {
    this.calls.push(request);
    return {
      text: await this.respond(request),
      usage: null,
      model: "mock",
    };
  }
}

const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta";
const TIMEOUT_MS = 20_000;

export class GeminiProvider implements ModelProvider {
  readonly id = "gemini" as const;
  readonly isMock = false;

  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async generate(request: ModelRequest): Promise<ModelResult> {
    let response: Response;
    try {
      response = await this.fetchImpl(
        `${GEMINI_ENDPOINT}/models/${encodeURIComponent(this.model)}:generateContent`,
        {
          method: "POST",
          // The key travels in a header, never in the URL, so it cannot end up
          // in a logged address.
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": this.apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: request.system }] },
            contents: [{ role: "user", parts: [{ text: request.prompt }] }],
            generationConfig: {
              maxOutputTokens:
                request.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
              temperature: 0.2,
              ...(request.json ? { responseMimeType: "application/json" } : {}),
            },
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
          // Never follow a redirect with the key header attached.
          redirect: "error",
        },
      );
    } catch (error) {
      const timedOut =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      throw new ProviderError(
        timedOut ? "timeout" : "unavailable",
        timedOut
          ? "The model did not answer in time."
          : "The model could not be reached.",
      );
    }

    if (response.status === 429) {
      throw new ProviderError("rate_limited", "The model is rate limited.");
    }
    if (!response.ok) {
      // The status only. The body can echo the request.
      throw new ProviderError(
        response.status >= 500 ? "unavailable" : "rejected",
        `The model provider answered with status ${response.status}.`,
      );
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new ProviderError("bad_response", "The reply was not JSON.");
    }
    const parsed = body as {
      candidates?: { content?: { parts?: { text?: unknown }[] } }[];
      usageMetadata?: {
        promptTokenCount?: unknown;
        candidatesTokenCount?: unknown;
        thoughtsTokenCount?: unknown;
        totalTokenCount?: unknown;
      };
      modelVersion?: unknown;
    };
    const text = (parsed.candidates?.[0]?.content?.parts ?? [])
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("");
    if (!text.trim()) {
      throw new ProviderError("bad_response", "The reply had no text.");
    }
    return {
      text,
      usage: usageFrom(parsed.usageMetadata),
      model:
        typeof parsed.modelVersion === "string"
          ? parsed.modelVersion
          : this.model,
    };
  }
}

/**
 * What the provider says it billed, or null when it cannot be trusted (the
 * gateway then keeps its worst-case hold instead of settling smaller, D-0059).
 * Thinking tokens are billed as output but are not in `candidatesTokenCount`,
 * so they are added; and when the provider's own total is more than the parts
 * add up to, something unreported was billed and the figures are not used.
 */
function usageFrom(
  meta:
    | {
        promptTokenCount?: unknown;
        candidatesTokenCount?: unknown;
        thoughtsTokenCount?: unknown;
        totalTokenCount?: unknown;
      }
    | undefined,
): { inputTokens: number; outputTokens: number } | null {
  const input = meta?.promptTokenCount;
  const visible = meta?.candidatesTokenCount;
  if (!Number.isInteger(input) || !Number.isInteger(visible)) return null;
  const thoughts = meta?.thoughtsTokenCount;
  if (thoughts !== undefined && !Number.isInteger(thoughts)) return null;
  const output = (visible as number) + ((thoughts as number | undefined) ?? 0);
  const total = meta?.totalTokenCount;
  if (total !== undefined) {
    if (!Number.isInteger(total)) return null;
    if ((total as number) !== (input as number) + output) return null;
  }
  return { inputTokens: input as number, outputTokens: output };
}
