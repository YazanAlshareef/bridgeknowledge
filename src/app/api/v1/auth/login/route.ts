import { cookies } from "next/headers";

import { setLocaleCookie } from "@/lib/locale-server";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/server/auth/session-token";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AuthService } from "@/server/services/auth.service";

export const dynamic = "force-dynamic";

const auth = new AuthService();

export const POST = withErrorHandling(async (request: Request) => {
  const session = await auth.signIn(
    await readJsonBody(request),
    request.headers.get("user-agent") ?? undefined,
  );

  const store = await cookies();
  store.set(
    SESSION_COOKIE,
    session.token,
    sessionCookieOptions(session.expiresAt.getTime() - Date.now()),
  );
  // The account's language, so it follows the account to this browser.
  await setLocaleCookie(session.preferredLocale);

  return jsonOk({ userId: session.userId, role: session.role });
});
