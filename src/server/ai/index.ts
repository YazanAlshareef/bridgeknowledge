import { gte, sql } from "drizzle-orm";

import { serverEnv } from "@/lib/env";
import { db } from "@/server/db/client";
import { aiModelUsage } from "@/server/db/schema";

import { ModelGateway, type UsageRecord, type UsageStore } from "./gateway";
import {
  GeminiProvider,
  UnavailableProvider,
  type ModelProvider,
} from "./provider";

/**
 * The provider the platform is configured for. Gemini only when a key AND a
 * model name are set; otherwise the unavailable provider, so a missing
 * credential is a stated limitation and never a silent mock.
 */
export function configuredModelProvider(): ModelProvider {
  const env = serverEnv();
  if (env.GEMINI_API_KEY && env.GEMINI_MODEL) {
    return new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL);
  }
  return new UnavailableProvider();
}

/** True when the credentials exist. Says nothing about whether they work. */
export function modelConfigured(): boolean {
  const env = serverEnv();
  return Boolean(env.GEMINI_API_KEY && env.GEMINI_MODEL);
}

/** Usage rows in Postgres: what the budget and the Control Room read. */
export class DbUsageStore implements UsageStore {
  async record(row: UsageRecord): Promise<void> {
    await db().insert(aiModelUsage).values(row);
  }

  async tokensSince(since: Date): Promise<number> {
    const [row] = await db()
      .select({
        n: sql<string>`coalesce(sum(${aiModelUsage.inputTokens} + ${aiModelUsage.outputTokens}), 0)`,
      })
      .from(aiModelUsage)
      .where(gte(aiModelUsage.createdAt, since));
    return Number(row?.n ?? 0);
  }
}

/**
 * The gateway every agent goes through, configured from the environment:
 * Gemini if a key and model are set, otherwise "unavailable". Swapping the
 * vendor, or turning models off, is a change in `configuredModelProvider()`
 * alone.
 */
export function modelGateway(provider?: ModelProvider): ModelGateway {
  const env = serverEnv();
  return new ModelGateway(
    provider ?? configuredModelProvider(),
    new DbUsageStore(),
    {
      dailyTokenLimit: env.GEMINI_DAILY_TOKEN_LIMIT,
      inputUsdPerMTok: env.GEMINI_INPUT_USD_PER_MTOK,
      outputUsdPerMTok: env.GEMINI_OUTPUT_USD_PER_MTOK,
    },
  );
}

export * from "./provider";
export * from "./gateway";
