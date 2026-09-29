import { cookies } from "next/headers";

import { currentActor } from "@/lib/current-actor";
import { requireUser } from "@/server/auth/context";
import { SESSION_COOKIE } from "@/server/auth/session-token";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AuthService } from "@/server/services/auth.service";

export const dynamic = "force-dynamic";

const auth = new AuthService();

/**
 * Sign out of every session on this account: every browser, and every
 * native app's bearer token (D-0024). What someone does after losing a
 * phone; a token otherwise lives 30 days.
 */
export const POST = withErrorHandling(async () => {
  const user = requireUser(await currentActor());
  await auth.signOutEverywhere(user.userId);

  const store = await cookies();
  store.delete(SESSION_COOKIE);

  return jsonOk({ signedOut: true });
});
