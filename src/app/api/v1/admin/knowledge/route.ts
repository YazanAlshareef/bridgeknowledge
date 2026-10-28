import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import { queryObject } from "@/server/http/query";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { KnowledgeService } from "@/server/services/knowledge.service";

export const dynamic = "force-dynamic";

const knowledge = new KnowledgeService();

/** Articles, newest change first. Filters: `status`, `q`. Administrators only. */
export const GET = withErrorHandling(async (request: Request) => {
  requireAgentAdmin(await currentActor());

  return jsonOk(
    await knowledge.list(
      await currentActor(),
      queryObject(new URL(request.url)),
    ),
    { headers: { "cache-control": "no-store" } },
  );
});

/** A new draft. It is not shown to anyone until an administrator verifies it. */
export const POST = withErrorHandling(async (request: Request) => {
  requireAgentAdmin(await currentActor());

  return jsonCreated(
    await knowledge.create(await currentActor(), await readJsonBody(request)),
  );
});
