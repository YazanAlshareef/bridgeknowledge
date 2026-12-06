import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AccountEmailService } from "@/server/services/account-email.service";

export const dynamic = "force-dynamic";

const accountEmail = new AccountEmailService();

/** Whether the signed-in person's email address is verified. */
export const GET = withErrorHandling(async () =>
  jsonOk(await accountEmail.verificationStatus(await currentActor())),
);

/** Send the verification email again to the signed-in person. */
export const POST = withErrorHandling(async () =>
  jsonOk(await accountEmail.resendVerification(await currentActor()), {
    status: 202,
  }),
);
