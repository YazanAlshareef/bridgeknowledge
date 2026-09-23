import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { SchoolSearchService } from "@/server/services/school-search.service";

/** Depends on a live database connection, so it must never be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearchService = new SchoolSearchService();

export const GET = withErrorHandling(async (request: Request, { params }: { params: Promise<{ slug: string }> }) => {
  const { slug } = await params;
  const result = await schoolSearchService.getBySlug(slug);
  return jsonOk(result);
});
