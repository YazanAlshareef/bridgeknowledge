import { cookies, headers } from "next/headers";

import type { Actor } from "@/server/auth/context";
import { bearerTokenFromHeader } from "@/server/auth/request";
import { SESSION_COOKIE } from "@/server/auth/session-token";
import { AuthService } from "@/server/services/auth.service";

const auth = new AuthService();

/**
 * The `Actor` for the current request: a page render or a route handler.
 *
 * Lives outside `src/server/**` because it reads `next/headers`, which that
 * directory may not import.
 *
 * The session cookie is read first; without one, an
 * `Authorization: Bearer <token>` header is accepted, so a native app can
 * call every `/api/v1/` route with the token from `POST /api/v1/auth/token`
 * (D-0024). Same rule as `sessionTokensFromRequest`, which the auth routes use.
 *
 * Returns the anonymous actor when nobody is signed in. A page that requires
 * a user calls `requireUser` on the result, or redirects.
 */
export async function currentActor(): Promise<Actor> {
  const store = await cookies();
  // Cookie first, then the bearer token when the cookie is not a live
  // session: a stale cookie must not hide a valid token (found in review).
  return auth.actorFromTokens([
    store.get(SESSION_COOKIE)?.value,
    bearerTokenFromHeader((await headers()).get("authorization")),
  ]);
}
