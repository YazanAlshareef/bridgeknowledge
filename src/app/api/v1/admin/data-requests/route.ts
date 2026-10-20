import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { DataRequestsService } from "@/server/services/data-requests.service";

export const dynamic = "force-dynamic";

const requests = new DataRequestsService();

/** Privacy requests waiting for an answer. Administrators only. */
export const GET = withErrorHandling(async () =>
  jsonOk(await requests.listOpen(await currentActor())),
);
