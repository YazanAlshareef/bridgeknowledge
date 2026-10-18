import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AgentTaskService } from "@/server/services/agent-task.service";

export const dynamic = "force-dynamic";

const tasks = new AgentTaskService();

type Context = { params: Promise<{ id: string }> };

/** `{ "assigneeKey": string }`. Administrators only; only queued work moves. */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());
    const { id } = await params;
    return jsonOk(
      await tasks.reassign(
        await currentActor(),
        id,
        await readJsonBody(request),
      ),
    );
  },
);
