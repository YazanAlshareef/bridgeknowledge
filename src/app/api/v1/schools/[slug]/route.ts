import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { anonymousActor } from "@/server/auth/context";
import { SchoolSearchService } from "@/server/services/school-search.service";

/** Depends on a live database connection, so it must never be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearchService = new SchoolSearchService();

export const GET = withErrorHandling(
  async (
    request: Request,
    { params }: { params: Promise<{ slug: string }> },
  ) => {
    const { slug } = await params;
    // Public catalogue endpoint: anonymous access is allowed by design.
    const result = await schoolSearchService.getBySlug(anonymousActor, slug);
    return jsonOk(result);
  },
);
