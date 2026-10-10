import { currentActor } from "@/lib/current-actor";
import { clientIp } from "@/server/http/client-ip";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { consumeAttempt, type RateLimit } from "@/server/security/rate-limit";
import { SupportAgentService } from "@/server/services/support-agent.service";

export const dynamic = "force-dynamic";

const support = new SupportAgentService();

const ANSWER_LIMIT: RateLimit = {
  limit: 30,
  windowMs: 10 * 60 * 1000,
  message: "Too many questions. Try again in a few minutes.",
};

/**
 * Ask the support agent. Open to visitors for general questions; an application
 * is read only for the signed-in person it belongs to (D-0038).
 */
export const POST = withErrorHandling(async (request: Request) => {
  const ip = clientIp(request);
  if (ip) await consumeAttempt(`support-answer:${ip}`, ANSWER_LIMIT);
  const answer = await support.answer(
    await currentActor(),
    await readJsonBody(request),
  );
  return jsonOk(answer, { headers: { "cache-control": "no-store" } });
});
