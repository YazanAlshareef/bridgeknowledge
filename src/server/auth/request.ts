import { SESSION_COOKIE } from "./session-token";

/**
 * Read the session token out of a request (D-0024).
 *
 * Two carriers for the same token:
 *
 * - the `bk_session` cookie, which a browser sends by itself; and
 * - `Authorization: Bearer <token>`, for a native app, which has no cookie
 *   jar worth relying on and gets its token from `POST /api/v1/auth/token`.
 *
 * The cookie wins when both are present. A browser only ever has the cookie,
 * so the order matters only to a client sending both, and then the
 * browser-managed one is the one the rest of the site agrees with.
 *
 * Hand-parsed rather than pulled from `next/headers`, because `src/server/**`
 * may not import `next` — an ESLint rule enforces it. That boundary is what
 * lets the same services back an HTTP route, a job, or a mobile API.
 */
export function sessionTokenFromRequest(request: Request): string | undefined {
  return (
    sessionCookieFromHeader(request.headers.get("cookie")) ??
    bearerTokenFromHeader(request.headers.get("authorization"))
  );
}

/** The session cookie's value from a raw `Cookie` header, if it is there. */
export function sessionCookieFromHeader(
  header: string | null,
): string | undefined {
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

// RFC 6750: the scheme is case-insensitive; the token is one run of
// non-space characters. Anything else (Basic, a bare token) is not ours.
const BEARER = /^Bearer\s+(\S+)\s*$/i;

/** The token from an `Authorization: Bearer <token>` header, if any. */
export function bearerTokenFromHeader(
  header: string | null,
): string | undefined {
  if (!header) return undefined;
  return BEARER.exec(header)?.[1];
}
