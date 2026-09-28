import { AppError, validationFailed, type AppErrorCode } from "@/server/errors";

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
  try {
    return await request.json();
  } catch {
    throw validationFailed("The request body must be valid JSON.");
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
      if (caught instanceof AppError) return jsonError(caught);

      console.error("[api] unhandled error", caught);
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
