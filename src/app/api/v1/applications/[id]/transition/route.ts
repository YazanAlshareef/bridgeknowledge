import { after } from "next/server";
import { z } from "zod";

import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { APPLICATION_STATUSES } from "@/server/domain/enums";
import { validationFailed } from "@/server/errors";
import { ApplicationService } from "@/server/services/application.service";
import { NotificationService } from "@/server/services/notification.service";

export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();
const notifications = new NotificationService();

const bodySchema = z
  .object({
    status: z.enum(APPLICATION_STATUSES),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export const POST = withErrorHandling(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const actor = await currentActor();

    const parsed = bodySchema.safeParse(await readJsonBody(request));
    if (!parsed.success) {
      throw validationFailed(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }

    const data = await applicationService.transition(
      actor,
      id,
      parsed.data.status,
      parsed.data.note,
    );
    // After the response: a slow mail provider must not slow the change down.
    // `transition` succeeded, so the actor is a signed-in user.
    if (actor.kind === "user") {
      const authorId = actor.userId;
      after(() => notifications.applicationStatusChanged(id, authorId));
    }
    return jsonOk(data);
  },
);
