import type { Instrumentation } from "next";

import { reportError } from "@/server/observability/error-reporter";

/**
 * Next.js calls this for every error it catches on the server: a page or
 * layout that failed to render, a route handler or server action that threw,
 * and the proxy (D-0071). API routes wrapped in `withErrorHandling` catch
 * their own errors and report them there, so they do not arrive twice.
 *
 * Next.js has already logged the error by the time this runs; this only
 * forwards it, and does nothing unless `SENTRY_DSN` is set.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  const digest =
    error && typeof error === "object" && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";
  await reportError(error, {
    method: request.method,
    path: request.path,
    kind: context.routeType,
    route: context.routePath,
    ...(digest ? { digest } : {}),
  });
};
