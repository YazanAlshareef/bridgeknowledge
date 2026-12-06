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
 * Confirm an email address from a verification link: `{ token }`. Needs no
 * session; a POST rather than a GET, so a mail scanner that follows links
 * cannot spend it.
 */
export const POST = withErrorHandling(async (request: Request) => {
  await accountEmail.confirmEmail(await readJsonBody(request), {
    clientIp: clientIp(request),
  });
  return jsonOk({ verified: true });
});
