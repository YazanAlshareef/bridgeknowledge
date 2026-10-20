import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { clientIp } from "@/server/http/client-ip";
import { AuthService } from "@/server/services/auth.service";

export const dynamic = "force-dynamic";

const auth = new AuthService();

/**
 * Sign in and receive the session token in the body, for a native app
 * (D-0024).
 *
 * The same `AuthService.signIn` as `/api/v1/auth/login`, with the same
 * per-email rate limit and the same session row. The difference is the
 * carrier: no cookie is set; the app stores the token itself and sends it
 * back as `Authorization: Bearer <token>`. `POST /api/v1/auth/logout` with
 * that header revokes it.
 *
 * A browser should use `/login`. A token in page JavaScript is readable by
 * any script on the page; the `httpOnly` cookie is not.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const session = await auth.signIn(await readJsonBody(request), {
    userAgent: request.headers.get("user-agent") ?? undefined,
    clientIp: clientIp(request),
  });

  return jsonOk(
    {
      token: session.token,
      tokenType: "Bearer",
      expiresAt: session.expiresAt.toISOString(),
      userId: session.userId,
      role: session.role,
      preferredLocale: session.preferredLocale,
    },
    // A credential in a response body must never be cached (RFC 6749 5.1;
    // found in review).
    { headers: { "Cache-Control": "no-store", Pragma: "no-cache" } },
  );
});
