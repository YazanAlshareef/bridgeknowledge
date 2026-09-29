import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AgentLinksService } from "@/server/services/agent-links.service";

export const dynamic = "force-dynamic";

const links = new AgentLinksService();

/** The caller's agent links, on either side (D-0026). */
export const GET = withErrorHandling(async () =>
  jsonOk(await links.listForActor(await currentActor())),
);

/**
 * An agent asks to represent a student: `{ studentEmail }`. Always answers
 * `{ requested: true }`, whether or not the student exists, so the endpoint
 * cannot be used to find out who has an account.
 */
export const POST = withErrorHandling(async (request: Request) => {
  await links.request(await currentActor(), await readJsonBody(request));
  return jsonOk({ requested: true });
});
