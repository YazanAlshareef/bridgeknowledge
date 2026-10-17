import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AgentTaskService } from "@/server/services/agent-task.service";

export const dynamic = "force-dynamic";

const tasks = new AgentTaskService();

type Context = { params: Promise<{ id: string }> };

/**
 * Cancel a task and its unfinished subtasks. Administrators only. This is the
 * only way a person moves a task along: everything else is the agent's report.
 */
export const POST = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(
      await tasks.transition(await currentActor(), id, { to: "cancelled" }),
    );
  },
);
