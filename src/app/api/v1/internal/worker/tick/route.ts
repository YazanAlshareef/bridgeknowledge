import { workerSecret } from "@/lib/env";
import { safeEqual } from "@/server/domain/agent-runtime";
import { createWorker, ensureDefaultSchedules } from "@/server/jobs/registry";
import { jsonOk, withErrorHandling } from "@/server/http/responses";

export const dynamic = "force-dynamic";
/** Vercel's longest function time on every plan that allows a cron. */
export const maxDuration = 60;

function refuse(status: 401 | 503, code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      ...(status === 401 ? { "www-authenticate": "Bearer" } : {}),
    },
  });
}

/**
 * Run one worker tick (D-0046). Called by a scheduler, never by a browser:
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET` on its own, and the
 * GitHub Actions workflow sends the same value.
 *
 * - No secret configured: 503. The route does nothing, and says why.
 * - Wrong or missing secret: 401, compared in constant time.
 * - Otherwise one tick runs and its counts come back. A tick that cannot reach
 *   the database still answers 200 with `error` set, because the heartbeat and
 *   the response are how an operator learns the worker is unhealthy.
 *
 * GET only: it is a cron's method, and a state-changing GET behind a secret is
 * safe here (the secret, not a cookie, is the credential, so there is no
 * ambient authority for another site to borrow).
 */
export const GET = withErrorHandling(async (request: Request) => {
  const secret = workerSecret();
  if (!secret) {
    return refuse(
      503,
      "not_configured",
      "The worker is not configured: CRON_SECRET is missing or too short.",
    );
  }
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!safeEqual(given, secret)) {
    return refuse(401, "unauthenticated", "Authentication is required.");
  }

  await ensureDefaultSchedules();
  const result = await createWorker().tick({
    worker: "cron",
    budgetMs: 45_000,
  });
  return jsonOk(result, { headers: { "cache-control": "no-store" } });
});
