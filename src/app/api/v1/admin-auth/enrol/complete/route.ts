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
 * Prove the authenticator and receive the recovery codes, ONCE. No session is
 * issued: the administrator signs in at /admin/login afterwards.
 */
export const POST = withErrorHandling(async (request: Request) =>
  jsonOk(
    await admins.completeEnrolment(await readJsonBody(request), {
      clientIp: clientIp(request),
    }),
    { headers: { "Cache-Control": "no-store", Pragma: "no-cache" } },
  ),
);
