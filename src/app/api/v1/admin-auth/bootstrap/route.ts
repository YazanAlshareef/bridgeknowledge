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
 * Create the first administrator (D-0052). A plain 404 unless
 * `ADMIN_BOOTSTRAP_TOKEN` is set AND no administrator exists. The reply is an
 * enrolment challenge, never a session.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const challenge = await admins.bootstrap(await readJsonBody(request), {
    userAgent: request.headers.get("user-agent") ?? undefined,
    clientIp: clientIp(request),
  });
  return jsonOk(challenge, {
    headers: { "Cache-Control": "no-store", Pragma: "no-cache" },
  });
});
