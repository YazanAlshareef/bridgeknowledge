import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AdmissionsService } from "@/server/services/admissions.service";

export const dynamic = "force-dynamic";

const admissions = new AdmissionsService();

type Context = { params: Promise<{ id: string }> };

/** One enquiry with its history. Administrators only. */
export const GET = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { id } = await params;
    return jsonOk(await admissions.get(await currentActor(), id), {
      headers: { "cache-control": "no-store" },
    });
  },
);

/** Edit the draft: `{ subject?, body? }`. Editing an approved draft withdraws the approval. */
export const PATCH = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { id } = await params;
    return jsonOk(
      await admissions.editDraft(
        await currentActor(),
        id,
        await readJsonBody(request),
      ),
    );
  },
);
