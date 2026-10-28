import { currentActor } from "@/lib/current-actor";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { limitPublic } from "@/server/http/public-limit";
import type { RateLimit } from "@/server/security/rate-limit";
import { VisaGuidanceService } from "@/server/services/visa-guidance.service";

export const dynamic = "force-dynamic";

const visa = new VisaGuidanceService();

const ANSWER_LIMIT: RateLimit = {
  limit: 30,
  windowMs: 10 * 60 * 1000,
  message: "Too many questions. Try again in a few minutes.",
};

/** The whole endpoint, for everyone: bounds activity-log growth. */
const ANSWER_ALL_LIMIT: RateLimit = {
  limit: 600,
  windowMs: 10 * 60 * 1000,
  message: "This service is busy. Try again in a few minutes.",
};

/**
 * Ask the visa guidance agent. Open to visitors. It answers only from verified,
 * sourced articles, says so when there are none, and always carries the
 * "general information, not legal advice" notice (D-0049).
 */
export const POST = withErrorHandling(async (request: Request) => {
  await limitPublic(request, "visa-answer", ANSWER_LIMIT, ANSWER_ALL_LIMIT);
  const answer = await visa.answer(
    await currentActor(),
    await readJsonBody(request),
  );
  return jsonOk(answer, { headers: { "cache-control": "no-store" } });
});
