import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AgentRecordsService } from "@/server/services/agent-records.service";
import { AgentTaskService } from "@/server/services/agent-task.service";

export const dynamic = "force-dynamic";

const tasks = new AgentTaskService();
const records = new AgentRecordsService();

type Context = { params: Promise<{ id: string }> };

/**
 * One task with everything recorded about it: its subtasks, the decisions the
 * agent logged, whom it contacted (drafted or sent), the code it changed and
 * the event timeline. Administrators only.
 */
export const GET = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    const actor = await currentActor();
    const task = await tasks.get(actor, id);
    const [subtasks, decisions, contacts, codeChanges, events] =
      await Promise.all([
        tasks.list(actor, { parentTaskId: id }),
        records.listDecisions(actor, { taskId: id }),
        records.listContacts(actor, { taskId: id }),
        records.listCodeChanges(actor, { taskId: id }),
        tasks.events(actor, id),
      ]);
    return jsonOk(
      { task, subtasks, decisions, contacts, codeChanges, events },
      { headers: { "cache-control": "no-store" } },
    );
  },
);
