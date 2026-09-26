import { cookies } from "next/headers";

import { SESSION_COOKIE } from "@/server/auth/session-token";
import { sessionTokenFromRequest } from "@/server/auth/request";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AuthService } from "@/server/services/auth.service";

export const dynamic = "force-dynamic";

const auth = new AuthService();

export const POST = withErrorHandling(async (request: Request) => {
  await auth.signOut(sessionTokenFromRequest(request));

  // Clear the cookie even if the token was already unknown: the caller asked
  // to be signed out, and leaving a dead cookie in place is confusing.
  const store = await cookies();
  store.delete(SESSION_COOKIE);

  return jsonOk({ signedOut: true });
});
