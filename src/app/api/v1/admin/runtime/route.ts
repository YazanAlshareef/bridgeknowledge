import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AgentRuntimeOverviewService } from "@/server/services/agent-runtime-overview.service";

export const dynamic = "force-dynamic";

const runtime = new AgentRuntimeOverviewService();

/** The runtime as it is now: queue, worker heartbeat, schedules, findings, model use. */
export const GET = withErrorHandling(async () => {
  requireAgentAdmin(await currentActor());
  return jsonOk(await runtime.overview(await currentActor()), {
    headers: { "cache-control": "no-store" },
  });
});

/**
 * `{ action: "pause" | "resume" | "limits" | "cancel_job" | "retry_job" |
 * "schedule" | "run_schedule" | "finding", ... }`. Administrators only; every
 * branch is authorised again by the service it calls.
 */
export const POST = withErrorHandling(async (request: Request) => {
  requireAgentAdmin(await currentActor());
  return jsonOk(
    await runtime.act(await currentActor(), await readJsonBody(request)),
  );
});
