import { cookies } from "next/headers";

import { setLocaleCookie } from "@/lib/locale-server";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/server/auth/session-token";
import { clientIp } from "@/server/http/client-ip";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AdminAuthService } from "@/server/services/admin-auth.service";

export const dynamic = "force-dynamic";

const admins = new AdminAuthService();

/**
 * Administrator sign-in, step two (D-0052): the challenge plus an authenticator
 * code or a one-time recovery code. The only place an administrator session is
 * made. The token goes into an httpOnly cookie that ends within 8 hours; it is
 * never in the body, and an administrator session is not accepted as a bearer
 * token (`AuthService.actorFromCarriers`).
 */
export const POST = withErrorHandling(async (request: Request) => {
  const session = await admins.verifySecondStep(await readJsonBody(request), {
    userAgent: request.headers.get("user-agent") ?? undefined,
    clientIp: clientIp(request),
  });

  const store = await cookies();
  store.set(
    SESSION_COOKIE,
    session.token,
    sessionCookieOptions(session.expiresAt.getTime() - Date.now()),
  );
  await setLocaleCookie(session.preferredLocale);

  return jsonOk(
    { userId: session.userId, role: "admin" as const },
    { headers: { "Cache-Control": "no-store", Pragma: "no-cache" } },
  );
});
