import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { SupportCaseService } from "@/server/services/support-case.service";

export const dynamic = "force-dynamic";

const cases = new SupportCaseService();

/** Every request, newest first. `?status=` filters. Administrators only. */
export const GET = withErrorHandling(async (request: Request) => {
  const status = new URL(request.url).searchParams.get("status") ?? undefined;
  return jsonOk(await cases.listAll(await currentActor(), status), {
    headers: { "cache-control": "no-store" },
  });
});
