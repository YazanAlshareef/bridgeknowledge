import { currentActor } from "@/lib/current-actor";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AdmissionsService } from "@/server/services/admissions.service";

export const dynamic = "force-dynamic";

const admissions = new AdmissionsService();

/** Enquiries to colleges, those needing staff first. `?status=` filters. Administrators only. */
export const GET = withErrorHandling(async (request: Request) => {
  const status = new URL(request.url).searchParams.get("status") ?? undefined;
  return jsonOk(await admissions.list(await currentActor(), status), {
    headers: { "cache-control": "no-store" },
  });
});

/** Prepare a draft enquiry for an application. `{ applicationReference }`. Nothing is sent. */
export const POST = withErrorHandling(async (request: Request) => {
  return jsonCreated(
    await admissions.prepare(await currentActor(), await readJsonBody(request)),
  );
});
