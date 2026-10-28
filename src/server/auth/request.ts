import { SESSION_COOKIE } from "./session-token";

/**
 * The session tokens a request carries, in the order to try them (D-0024).
 *
 * Two carriers for the same kind of token:
 *
 * - the `bk_session` cookie, which a browser sends by itself; and
 * - `Authorization: Bearer <token>`, for a native app, which gets its token
 *   from `POST /api/v1/auth/token`.
 *
 * The cookie comes first, and the caller moves on to the bearer token when
 * the cookie does not resolve to a session (`AuthService.actorFromCarriers`).
 * Taking only the first one let a stale cookie, kept by a native HTTP
 * client's cookie jar, hide a valid bearer token (found in review).
 *
 * Hand-parsed rather than pulled from `next/headers`, because `src/server/**`
 * may not import `next` — an ESLint rule enforces it. That boundary is what
 * lets the same services back an HTTP route, a job, or a mobile API.
 */
export function sessionTokensFromRequest(request: Request): string[] {
  const tokens = [
    sessionCookieFromHeader(request.headers.get("cookie")),
    bearerTokenFromHeader(request.headers.get("authorization")),
  ].filter((token): token is string => Boolean(token));
  return [...new Set(tokens)];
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
    if (!value) return undefined;
    // A broken escape makes decodeURIComponent throw. A cookie nobody could
    // have been issued is simply no session, never a 500.
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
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
