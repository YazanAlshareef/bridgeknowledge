import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { ComplaintService } from "@/server/services/complaint.service";

export const dynamic = "force-dynamic";

const complaints = new ComplaintService();

type Context = { params: Promise<{ id: string }> };

/** One complaint with its history and the agent's draft. Administrators only. */
export const GET = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { id } = await params;
    return jsonOk(await complaints.get(await currentActor(), id), {
      headers: { "cache-control": "no-store" },
    });
  },
);

/** `{ status?, severity?, category?, resolutionNote?, draftReply?, assignToMe? }`. Transitions are checked. */
export const PATCH = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { id } = await params;
    return jsonOk(
      await complaints.update(
        await currentActor(),
        id,
        await readJsonBody(request),
      ),
    );
  },
);
