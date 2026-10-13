import { currentActor } from "@/lib/current-actor";
import { MARKETING_STATUSES } from "@/server/domain/marketing";
import { validationFailed } from "@/server/errors";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { MarketingService } from "@/server/services/marketing.service";

export const dynamic = "force-dynamic";

const marketing = new MarketingService();

/** Marketing drafts, newest first: `?status=`. Administrators only. */
export const GET = withErrorHandling(async (request: Request) => {
  const status = new URL(request.url).searchParams.get("status");
  return jsonOk(
    await marketing.list(await currentActor(), {
      status: MARKETING_STATUSES.find((s) => s === status),
    }),
    { headers: { "cache-control": "no-store" } },
  );
});

/**
 * `{ mode: "create", channel, locale?, title, body }` records a draft staff
 * wrote. `{ mode: "prepare", schoolId, channel, locale? }` has the Marketing
 * agent write one from the school's catalogue facts. Either way the result is
 * a draft: nothing is posted or sent.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const actor = await currentActor();
  const { mode, ...rest } = (await readJsonBody(request)) as {
    mode?: unknown;
  } & Record<string, unknown>;
  if (mode === "create") {
    return jsonCreated(await marketing.create(actor, rest));
  }
  if (mode === "prepare") {
    return jsonCreated(await marketing.prepare(actor, rest));
  }
  throw validationFailed('Use mode "create" or "prepare".');
});
