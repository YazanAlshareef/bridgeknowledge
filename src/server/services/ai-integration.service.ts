import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { modelConfigured, modelGateway } from "@/server/ai";
import { ProviderError, type ModelProvider } from "@/server/ai/provider";
import {
  requireAgentAdmin,
  requireAgentMonitoringReader,
} from "@/server/auth/ai-agent-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  aiIntegrationChecks,
  knowledgeArticles,
  schools,
} from "@/server/db/schema";
import {
  AI_INTEGRATIONS,
  deriveIntegrationHealth,
  type AiIntegrationCheckOutcome,
  type AiIntegrationDefinition,
  type AiIntegrationHealth,
} from "@/server/domain/ai-agents";
import { conflict, notFound } from "@/server/errors";
import { consumeAttempt, type RateLimit } from "@/server/security/rate-limit";

import { parseOrFail } from "./ai-agent-shared";

/** A check can cost a model call, so it is limited per administrator. */
const CHECK_LIMIT: RateLimit = {
  limit: 10,
  windowMs: 10 * 60 * 1000,
  message: "Too many integration checks. Wait a few minutes.",
};

export interface IntegrationStatus {
  key: string;
  nameEn: string;
  nameAr: string;
  noteEn: string;
  noteAr: string;
  built: boolean;
  /** The settings it needs exist. Says nothing about whether they work. */
  configured: boolean;
  requires: readonly string[];
  health: AiIntegrationHealth;
  lastCheck: {
    outcome: AiIntegrationCheckOutcome;
    detail: string;
    at: Date;
  } | null;
}

const keySchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(64);

function isConfigured(definition: AiIntegrationDefinition): boolean {
  if (!definition.built) return false;
  if (definition.key === "gemini") return modelConfigured();
  return true; // the catalogue is the platform's own database
}

/**
 * Integration health (D-0037). "Configured" is read from settings and proves
 * nothing; a check is a real attempt, stored with its time, and is the only
 * thing that can make an integration `verified`. A planned integration is
 * `not_built`, never "down".
 */
export class AiIntegrationService {
  async list(actor: Actor, now = new Date()): Promise<IntegrationStatus[]> {
    requireAgentMonitoringReader(actor);
    const latest = await db()
      .selectDistinctOn([aiIntegrationChecks.integrationKey], {
        key: aiIntegrationChecks.integrationKey,
        outcome: aiIntegrationChecks.outcome,
        detail: aiIntegrationChecks.detail,
        at: aiIntegrationChecks.checkedAt,
      })
      .from(aiIntegrationChecks)
      .orderBy(
        aiIntegrationChecks.integrationKey,
        desc(aiIntegrationChecks.checkedAt),
      );
    const byKey = new Map(latest.map((row) => [row.key, row]));

    return AI_INTEGRATIONS.map((definition) => {
      const last = byKey.get(definition.key) ?? null;
      const configured = isConfigured(definition);
      return {
        key: definition.key,
        nameEn: definition.nameEn,
        nameAr: definition.nameAr,
        noteEn: definition.noteEn,
        noteAr: definition.noteAr,
        built: definition.built,
        configured,
        requires: definition.requires,
        health: deriveIntegrationHealth({
          built: definition.built,
          configured,
          lastCheck: last ? { outcome: last.outcome, at: last.at } : null,
          now,
        }),
        lastCheck: last
          ? { outcome: last.outcome, detail: last.detail, at: last.at }
          : null,
      };
    });
  }

  /**
   * Try the integration for real and store what happened. `provider` is for
   * tests; production uses the configured one. An unconfigured integration is
   * recorded as `skipped` rather than as a failure or a success.
   */
  async check(
    actor: Actor,
    key: string,
    options: { provider?: ModelProvider } = {},
  ): Promise<IntegrationStatus> {
    const admin = requireAgentAdmin(actor);
    const parsedKey = parseOrFail(keySchema, key, "Invalid integration.");
    const definition = AI_INTEGRATIONS.find((d) => d.key === parsedKey);
    if (!definition) throw notFound("Integration not found.");
    if (!definition.built) {
      throw conflict(
        "This integration has not been built, so it cannot be checked.",
      );
    }
    await consumeAttempt(`integration-check:${admin.userId}`, CHECK_LIMIT);

    const { outcome, detail } = await this.attempt(
      definition,
      options.provider,
    );
    await db().insert(aiIntegrationChecks).values({
      integrationKey: definition.key,
      outcome,
      detail,
      checkedByUserId: admin.userId,
    });
    const status = (await this.list(actor)).find(
      (s) => s.key === definition.key,
    );
    return status!;
  }

  private async attempt(
    definition: AiIntegrationDefinition,
    injected?: ModelProvider,
  ): Promise<{ outcome: AiIntegrationCheckOutcome; detail: string }> {
    if (definition.key === "catalogue") {
      const [row] = await db()
        .select({ n: sql<number>`count(*)::int` })
        .from(schools)
        .where(eq(schools.status, "published"));
      return row.n > 0
        ? {
            outcome: "ok",
            detail: `Read the catalogue: ${row.n} published schools.`,
          }
        : {
            outcome: "failed",
            detail: "The catalogue has no published schools.",
          };
    }

    if (definition.key === "knowledge-base") {
      const [row] = await db()
        .select({ n: sql<number>`count(*)::int` })
        .from(knowledgeArticles)
        .where(
          and(
            eq(knowledgeArticles.status, "verified"),
            eq(knowledgeArticles.audience, "public"),
          ),
        );
      return row.n > 0
        ? { outcome: "ok", detail: `${row.n} verified public articles.` }
        : {
            outcome: "failed",
            detail: "There are no verified public articles yet.",
          };
    }

    if (definition.key === "gemini") {
      if (!injected && !modelConfigured()) {
        return {
          outcome: "skipped",
          detail:
            "Not configured: GEMINI_API_KEY and GEMINI_MODEL are not both set.",
        };
      }
      const provider =
        injected ??
        modelGateway().asProvider({
          agentKey: null,
          purpose: "integration.check",
        });
      try {
        const result = await provider.generate({
          system: "Reply with the single word OK.",
          prompt: "ping",
          maxOutputTokens: 8,
        });
        return {
          outcome: "ok",
          detail: provider.isMock
            ? "A MOCK provider answered. This is not a real model."
            : `The model answered (${result.model}).`,
        };
      } catch (error) {
        const kind =
          error instanceof ProviderError ? error.kind : "unavailable";
        return { outcome: "failed", detail: `The model call failed: ${kind}.` };
      }
    }

    return {
      outcome: "skipped",
      detail: "No check exists for this integration.",
    };
  }
}
