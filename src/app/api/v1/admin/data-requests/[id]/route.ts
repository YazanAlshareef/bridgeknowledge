import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { DataRequestsService } from "@/server/services/data-requests.service";

export const dynamic = "force-dynamic";

const requests = new DataRequestsService();

type Context = { params: Promise<{ id: string }> };

/**
 * `{ "status": "completed" | "declined", "resolutionNote": string }`.
 * Administrators only. Records the outcome; it does not delete anything.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(
      await requests.resolve(
        await currentActor(),
        id,
        await readJsonBody(request),
      ),
    );
  },
);
