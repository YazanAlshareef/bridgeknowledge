import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { ProjectBlockerService } from "@/server/services/project-blocker.service";

export const dynamic = "force-dynamic";

const blockers = new ProjectBlockerService();

type Context = { params: Promise<{ id: string }> };

/** `{ status, note? }`. Administrators only; the status must be a known one. */
export const PATCH = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { id } = await params;
    return jsonOk(
      await blockers.setStatus(
        await currentActor(),
        id,
        await readJsonBody(request),
      ),
    );
  },
);
