import { randomUUID } from "node:crypto";

import { and, inArray, isNotNull, sql } from "drizzle-orm";
import { expect } from "vitest";

import { systemActor, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  aiAgentApprovals,
  aiAgentEvents,
  aiAgentExecutions,
  aiAgents,
  users,
} from "@/server/db/schema";
import type { UserRole } from "@/server/domain/enums";

/**
 * Shared by the AI agent integration tests. Not a test file.
 *
 * Every test makes its OWN agent (`it-xxxxxxxx`), so tests never depend on the
 * eight planned agents' state or on each other, and deletes only what it made.
 */

/** The runtime: the only actor allowed to report agent activity. */
export const runtime: Actor = systemActor("ai-agents-integration-test");

export function userActor(
  role: UserRole,
  userId: string = randomUUID(),
): Actor {
  return {
    kind: "user",
    userId,
    role,
    schoolIds: [],
    guardedStudentIds: [],
  };
}

export const anonymous: Actor = { kind: "anonymous" };

const createdUsers: string[] = [];
const createdAgents: string[] = [];

/** An administrator with a real `users` row, so decisions can name them. */
export async function createAdmin(): Promise<{
  actor: Actor;
  userId: string;
  email: string;
}> {
  const userId = randomUUID();
  const email = `ai-admin-${userId}@example.test`;
  await db()
    .insert(users)
    .values({ id: userId, email, role: "admin", status: "active" });
  createdUsers.push(userId);
  return { actor: userActor("admin", userId), userId, email };
}

export interface TestAgent {
  id: string;
  key: string;
}

export async function createTestAgent(
  overrides: Partial<typeof aiAgents.$inferInsert> = {},
): Promise<TestAgent> {
  const key = `it-${randomUUID().slice(0, 8)}`;
  const [row] = await db()
    .insert(aiAgents)
    .values({
      key,
      nameEn: "Test agent",
      nameAr: "وكيل تجريبي",
      purposeEn: "Used by the integration tests.",
      purposeAr: "يستخدمه اختبار التكامل.",
      implementationStatus: "connected",
      connectedAt: new Date(),
      permittedTools: [
        "content.draft",
        "catalogue.read",
        "refund.issue",
        "email.send_marketing",
        "content.publish",
      ],
      approvalActions: ["content.publish"],
      ...overrides,
    })
    .returning({ id: aiAgents.id, key: aiAgents.key });
  createdAgents.push(row.id);
  return row;
}

/**
 * Remove everything the tests made. The activity log is append-only, so this
 * has to say so out loud (`bk.allow_event_purge`), which is exactly the
 * escape hatch a retention job will use.
 */
export async function purgeTestData(): Promise<void> {
  if (createdAgents.length === 0 && createdUsers.length === 0) return;
  await db().transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('bk.allow_event_purge', 'on', true)`,
    );
    if (createdAgents.length > 0) {
      await tx
        .delete(aiAgentEvents)
        .where(inArray(aiAgentEvents.agentId, createdAgents));
      await tx
        .delete(aiAgentApprovals)
        .where(inArray(aiAgentApprovals.agentId, createdAgents));
      // A retry points at the attempt before it, so retries go first.
      await tx
        .delete(aiAgentExecutions)
        .where(
          and(
            inArray(aiAgentExecutions.agentId, createdAgents),
            isNotNull(aiAgentExecutions.retryOfExecutionId),
          ),
        );
      await tx
        .delete(aiAgentExecutions)
        .where(inArray(aiAgentExecutions.agentId, createdAgents));
      await tx.delete(aiAgents).where(inArray(aiAgents.id, createdAgents));
    }
    if (createdUsers.length > 0) {
      await tx.delete(users).where(inArray(users.id, createdUsers));
    }
  });
  createdAgents.length = 0;
  createdUsers.length = 0;
}

/**
 * Remove specific executions (and their events and approvals) from an agent the
 * tests did not create, such as the real Sales Advisor. Same escape hatch as
 * `purgeTestData`; touches nothing but the given executions.
 */
export async function purgeExecutions(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db().transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('bk.allow_event_purge', 'on', true)`,
    );
    await tx
      .delete(aiAgentEvents)
      .where(inArray(aiAgentEvents.executionId, ids));
    await tx
      .delete(aiAgentApprovals)
      .where(inArray(aiAgentApprovals.executionId, ids));
    await tx
      .delete(aiAgentExecutions)
      .where(
        and(
          inArray(aiAgentExecutions.id, ids),
          isNotNull(aiAgentExecutions.retryOfExecutionId),
        ),
      );
    await tx
      .delete(aiAgentExecutions)
      .where(inArray(aiAgentExecutions.id, ids));
  });
}

/** Walk Drizzle's wrapped error to the Postgres message, constraint and detail. */
export function chainText(error: unknown): string {
  const parts: string[] = [];
  for (let current: unknown = error, depth = 0; current && depth < 6; depth++) {
    if (current instanceof Error) {
      parts.push(current.message);
      const pg = current as Error & {
        constraint_name?: string;
        detail?: string;
      };
      if (pg.constraint_name) parts.push(pg.constraint_name);
      if (pg.detail) parts.push(pg.detail);
      current = current.cause;
    } else break;
  }
  return parts.join(" | ");
}

/** The statement must be refused, and by the named constraint or message. */
export async function expectDbRefusal(
  run: () => Promise<unknown>,
  needle: string,
): Promise<void> {
  let thrown: unknown;
  try {
    await run();
  } catch (error) {
    thrown = error;
  }
  expect(thrown, `expected the database to refuse (${needle})`).toBeDefined();
  expect(chainText(thrown)).toContain(needle);
}

/** A service call that must throw an `AppError` with this code. */
export async function expectAppError(
  run: () => Promise<unknown>,
  code:
    | "unauthenticated"
    | "forbidden"
    | "not_found"
    | "validation_failed"
    | "conflict",
): Promise<{ message: string; details?: unknown }> {
  let thrown: unknown;
  try {
    await run();
  } catch (error) {
    thrown = error;
  }
  expect(thrown, `expected an AppError (${code})`).toBeDefined();
  expect((thrown as { code?: string }).code).toBe(code);
  return {
    message: (thrown as { publicMessage: string }).publicMessage,
    details: (thrown as { details?: unknown }).details,
  };
}

/** Raw text of every stored event and execution for an agent, to prove nothing leaked. */
export async function storedTextFor(agentId: string): Promise<string> {
  const events = await db().execute(
    sql`select coalesce(string_agg(e::text, ' '), '') as t from ai_agent_events e where agent_id = ${agentId}`,
  );
  const executions = await db().execute(
    sql`select coalesce(string_agg(x::text, ' '), '') as t from ai_agent_executions x where agent_id = ${agentId}`,
  );
  const approvals = await db().execute(
    sql`select coalesce(string_agg(a::text, ' '), '') as t from ai_agent_approvals a where agent_id = ${agentId}`,
  );
  return [events, executions, approvals]
    .map((r) => String((r as unknown as { t: string }[])[0]?.t ?? ""))
    .join(" ");
}
