import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { CareTaskService } from "@/server/services/care-task.service";

export const dynamic = "force-dynamic";

const care = new CareTaskService();

type Context = { params: Promise<{ id: string }> };

/**
 * `{ action: "done" | "dismiss", note? }`. Closes an open care task. It sends
 * nothing to the student: the person who closes it did any contacting
 * themselves. Administrators only.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(
      await care.close(await currentActor(), id, await readJsonBody(request)),
    );
  },
);
