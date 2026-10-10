import { currentActor } from "@/lib/current-actor";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { ComplaintService } from "@/server/services/complaint.service";

export const dynamic = "force-dynamic";

const complaints = new ComplaintService();

/** The signed-in person's own complaints. */
export const GET = withErrorHandling(async () => {
  return jsonOk(await complaints.listMine(await currentActor()), {
    headers: { "cache-control": "no-store" },
  });
});

/** File a complaint. `{ message, applicationId?, locale? }`. Nothing is sent. */
export const POST = withErrorHandling(async (request: Request) => {
  return jsonCreated(
    await complaints.file(await currentActor(), await readJsonBody(request)),
  );
});
