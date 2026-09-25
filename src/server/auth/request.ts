import { SESSION_COOKIE } from "./session-token";

/**
 * Read the session token out of a request's `Cookie` header.
 *
 * Hand-parsed rather than pulled from `next/headers`, because `src/server/**`
 * may not import `next` — an ESLint rule enforces it. That boundary is what
 * lets the same services back an HTTP route, a job, or a future mobile API;
 * a cookie is just a header, and this is the whole of the parsing needed.
 */
export function sessionTokenFromRequest(request: Request): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;

    const name = part.slice(0, separator).trim();
    if (name !== SESSION_COOKIE) continue;

    const value = part.slice(separator + 1).trim();
    return value ? decodeURIComponent(value) : undefined;
  }

  return undefined;
}
