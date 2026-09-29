import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { SchoolClaimsService } from "@/server/services/school-claims.service";

export const dynamic = "force-dynamic";

const claims = new SchoolClaimsService();

type Context = { params: Promise<{ id: string }> };

/** `{ "decision": "approve" | "reject" }`. Administrators only. */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(
      await claims.decide(
        await currentActor(),
        id,
        await readJsonBody(request),
      ),
    );
  },
);
