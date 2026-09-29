import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { GuardianshipService } from "@/server/services/guardianship.service";

export const dynamic = "force-dynamic";

const links = new GuardianshipService();

/** The caller's guardian links, on either side. */
export const GET = withErrorHandling(async () =>
  jsonOk(await links.listForActor(await currentActor())),
);

/**
 * A parent asks to link to a student: `{ studentEmail, relationship? }`.
 * Always answers `{ requested: true }`, whether or not the student exists,
 * so the endpoint cannot be used to find out who has an account.
 */
export const POST = withErrorHandling(async (request: Request) => {
  await links.request(await currentActor(), await readJsonBody(request));
  return jsonOk({ requested: true });
});
