import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { SupportCaseService } from "@/server/services/support-case.service";

export const dynamic = "force-dynamic";

const cases = new SupportCaseService();

type Context = { params: Promise<{ id: string }> };

/** `{ status?, resolutionNote?, assignToMe? }`. Transitions are checked. */
export const PATCH = withErrorHandling(
  async (request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(
      await cases.update(await currentActor(), id, await readJsonBody(request)),
    );
  },
);
