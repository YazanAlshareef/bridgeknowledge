import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { SchoolClaimsService } from "@/server/services/school-claims.service";

export const dynamic = "force-dynamic";

const claims = new SchoolClaimsService();

/** Claims waiting for a decision. Administrators only (403 otherwise). */
export const GET = withErrorHandling(async () =>
  jsonOk(await claims.listPending(await currentActor())),
);
