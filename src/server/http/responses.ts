import {
  AppError,
  payloadTooLarge,
  validationFailed,
  type AppErrorCode,
} from "@/server/errors";
import { reportError } from "@/server/observability/error-reporter";

/**
 * HTTP adapter for the service layer.
 *
 * This file is the ONLY place that knows about status codes. Services throw
 * `AppError`; this translates. Keeping it here means the same services can be
 * exposed over a different transport for the mobile apps.
 */

const STATUS_BY_CODE: Record<AppErrorCode, number> = {
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  validation_failed: 422,
  conflict: 409,
  rate_limited: 429,
  payload_too_large: 413,
  unavailable: 503,
  internal: 500,
};

export interface ApiErrorBody {
  error: { code: AppErrorCode; message: string; details?: unknown };
}

export function jsonOk<T>(data: T, init?: ResponseInit): Response {
  return Response.json({ data }, { status: 200, ...init });
}

export function jsonCreated<T>(data: T): Response {
  return Response.json({ data }, { status: 201 });
}

export function jsonError(error: AppError): Response {
  const body: ApiErrorBody = {
    error: {
      code: error.code,
      message: error.publicMessage,
      ...(error.details === undefined ? {} : { details: error.details }),
    },
  };
  return Response.json(body, { status: STATUS_BY_CODE[error.code] });
}

/**
 * The request body as parsed JSON, or a 422 if it is not JSON.
 *
 * Use this instead of `request.json()` in every route. A malformed body is
 * the client's mistake, but `request.json()` throws a bare SyntaxError that
 * `withErrorHandling` can only treat as unexpected, so it came back as a 500.
 * The value is `unknown` on purpose: the service's Zod schema decides what
 * shape is acceptable.
 */
export async function readJsonBody(request: Request): Promise<unknown> {
  // Every body this API takes is a few fields. The cap stops a megabyte of
  // JSON being parsed (and a long password being hashed) for nothing.
  const text = await readCappedText(request);
  try {
    return JSON.parse(text);
  } catch {
    throw validationFailed("The request body must be valid JSON.");
  }
}

/** The largest JSON request body the API reads: 64 KiB. */
export const MAX_JSON_BODY_BYTES = 64 * 1024;

/**
 * The request body as text, refusing more than `MAX_JSON_BODY_BYTES` with a
 * 413. `Content-Length` can be absent (chunked) or wrong, so the bytes actually
 * read are counted, not the header. Every route that reads a body uses this.
 */
export async function readCappedText(request: Request): Promise<string> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_JSON_BODY_BYTES) {
    throw payloadTooLarge();
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > MAX_JSON_BODY_BYTES) {
      await reader.cancel();
      throw payloadTooLarge();
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * Whether a request came from a page on this site, judged by its `Origin`.
 *
 * For routes that act on a plain form post without needing a session (the
 * language switch): SameSite cookies do not protect those, so another site
 * could otherwise submit to them from a hidden form. Browsers send `Origin`
 * on every cross-site POST and a page cannot forge it. A request with no
 * `Origin` at all is not from a browser form and carries no victim's
 * cookies, so it is allowed.
 *
 * Compared by host, taking the proxy's `x-forwarded-host` when present,
 * because behind a proxy the `Host` the app sees is the internal one.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return true;

  // A proxy chain may list several hosts; the first is the one the browser
  // asked for.
  const host = (
    request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  )
    ?.split(",")[0]
    ?.trim();
  if (!host) return false;

  try {
    const from = new URL(origin);
    // Parsed with the origin's own scheme, so "bk.example:443" and
    // "bk.example" compare equal for https, as they are the same host.
    return new URL(`${from.protocol}//${host}`).host === from.host;
  } catch {
    // "null" (a sandboxed or file:// page) and anything else unparseable.
    return false;
  }
}

/**
 * Wraps a route handler so that unexpected throws never leak internals.
 *
 * An unknown error is logged server-side and returned as a generic 500 — the
 * client is never told the stack trace, the SQL, or the table name.
 */
export function withErrorHandling<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response>,
): (...args: Args) => Promise<Response> {
  return async (...args: Args) => {
    try {
      return await handler(...args);
    } catch (caught) {
      if (caught instanceof AppError) {
        // A fault on our side that a service chose to name (a catalogue row
        // that cannot be used) is still a 500 nobody will see unless it is
        // logged. The cause goes to the log only: `jsonError` sends the client
        // the generic sentence and nothing else, and no personal data is in it.
        if (caught.code === "internal") {
          console.error("[api] internal error", describeForLog(caught));
          await reportError(caught, apiContext(args[0]));
        }
        return jsonError(caught);
      }

      console.error("[api] unhandled error", describeForLog(caught));
      await reportError(caught, apiContext(args[0]));
      return Response.json(
        {
          error: {
            code: "internal" as const,
            message: "Something went wrong. Please try again.",
          },
        },
        { status: 500 },
      );
    }
  };
}

/** Method and path of the request a route handler was given, when it was one. */
function apiContext(first: unknown): {
  kind: string;
  method?: string;
  path?: string;
} {
  if (!(first instanceof Request)) return { kind: "api" };
  let path: string | undefined;
  try {
    path = new URL(first.url).pathname;
  } catch {
    path = undefined;
  }
  return { kind: "api", method: first.method, path };
}

/**
 * What goes in the log for an unexpected error.
 *
 * A failed database query's message is the SQL and its parameters, and the
 * parameters are what people typed: an email, a note, a name. Logging the error
 * as it is would put them in the log, against `docs/SECURITY.md`. For those
 * errors only the kind, the Postgres code and the constraint name are kept,
 * which is what is needed to diagnose them; any other error is logged whole.
 */
export function describeForLog(error: unknown): unknown {
  if (!error || typeof error !== "object") return error;
  const record = error as {
    name?: string;
    message?: string;
    query?: unknown;
    params?: unknown;
    cause?: { code?: string; constraint_name?: string; severity?: string };
  };
  const looksLikeQuery =
    "query" in record ||
    "params" in record ||
    (typeof record.message === "string" &&
      record.message.startsWith("Failed query"));
  if (!looksLikeQuery) return error;
  return {
    name: record.name ?? "Error",
    summary: "database query failed; SQL and parameters withheld",
    postgresCode: record.cause?.code,
    constraint: record.cause?.constraint_name,
  };
}
