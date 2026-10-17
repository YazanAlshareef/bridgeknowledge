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
 * Administrator sign-in, step one (D-0052): email and password. The reply is a
 * short-lived challenge, NEVER a session: `next` says whether the second step
 * is an authenticator code (`totp`) or first-time setup (`enrol`).
 *
 * Deliberately not under `/api/v1/admin/`: everything there requires an
 * administrator, and this is how one becomes one.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const challenge = await admins.signInPassword(await readJsonBody(request), {
    userAgent: request.headers.get("user-agent") ?? undefined,
    clientIp: clientIp(request),
  });
  return jsonOk(challenge, {
    headers: { "Cache-Control": "no-store", Pragma: "no-cache" },
  });
});
