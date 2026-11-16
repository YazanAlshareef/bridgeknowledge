import { eq, sql } from "drizzle-orm";
import { z } from "zod";

import { type db } from "@/server/db/client";
import { aiAgentEvents, aiAgentExecutions, aiAgents } from "@/server/db/schema";
import type {
  AiAgentEventType,
  AiEventOutcome,
} from "@/server/domain/ai-agents";
import { agentStoppedReason } from "@/server/domain/ai-agents";
import { forbidden, notFound, validationFailed } from "@/server/errors";
import { redactSummary, redactValue } from "@/server/security/redact";

/**
 * Shared by the AI agent services (D-0036): how an event is written, how an
 * agent is found, and the field limits every report is held to.
 */

export type Database = ReturnType<typeof db>;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Either the pool or an open transaction: both can insert and update. */
export type DbLike = Database | Tx;

export type AgentRow = typeof aiAgents.$inferSelect;
export type ExecutionRow = typeof aiAgentExecutions.$inferSelect;

/** Field limits. Anything longer is the caller's mistake, not truncated silently. */
export const LIMITS = {
  description: 1000,
  step: 300,
  summary: 500,
  error: 1000,
  key: 120,
  taskId: 120,
  note: 500,
} as const;

const text = (max: number) => z.string().trim().min(1).max(max);
export const zText = text;
export const zOptionalText = (max: number) => text(max).nullish();

/** `tool.key` style identifiers: lower-case, dots and underscores. */
export const zToolKey = z
  .string()
  .trim()
  .min(1)
  .max(LIMITS.key)
  .regex(
    /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/,
    "Use a lower-case key like content.draft.",
  );

/** Parse with a strict schema, turning a failure into a 422 that names no internals. */
export function parseOrFail<T>(
  schema: z.ZodType<T>,
  params: unknown,
  hint: string,
): T {
  const parsed = schema.safeParse(params);
  if (!parsed.success) {
    throw validationFailed(hint, {
      issues: parsed.error.issues.slice(0, 5).map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
  return parsed.data;
}

export interface NewEvent {
  agentId: string;
  executionId?: string | null;
  /** The organisation task this is about (D-0051); `org.*` events need one. */
  orgTaskId?: string | null;
  type: AiAgentEventType;
  actorUserId?: string | null;
  toolKey?: string | null;
  integration?: string | null;
  outcome?: AiEventOutcome | null;
  summary?: string | null;
  data?: unknown;
}

/**
 * Append one event. The ONLY writer of `ai_agent_events`.
 *
 * `summary` and `data` are redacted here, before they reach the database, so no
 * caller can forget to. Touching the execution's `last_event_at` in the same
 * call is what lets the UI tell a quiet run from a stalled one.
 */
export async function recordEvent(
  executor: DbLike,
  event: NewEvent,
): Promise<{ id: string; seq: number }> {
  const [row] = await executor
    .insert(aiAgentEvents)
    .values({
      agentId: event.agentId,
      executionId: event.executionId ?? null,
      orgTaskId: event.orgTaskId ?? null,
      type: event.type,
      actorUserId: event.actorUserId ?? null,
      toolKey: event.toolKey ?? null,
      integration: event.integration ?? null,
      outcome: event.outcome ?? null,
      summary: redactSummary(event.summary, LIMITS.summary),
      data: event.data === undefined ? null : redactValue(event.data),
    })
    .returning({ id: aiAgentEvents.id, seq: aiAgentEvents.seq });

  if (event.executionId) {
    await executor
      .update(aiAgentExecutions)
      .set({ lastEventAt: sql`now()` })
      .where(eq(aiAgentExecutions.id, event.executionId));
  }
  return row;
}

export async function findAgentByKey(
  executor: DbLike,
  key: string,
): Promise<AgentRow> {
  const [agent] = await executor
    .select()
    .from(aiAgents)
    .where(eq(aiAgents.key, key))
    .limit(1);
  if (!agent) throw notFound("Agent not found.");
  return agent;
}

export async function findAgentById(
  executor: DbLike,
  id: string,
): Promise<AgentRow> {
  const [agent] = await executor
    .select()
    .from(aiAgents)
    .where(eq(aiAgents.id, id))
    .limit(1);
  if (!agent) throw notFound("Agent not found.");
  return agent;
}

export function assertUuid(value: string, what: string): void {
  if (!z.uuid().safeParse(value).success) throw notFound(`${what} not found.`);
}

/**
 * Escape the metacharacters of a LIKE/ILIKE pattern.
 *
 * `%` matches any run of characters, `_` any single one, and `\` escapes
 * either. Interpolating raw user input into a pattern therefore lets a visitor
 * change what the filter MEANS rather than what it matches: `city=%` matched
 * every city, which is the exact opposite of filtering, and `bk_order-city`
 * quietly matched `bk-order-city`.
 *
 * Postgres treats `\` as the escape character for LIKE by default, so no
 * `ESCAPE` clause is needed — but the backslash itself has to be escaped
 * first, or `\%` typed by a user would escape the `%` we add after it.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

/**
 * A paused or disabled agent writes no new records (D-0051, "Review fixes").
 * Asked whatever the implementation status: the kill switch also holds for an
 * agent that is planned or in development (all of the seeded ones are).
 */
export function requireNotStopped(agent: AgentRow): void {
  const stopped = agentStoppedReason(agent);
  if (stopped) throw forbidden(`This agent is ${stopped}.`);
}

/** The agent's row with a share lock, so a pause that is mid-commit is waited for. */
export async function findAgentByKeyShared(
  executor: DbLike,
  key: string,
): Promise<AgentRow> {
  const [agent] = await executor
    .select()
    .from(aiAgents)
    .where(eq(aiAgents.key, key))
    .limit(1)
    .for("share");
  if (!agent) throw notFound("Agent not found.");
  return agent;
}
