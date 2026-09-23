import { jsonOk, withErrorHandling } from "@/server/http/responses";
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

  const result = await schoolSearchService.search(params);
  return jsonOk(result);
});
