import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AgentLinksService } from "@/server/services/agent-links.service";

export const dynamic = "force-dynamic";

const links = new AgentLinksService();

type Context = { params: Promise<{ id: string }> };

/**
 * `{ action: "accept" | "decline" | "revoke" }`. Only the student accepts
 * or declines; either side may revoke, which also takes the agent off the
 * student's applications.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(
      await links.act(await currentActor(), id, await readJsonBody(request)),
    );
  },
);
