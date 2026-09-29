import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { GuardianshipService } from "@/server/services/guardianship.service";

export const dynamic = "force-dynamic";

const links = new GuardianshipService();

type Context = { params: Promise<{ id: string }> };

/**
 * `{ action: "accept" | "decline" | "revoke" }`. Only the student accepts
 * or declines; either side may revoke.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(
      await links.act(await currentActor(), id, await readJsonBody(request)),
    );
  },
);
