import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { SchoolClaimsService } from "@/server/services/school-claims.service";

export const dynamic = "force-dynamic";

const claims = new SchoolClaimsService();

/** The caller's own claims to act for a school, and where each stands. */
export const GET = withErrorHandling(async () =>
  jsonOk(await claims.listForActor(await currentActor())),
);
