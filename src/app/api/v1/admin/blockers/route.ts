import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { BLOCKER_STATUSES } from "@/server/domain/agent-runtime";
import { ProjectBlockerService } from "@/server/services/project-blocker.service";

export const dynamic = "force-dynamic";

const blockers = new ProjectBlockerService();

/**
 * The register, searchable: `?q=` (key, title, description, affected area,
 * missing item), `?status=`, `?category=`, `?open=1`. The known blockers are
 * added on first read; an existing row is never touched.
 */
export const GET = withErrorHandling(async (request: Request) => {
  requireAgentAdmin(await currentActor());

  const actor = await currentActor();
  await blockers.ensureKnown(actor);
  const params = new URL(request.url).searchParams;
  const status = params.get("status");
  return jsonOk(
    await blockers.list(actor, {
      q: params.get("q") ?? undefined,
      category: params.get("category") ?? undefined,
      status: BLOCKER_STATUSES.find((s) => s === status),
      openOnly: params.get("open") === "1",
    }),
    { headers: { "cache-control": "no-store" } },
  );
});

/** Add a blocker found later. Administrators only. */
export const POST = withErrorHandling(async (request: Request) => {
  requireAgentAdmin(await currentActor());
  return jsonCreated(
    await blockers.create(await currentActor(), await readJsonBody(request)),
  );
});
