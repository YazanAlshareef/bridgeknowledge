import { and, count, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { z } from "zod";

import type { Actor } from "@/server/auth/context";
import { isAdmin } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { aiAgentFindings } from "@/server/db/schema";
import {
  FINDING_SEVERITIES,
  FINDING_STATUSES,
  type FindingSeverity,
  type FindingStatus,
} from "@/server/domain/agent-runtime";
import { forbidden, notFound } from "@/server/errors";
import { redactSummary, redactValue } from "@/server/security/redact";

import { assertUuid, parseOrFail } from "./ai-agent-shared";

/**
 * Findings (D-0046): what an agent noticed, with the evidence for it.
 *
 * A finding is a statement, never an action. It says what was seen, how many,
 * and where to look; a person decides what to do. The same problem seen on the
 * next run is the SAME row (one `dedupe_key`), counted, not a new one: a check
 * that runs every hour cannot flood the screen. When the condition clears, the
 * check settles its own findings, so what is listed as open is what is true now.
 */

export type FindingRow = typeof aiAgentFindings.$inferSelect;

const raiseSchema = z
  .object({
    agentKey: z
      .string()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      .max(64)
      .nullish(),
    kind: z.string().min(1).max(120),
    severity: z.enum(FINDING_SEVERITIES),
    title: z.string().min(1).max(200),
    detail: z.string().min(1).max(1000),
    evidence: z.record(z.string(), z.unknown()).default({}),
    dedupeKey: z.string().min(1).max(200),
  })
  .strict();

function requireReader(actor: Actor): void {
  if (actor.kind === "system" || isAdmin(actor)) return;
  throw forbidden();
}

function requireSystem(actor: Actor): void {
  if (actor.kind !== "system") throw forbidden();
}

export class AgentFindingService {
  /**
   * Record that something is true. New: a row. Already known and open: counted
   * and refreshed. Resolved earlier but back again: reopened. Dismissed by a
   * person: stays dismissed (they decided), only its last-seen time moves.
   */
  async raise(actor: Actor, params: unknown): Promise<FindingRow> {
    requireSystem(actor);
    const input = parseOrFail(raiseSchema, params, "Invalid finding.");
    const evidence = redactValue(input.evidence) as Record<string, unknown>;
    const title = redactSummary(input.title, 200) ?? input.title.slice(0, 200);
    const detail =
      redactSummary(input.detail, 1000) ?? input.detail.slice(0, 1000);
    const [row] = await db()
      .insert(aiAgentFindings)
      .values({
        agentKey: input.agentKey ?? null,
        kind: input.kind,
        severity: input.severity,
        title,
        detail,
        evidence,
        dedupeKey: input.dedupeKey,
      })
      .onConflictDoUpdate({
        target: aiAgentFindings.dedupeKey,
        set: {
          severity: input.severity,
          detail,
          evidence,
          lastSeenAt: sql`now()`,
          occurrences: sql`${aiAgentFindings.occurrences} + 1`,
          // Back again after being resolved: open it. A dismissal stands.
          status: sql`case when ${aiAgentFindings.status} = 'resolved' then 'open' else ${aiAgentFindings.status} end`,
          resolvedAt: sql`case when ${aiAgentFindings.status} = 'resolved' then null else ${aiAgentFindings.resolvedAt} end`,
          resolvedByUserId: sql`case when ${aiAgentFindings.status} = 'resolved' then null else ${aiAgentFindings.resolvedByUserId} end`,
        },
      })
      .returning();
    return row;
  }

  /**
   * A check finished and these are the problems that still exist. Every other
   * open or acknowledged finding of this `kind` is no longer true: resolve it.
   * Returns how many were resolved.
   */
  async settle(
    actor: Actor,
    kind: string,
    stillTrueKeys: readonly string[],
  ): Promise<number> {
    requireSystem(actor);
    const rows = await db()
      .update(aiAgentFindings)
      .set({ status: "resolved", resolvedAt: sql`now()` })
      .where(
        and(
          eq(aiAgentFindings.kind, kind),
          inArray(aiAgentFindings.status, ["open", "acknowledged"]),
          stillTrueKeys.length > 0
            ? notInArray(aiAgentFindings.dedupeKey, [...stillTrueKeys])
            : undefined,
        ),
      )
      .returning({ id: aiAgentFindings.id });
    return rows.length;
  }

  async list(
    actor: Actor,
    filters: {
      status?: FindingStatus;
      agentKey?: string;
      limit?: number;
    } = {},
  ): Promise<FindingRow[]> {
    requireReader(actor);
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
    return db()
      .select()
      .from(aiAgentFindings)
      .where(
        and(
          filters.status
            ? eq(aiAgentFindings.status, filters.status)
            : undefined,
          filters.agentKey
            ? eq(aiAgentFindings.agentKey, filters.agentKey)
            : undefined,
        ),
      )
      .orderBy(
        // High first, then newest.
        sql`case ${aiAgentFindings.severity} when 'high' then 0 when 'medium' then 1 when 'low' then 2 else 3 end`,
        desc(aiAgentFindings.lastSeenAt),
      )
      .limit(limit);
  }

  /** Open findings by severity, for the Control Room header. */
  async openCounts(actor: Actor): Promise<Record<FindingSeverity, number>> {
    requireReader(actor);
    const rows = await db()
      .select({ severity: aiAgentFindings.severity, n: count() })
      .from(aiAgentFindings)
      .where(inArray(aiAgentFindings.status, ["open", "acknowledged"]))
      .groupBy(aiAgentFindings.severity);
    const counts: Record<FindingSeverity, number> = {
      info: 0,
      low: 0,
      medium: 0,
      high: 0,
    };
    for (const row of rows) counts[row.severity as FindingSeverity] = row.n;
    return counts;
  }

  /** An administrator acknowledges, resolves or dismisses a finding. */
  async setStatus(
    actor: Actor,
    id: string,
    status: FindingStatus,
  ): Promise<FindingRow> {
    if (actor.kind !== "user" || !isAdmin(actor)) throw forbidden();
    assertUuid(id, "Finding");
    parseOrFail(z.enum(FINDING_STATUSES), status, "Unknown status.");
    const finished = status === "resolved" || status === "dismissed";
    const [row] = await db()
      .update(aiAgentFindings)
      .set({
        status,
        resolvedAt: finished ? sql`now()` : null,
        resolvedByUserId: finished ? actor.userId : null,
      })
      .where(eq(aiAgentFindings.id, id))
      .returning();
    if (!row) throw notFound("Finding not found.");
    return row;
  }
}
