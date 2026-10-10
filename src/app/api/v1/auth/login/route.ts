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
import { clientIp } from "@/server/http/client-ip";
import { AuthService } from "@/server/services/auth.service";

export const dynamic = "force-dynamic";

const auth = new AuthService();

export const POST = withErrorHandling(async (request: Request) => {
  const session = await auth.signIn(await readJsonBody(request), {
    userAgent: request.headers.get("user-agent") ?? undefined,
    clientIp: clientIp(request),
  });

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
