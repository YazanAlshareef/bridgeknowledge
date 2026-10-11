import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AdmissionsService } from "@/server/services/admissions.service";

export const dynamic = "force-dynamic";

const admissions = new AdmissionsService();

type Context = { params: Promise<{ id: string }> };

/** `{ acknowledgement? }`. Needs no placeholders left; open flags need a written reason. Administrators only. */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(
      await admissions.approve(
        await currentActor(),
        id,
        await readJsonBody(request).catch(() => ({})),
      ),
    );
  },
);
