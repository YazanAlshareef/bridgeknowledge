import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { SupportCaseService } from "@/server/services/support-case.service";

export const dynamic = "force-dynamic";

const cases = new SupportCaseService();

type Context = { params: Promise<{ id: string }> };

/** One of the signed-in person's own requests. Anyone else's is a 404. */
export const GET = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(await cases.getMine(await currentActor(), id), {
      headers: { "cache-control": "no-store" },
    });
  },
);
