import { clientIp } from "@/server/http/client-ip";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { consumeAttempt, type RateLimit } from "@/server/security/rate-limit";
import { SalesAdvisorService } from "@/server/services/sales-advisor.service";

export const dynamic = "force-dynamic";

const advisor = new SalesAdvisorService();

/**
 * Anyone may ask, because the catalogue is public, so the cost is bounded by
 * address instead: an answer can reach a language model.
 */
const ADVISOR_LIMIT: RateLimit = {
  limit: 20,
  windowMs: 10 * 60 * 1000,
  message: "Too many requests. Try again in a few minutes.",
};

/**
 * Recommend schools from the published catalogue for a student brief. Sends
 * nothing, books nothing and promises nothing (D-0037).
 */
export const POST = withErrorHandling(async (request: Request) => {
  const ip = clientIp(request);
  if (ip) await consumeAttempt(`advisor:${ip}`, ADVISOR_LIMIT);
  const result = await advisor.advise(await readJsonBody(request));
  return jsonOk(result, { headers: { "cache-control": "no-store" } });
});
