import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AgentRecordsService } from "@/server/services/agent-records.service";

export const dynamic = "force-dynamic";

const records = new AgentRecordsService();

type Context = { params: Promise<{ id: string }> };

/**
 * Withdraw a draft or a message waiting on approval, and its approval with it.
 * Administrators only. A message that was sent cannot be withdrawn.
 */
export const POST = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(await records.cancelContact(await currentActor(), id));
  },
);
