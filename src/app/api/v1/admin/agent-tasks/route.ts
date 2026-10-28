import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import { queryObject } from "@/server/http/query";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AgentTaskService } from "@/server/services/agent-task.service";

export const dynamic = "force-dynamic";

const tasks = new AgentTaskService();

/**
 * Tasks, open work first. Filters: `assignee`, `department`, `status`,
 * `parent`, `roots=true`, `limit` (max 300). Administrators only.
 */
export const GET = withErrorHandling(async (request: Request) =>
  jsonOk(
    await tasks.listFromQuery(
      await currentActor(),
      queryObject(new URL(request.url)),
    ),
    { headers: { "cache-control": "no-store" } },
  ),
);

/**
 * `{ title, assigneeKey, goal?, plan?, parentTaskId?, priority?, dueAt? }`.
 * Administrators only: an agent creates work through the runtime, never here.
 */
export const POST = withErrorHandling(async (request: Request) => {
  requireAgentAdmin(await currentActor());
  return jsonCreated(
    await tasks.create(await currentActor(), await readJsonBody(request)),
  );
});
