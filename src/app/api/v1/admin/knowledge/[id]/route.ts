import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { KnowledgeService } from "@/server/services/knowledge.service";

export const dynamic = "force-dynamic";

const knowledge = new KnowledgeService();

type Context = { params: Promise<{ id: string }> };

/** One article with every earlier version of its text. */
export const GET = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { id } = await params;
    return jsonOk(await knowledge.get(await currentActor(), id), {
      headers: { "cache-control": "no-store" },
    });
  },
);

/** Edit. Changing the text of a verified article makes it a draft again. */
export const PATCH = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { id } = await params;
    return jsonOk(
      await knowledge.update(
        await currentActor(),
        id,
        await readJsonBody(request),
      ),
    );
  },
);
