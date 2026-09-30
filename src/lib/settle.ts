/**
 * Helpers for page chrome that must never take a page down.
 *
 * A count in the header is a decoration. A query behind it that throws (a
 * dropped connection, a migration a minute behind the deploy) must not turn
 * into an error page for every route: a failure in the ROOT layout is not
 * caught by `app/error.tsx`, it replaces the whole document. So the header
 * reads its extras with `Promise.allSettled` and falls back with `settle`.
 */

/**
 * What to log about a failure: its class and, where it has one, its error
 * code (Drizzle wraps the driver's error, and Postgres puts its SQLSTATE on
 * the cause).
 *
 * Never the message. A wrapped database error's message contains the failed
 * SQL and its parameters, which include user ids.
 */
export function describeFailure(reason: unknown): string {
  if (!(reason instanceof Error)) return typeof reason;

  let code: string | undefined;
  let current: unknown = reason;
  // The cause chain is short; bounded anyway so a cycle cannot loop.
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    const candidate = (current as { code?: unknown }).code;
    if (typeof candidate === "string" && candidate.length <= 32) {
      code = candidate;
      break;
    }
    current = current.cause;
  }
  return code ? `${reason.name} ${code}` : reason.name;
}

/**
 * The value of a settled promise, or `fallback` (logging `what` and the
 * failure's class and code) if it was rejected.
 */
export function settle<T>(
  result: PromiseSettledResult<T>,
  fallback: T,
  what: string,
  log: (message: string) => void = (message) => console.error(message),
): T {
  if (result.status === "fulfilled") return result.value;
  log(
    `${what} failed, rendering without it: ${describeFailure(result.reason)}`,
  );
  return fallback;
}
