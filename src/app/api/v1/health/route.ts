import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { getHealth } from "@/server/services/health.service";

/** Depends on a live database connection, so it must never be prerendered. */
export const dynamic = "force-dynamic";

export const GET = withErrorHandling(async () => {
  const report = await getHealth();
  return jsonOk(report, { status: report.status === "ok" ? 200 : 503 });
});
