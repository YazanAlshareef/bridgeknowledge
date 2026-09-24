import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { anonymousActor } from "@/server/auth/context";
import { SchoolSearchService } from "@/server/services/school-search.service";

/** Depends on a live database connection, so it must never be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearchService = new SchoolSearchService();

export const GET = withErrorHandling(async (request: Request) => {
  const { searchParams } = new URL(request.url);

  // Convert URLSearchParams to a plain object for Zod validation
  const params: Record<string, string> = {};
  for (const [key, value] of searchParams.entries()) {
    params[key] = value;
  }

  // Public catalogue endpoint: anonymous access is allowed by design.
  // The service takes an explicit Actor — see SchoolSearchService.search.
  const result = await schoolSearchService.search(anonymousActor, params);
  return jsonOk(result);
});
