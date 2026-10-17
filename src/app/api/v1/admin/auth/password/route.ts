import { cookies } from "next/headers";

import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import { SESSION_COOKIE } from "@/server/auth/session-token";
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
 * Change the signed-in administrator's password (D-0052):
 * `{ currentPassword, newPassword, code }`, where `code` is a current
 * authenticator code. Every session of the account ends, this one included.
 */
export const POST = withErrorHandling(async (request: Request) => {
  requireAgentAdmin(await currentActor());

  const actor = await currentActor();
  await admins.changePassword(actor, await readJsonBody(request), {
    clientIp: clientIp(request),
  });
  (await cookies()).delete(SESSION_COOKIE);
  return jsonOk(
    { changed: true },
    { headers: { "Cache-Control": "no-store", Pragma: "no-cache" } },
  );
});
