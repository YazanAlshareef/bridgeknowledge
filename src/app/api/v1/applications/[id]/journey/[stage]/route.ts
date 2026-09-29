import { z } from "zod";

import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { JOURNEY_STAGES, JOURNEY_STEP_STATUSES } from "@/server/domain/enums";
import { validationFailed } from "@/server/errors";
import { ApplicationService } from "@/server/services/application.service";

export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();

const bodySchema = z
  .object({
    status: z.enum(JOURNEY_STEP_STATUSES),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export const POST = withErrorHandling(
  async (
    request: Request,
    { params }: { params: Promise<{ id: string; stage: string }> },
  ) => {
    const { id, stage } = await params;
    const actor = await currentActor();

    if (!JOURNEY_STAGES.includes(stage as (typeof JOURNEY_STAGES)[number])) {
      throw validationFailed(`Unknown journey stage: ${stage}`);
    }

    const parsed = bodySchema.safeParse(await readJsonBody(request));
    if (!parsed.success) {
      throw validationFailed(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }

    const data = await applicationService.setJourneyStep(
      actor,
      id,
      stage as (typeof JOURNEY_STAGES)[number],
      parsed.data.status,
      parsed.data.note,
    );
    return jsonOk(data);
  },
);
