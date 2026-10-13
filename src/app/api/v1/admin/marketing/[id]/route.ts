import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { MarketingService } from "@/server/services/marketing.service";

export const dynamic = "force-dynamic";

const marketing = new MarketingService();

type Context = { params: Promise<{ id: string }> };

/**
 * `{ action: "edit", title?, body? | "approve" | "reject", note? | "publish" }`.
 * Approval is refused while the copy breaks a marketing rule. `publish` only
 * records that a person posted the approved copy themselves; the platform
 * posts nothing. Administrators only.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(
      await marketing.act(
        await currentActor(),
        id,
        await readJsonBody(request),
      ),
    );
  },
);
