import { cookies } from "next/headers";

import type { Actor } from "@/server/auth/context";
import { SESSION_COOKIE } from "@/server/auth/session-token";
import { AuthService } from "@/server/services/auth.service";

const auth = new AuthService();

/**
 * The `Actor` for the current server render.
 *
 * Lives outside `src/server/**` because it reads `next/headers`, which that
 * directory may not import. Route handlers use
 * `sessionTokenFromRequest(request)` instead — same service underneath, a
 * different way of getting at the cookie.
 *
 * Returns the anonymous actor when nobody is signed in. A page that requires
 * a user calls `requireUser` on the result, or redirects.
 */
export async function currentActor(): Promise<Actor> {
  const store = await cookies();
  return auth.actorFromToken(store.get(SESSION_COOKIE)?.value);
}
