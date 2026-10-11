import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AdmissionsService } from "@/server/services/admissions.service";

export const dynamic = "force-dynamic";

const admissions = new AdmissionsService();

type Context = { params: Promise<{ id: string }> };

/** Re-read the application and catalogue and refresh the flags; the text is untouched. Administrators only. */
export const POST = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(await admissions.recheck(await currentActor(), id));
  },
);
