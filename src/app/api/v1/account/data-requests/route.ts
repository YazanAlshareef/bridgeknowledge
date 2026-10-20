import { currentActor } from "@/lib/current-actor";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { DataRequestsService } from "@/server/services/data-requests.service";

export const dynamic = "force-dynamic";

const requests = new DataRequestsService();

/** The signed-in person's own privacy requests, newest first. */
export const GET = withErrorHandling(async () =>
  jsonOk(await requests.listMine(await currentActor())),
);

/** `{ "type": "export" | "deletion", "note"?: string }`. */
export const POST = withErrorHandling(async (request: Request) =>
  jsonCreated(
    await requests.create(await currentActor(), await readJsonBody(request)),
  ),
);
