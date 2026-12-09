import { watchHttpStatus } from "@/server/domain/agent-watch";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AgentWatchService } from "@/server/services/agent-watch.service";

/** Reads live runtime tables, so it must never be prerendered. */
export const dynamic = "force-dynamic";

const watch = new AgentWatchService();

/**
 * The agent watchdog for an uptime monitor (D-0074). One word only: `ok`,
 * `attention`, `down` or `off`. It answers 503 only for `down` (the agents are
 * switched on but nothing is processing their work), so a monitor alerts on
 * that and on nothing else. Administrators see the reasons in the Control Room.
 */
export const GET = withErrorHandling(async () => {
  const result = await watch.publicStatus();
  return jsonOk(result, {
    status: watchHttpStatus(result.status),
    headers: { "cache-control": "no-store" },
  });
});
