import { currentActor } from "@/lib/current-actor";
import { CARE_TASK_STATUSES } from "@/server/domain/student-care";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { CareTaskService } from "@/server/services/care-task.service";

export const dynamic = "force-dynamic";

const care = new CareTaskService();

/** Care tasks, newest first: `?status=open|done|dismissed`. Administrators only. */
export const GET = withErrorHandling(async (request: Request) => {
  const status = new URL(request.url).searchParams.get("status");
  return jsonOk(
    await care.list(await currentActor(), {
      status: CARE_TASK_STATUSES.find((s) => s === status),
    }),
    { headers: { "cache-control": "no-store" } },
  );
});
