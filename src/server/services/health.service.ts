import { sql } from "drizzle-orm";

import { db } from "@/server/db/client";

export interface HealthReport {
  status: "ok" | "degraded";
  checks: {
    database: { status: "ok" | "error"; latencyMs: number | null };
  };
}

/**
 * Liveness/readiness probe.
 *
 * Reports a failed database check as `degraded` rather than throwing, because
 * an orchestrator needs a response body to act on. The error text itself is
 * logged but never returned — it can contain the connection string.
 */
export async function getHealth(): Promise<HealthReport> {
  const startedAt = performance.now();

  try {
    await db().execute(sql`select 1`);
    return {
      status: "ok",
      checks: {
        database: {
          status: "ok",
          latencyMs: Math.round(performance.now() - startedAt),
        },
      },
    };
  } catch (caught) {
    console.error("[health] database check failed", caught);
    return {
      status: "degraded",
      checks: { database: { status: "error", latencyMs: null } },
    };
  }
}
