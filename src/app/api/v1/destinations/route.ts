import { anonymousActor } from "@/server/auth/context";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { DestinationsService } from "@/server/services/destinations.service";

/** Depends on a live database connection, so it must never be prerendered. */
export const dynamic = "force-dynamic";

const destinationsService = new DestinationsService();

export const GET = withErrorHandling(async () => {
  // Public catalogue endpoint: anonymous access is allowed by design.
  // The service takes an explicit Actor — see DestinationsService.list.
  const result = await destinationsService.list(anonymousActor);
  return jsonOk(result);
});
