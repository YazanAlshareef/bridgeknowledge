import { eq, gte, sql } from "drizzle-orm";

import { serverEnv } from "@/lib/env";
import { db } from "@/server/db/client";
import { aiModelUsage } from "@/server/db/schema";

import {
  ModelGateway,
  resolveDailyTokenLimit,
  type UsageRecord,
  type UsageStore,
} from "./gateway";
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

/** The effective daily token limit and whether it is the built-in default (D-0059). */
export function dailyTokenLimit(): { limit: number; isDefault: boolean } {
  return resolveDailyTokenLimit(serverEnv().GEMINI_DAILY_TOKEN_LIMIT);
}

/** Usage rows in Postgres: what the budget and the Control Room read. */
export class DbUsageStore implements UsageStore {
  async record(row: UsageRecord): Promise<void> {
    await db().insert(aiModelUsage).values(row);
  }

  /**
   * Check and hold under one advisory lock, so two requests (in this process
   * or any other) take their turns: the second sees the first's hold. The lock
   * is released at commit, before the model is called.
   */
  async reserve(
    since: Date,
    limit: number | undefined,
    row: UsageRecord,
  ): Promise<string | null> {
    return db().transaction(async (tx) => {
      if (limit !== undefined) {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext('ai_model_usage.reserve'))`,
        );
        const [used] = await tx
          .select({
            n: sql<string>`coalesce(sum(${aiModelUsage.inputTokens} + ${aiModelUsage.outputTokens}), 0)`,
          })
          .from(aiModelUsage)
          .where(gte(aiModelUsage.createdAt, since));
        const wanted = (row.inputTokens ?? 0) + (row.outputTokens ?? 0);
        if (Number(used?.n ?? 0) + wanted > limit) return null;
      }
      const [held] = await tx
        .insert(aiModelUsage)
        .values(row)
        .returning({ id: aiModelUsage.id });
      return held.id;
    });
  }

  async settle(id: string | number, row: UsageRecord): Promise<void> {
    await db()
      .update(aiModelUsage)
      .set(row)
      .where(eq(aiModelUsage.id, String(id)));
  }
}

/**
 * The gateway every agent goes through, configured from the environment:
 * Gemini if a key and model are set, otherwise "unavailable". Swapping the
 * vendor, or turning models off, is a change in `configuredModelProvider()`
 * alone. The daily token limit is always set: the configured value, or the
 * built-in default when none is (D-0059).
 */
export function modelGateway(provider?: ModelProvider): ModelGateway {
  const env = serverEnv();
  return new ModelGateway(
    provider ?? configuredModelProvider(),
    new DbUsageStore(),
    {
      dailyTokenLimit: dailyTokenLimit().limit,
      inputUsdPerMTok: env.GEMINI_INPUT_USD_PER_MTOK,
      outputUsdPerMTok: env.GEMINI_OUTPUT_USD_PER_MTOK,
    },
  );
}

export * from "./provider";
export * from "./gateway";
