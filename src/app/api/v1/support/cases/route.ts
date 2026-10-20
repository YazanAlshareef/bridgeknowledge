import { currentActor } from "@/lib/current-actor";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { SupportCaseService } from "@/server/services/support-case.service";

export const dynamic = "force-dynamic";

const cases = new SupportCaseService();

/** The signed-in person's own requests. */
export const GET = withErrorHandling(async () => {
  return jsonOk(await cases.listMine(await currentActor()), {
    headers: { "cache-control": "no-store" },
  });
});

/** Hand a question to our team. `{ message, applicationId?, locale? }`. */
export const POST = withErrorHandling(async (request: Request) => {
  return jsonCreated(
    await cases.create(await currentActor(), await readJsonBody(request)),
  );
});
