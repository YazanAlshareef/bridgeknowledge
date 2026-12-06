import { cookies } from "next/headers";

import { SESSION_COOKIE } from "@/server/auth/session-token";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { clientIp } from "@/server/http/client-ip";
import { AccountEmailService } from "@/server/services/account-email.service";

export const dynamic = "force-dynamic";

const accountEmail = new AccountEmailService();

/**
 * Set a new password from a reset link: `{ token, password }`. Every session
 * on the account ends, this browser's included, so the person signs in again
 * with the new password.
 */
export const POST = withErrorHandling(async (request: Request) => {
  await accountEmail.resetPassword(await readJsonBody(request), {
    clientIp: clientIp(request),
  });
  (await cookies()).delete(SESSION_COOKIE);
  return jsonOk({ reset: true });
});
