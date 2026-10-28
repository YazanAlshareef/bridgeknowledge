import { clientIp } from "@/server/http/client-ip";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AdminAuthService } from "@/server/services/admin-auth.service";

export const dynamic = "force-dynamic";

const admins = new AdminAuthService();

/** The authenticator secret (base32) and `otpauth://` link, for the challenge's account. */
export const POST = withErrorHandling(async (request: Request) =>
  jsonOk(
    await admins.startEnrolment(await readJsonBody(request), {
      clientIp: clientIp(request),
    }),
    { headers: { "Cache-Control": "no-store", Pragma: "no-cache" } },
  ),
);
