import { after } from "next/server";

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
 * Ask for a password reset link: `{ email }`. Always the same answer, whether
 * or not the address has an account (D-0071); the email itself is made and
 * sent after the response, so the timing says nothing either.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const { deliver } = await accountEmail.requestPasswordReset(
    await readJsonBody(request),
    { clientIp: clientIp(request) },
  );
  after(deliver);
  return jsonOk({ requested: true }, { status: 202 });
});
