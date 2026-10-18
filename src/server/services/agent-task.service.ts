import { randomInt } from "node:crypto";

import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";

import {
  requireAgentAdmin,
  requireAgentMonitoringReader,
} from "@/server/auth/ai-agent-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  aiAgentEvents,
  aiAgentExecutions,
  aiAgentTasks,
  aiAgents,
} from "@/server/db/schema";
import {
  AGENT_DEPARTMENTS,
  ORG_LIMITS,
  TASK_STATUSES,
  assignmentProblem,
  canTransitionTask,
  subtaskProblem,
  doneBlockedBy,
  isTerminalTask,
  parsePlan,
  type AgentDepartment,
  type PlanStep,
  type TaskStatus,
} from "@/server/domain/agent-org";
import { agentAcceptsTasks } from "@/server/domain/ai-agents";
import {
  conflict,
  forbidden,
  notFound,
  unauthenticated,
  validationFailed,
} from "@/server/errors";
import { redactSummary } from "@/server/security/redact";
import { withdrawOpenContactsForTasks } from "@/server/services/agent-contact-sync";
import {
  LIMITS,
  assertUuid,
  findAgentById,
  findAgentByKey,
  parseOrFail,
  recordEvent,
  requireNotStopped,
  zOptionalText,
  zText,
  type DbLike,
} from "@/server/services/ai-agent-shared";

/**
 * Tasks and subtasks assigned to agents (D-0051).
 *
 * Two doors, like approvals: an administrator (who creates, reassigns and
 * cancels) and the agent runtime (which creates work within its authority and
 * moves its OWN tasks along). Nobody else reads or writes. Every rule that can
 * be a database rule also is one (migration 0022); the checks here are for the
 * clear error message and for the rules that need the caller.
 */

export interface TaskView {
  id: string;
  reference: string;
  parentTaskId: string | null;
  depth: number;
  title: string;
  goal: string | null;
  plan: PlanStep[];
  status: TaskStatus;
  priority: number;
  dueAt: Date | null;
  assignee: {
    key: string;
    nameEn: string;
    nameAr: string;
    department: AgentDepartment | null;
  };
  /** Who made it: an agent by key, a person, or nobody left on record. */
  createdBy: { kind: "agent"; key: string } | { kind: "user" } | null;
  executionId: string | null;
  resultSummary: string | null;
  failureReason: string | null;
  subtasks: number;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  updatedAt: Date;
}

const REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newReference(): string {
  let out = "TSK-";
  for (let i = 0; i < 8; i += 1) {
    out += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  }
  return out;
}

const createSchema = z
  .object({
    title: zText(ORG_LIMITS.title),
    goal: zOptionalText(ORG_LIMITS.goal),
    plan: z.array(z.unknown()).max(ORG_LIMITS.planSteps).optional(),
    assigneeKey: zText(LIMITS.key),
    parentTaskId: z.uuid().nullish(),
    priority: z
      .number()
      .int()
      .min(ORG_LIMITS.priorityMin)
      .max(ORG_LIMITS.priorityMax)
      .default(3),
    dueAt: z.iso.datetime({ offset: true }).nullish(),
    /** The runtime says which agent is asking; an administrator never sends it. */
    createdByAgentKey: zText(LIMITS.key).optional(),
  })
  .strict();

const reassignSchema = z.object({ assigneeKey: zText(LIMITS.key) }).strict();

const transitionSchema = z
  .object({
    to: z.enum(TASK_STATUSES),
    /** The runtime says which agent is reporting; it must be the assignee. */
    agentKey: zText(LIMITS.key).optional(),
    executionId: z.uuid().optional(),
    resultSummary: zOptionalText(ORG_LIMITS.result),
    failureReason: zOptionalText(ORG_LIMITS.failure),
    plan: z.array(z.unknown()).max(ORG_LIMITS.planSteps).optional(),
  })
  .strict();

const listQuerySchema = z
  .object({
    assignee: zText(LIMITS.key).optional(),
    department: z.enum(AGENT_DEPARTMENTS).optional(),
    status: z.enum(TASK_STATUSES).optional(),
    parent: z.uuid().optional(),
    roots: z.enum(["true", "false"]).optional(),
    limit: z.coerce.number().int().min(1).max(300).optional(),
  })
  .strict();

export interface TaskEventRow {
  seq: number;
  occurredAt: Date;
  type: string;
  outcome: "success" | "failure" | null;
  summary: string | null;
  executionId: string | null;
  agentKey: string;
}

type Writer = { kind: "admin"; userId: string } | { kind: "runtime" };

function writer(actor: Actor): Writer {
  if (actor.kind === "anonymous") throw unauthenticated();
  if (actor.kind === "system") return { kind: "runtime" };
  return { kind: "admin", userId: requireAgentAdmin(actor).userId };
}

function cleanPlan(input: unknown[] | undefined): PlanStep[] | undefined {
  if (!input) return undefined;
  const parsed = parsePlan(input);
  if (!parsed.ok) throw validationFailed(parsed.reason);
  return parsed.steps.map((s) => ({
    step: redactSummary(s.step, ORG_LIMITS.planStep) ?? "(redacted)",
    state: s.state,
  }));
}

export interface TaskListOptions {
  assigneeKey?: string;
  department?: AgentDepartment;
  status?: TaskStatus;
  parentTaskId?: string;
  /** Only top-level tasks. */
  rootsOnly?: boolean;
  limit?: number;
}

export class AgentTaskService {
  async create(actor: Actor, params: unknown): Promise<TaskView> {
    const who = writer(actor);
    const input = parseOrFail(
      createSchema,
      params,
      "Send a title, an assigneeKey and optionally a goal, plan, parentTaskId, priority and dueAt.",
    );
    if (who.kind === "admin" && input.createdByAgentKey) {
      throw validationFailed("An administrator creates a task as themselves.");
    }
    if (who.kind === "runtime" && !input.createdByAgentKey) {
      throw validationFailed("Say which agent is creating the task.");
    }
    const plan = cleanPlan(input.plan) ?? [];
    if (input.parentTaskId) assertUuid(input.parentTaskId, "Parent task");

    const id = await db().transaction(async (tx) => {
      const assignee = await findAgentByKey(tx, input.assigneeKey);
      if (assignee.implementationStatus === "disabled") {
        throw conflict("That agent is disabled and cannot be given work.");
      }
      const creator = input.createdByAgentKey
        ? await findAgentByKey(tx, input.createdByAgentKey)
        : null;
      if (creator) {
        if (
          creator.implementationStatus === "disabled" ||
          creator.controlState !== "active"
        ) {
          throw forbidden("That agent is paused or disabled.");
        }
        const problem = assignmentProblem(
          {
            id: creator.id,
            tier: creator.tier,
            department: creator.department,
          },
          {
            id: assignee.id,
            department: assignee.department,
            ancestorIds: await ancestorsOf(tx, assignee.parentAgentId),
          },
        );
        if (problem) throw forbidden(problem);
      }
      if (input.parentTaskId) {
        const [parent] = await tx
          .select({
            status: aiAgentTasks.status,
            depth: aiAgentTasks.depth,
            assigneeId: aiAgentTasks.assigneeAgentId,
            createdByAgentId: aiAgentTasks.createdByAgentId,
          })
          .from(aiAgentTasks)
          .where(eq(aiAgentTasks.id, input.parentTaskId))
          .for("share");
        if (!parent) throw notFound("Parent task not found.");
        // An agent hangs work only under a task it owns, made or oversees.
        if (creator) {
          const owner = await findAgentById(tx, parent.assigneeId);
          const problem = subtaskProblem(
            { id: creator.id, tier: creator.tier },
            {
              assigneeId: parent.assigneeId,
              createdByAgentId: parent.createdByAgentId,
              assigneeAncestorIds: await ancestorsOf(tx, owner.parentAgentId),
            },
          );
          if (problem) throw forbidden(problem);
        }
        if (isTerminalTask(parent.status)) {
          throw conflict("A finished task cannot get a subtask.");
        }
        if (parent.depth + 1 > ORG_LIMITS.maxTaskDepth) {
          throw conflict("Tasks are at most four levels deep.");
        }
      }

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const [created] = await tx
          .insert(aiAgentTasks)
          .values({
            reference: newReference(),
            parentTaskId: input.parentTaskId ?? null,
            title: redactSummary(input.title, ORG_LIMITS.title) ?? "(redacted)",
            goal: redactSummary(input.goal, ORG_LIMITS.goal),
            plan,
            assigneeAgentId: assignee.id,
            createdByAgentId: creator?.id ?? null,
            createdByUserId: who.kind === "admin" ? who.userId : null,
            priority: input.priority,
            dueAt: input.dueAt ? new Date(input.dueAt) : null,
          })
          .onConflictDoNothing({ target: aiAgentTasks.reference })
          .returning({
            id: aiAgentTasks.id,
            reference: aiAgentTasks.reference,
          });
        if (!created) continue; // a reference clash: draw another
        await recordEvent(tx, {
          agentId: creator?.id ?? assignee.id,
          orgTaskId: created.id,
          actorUserId: who.kind === "admin" ? who.userId : null,
          type: "org.task_created",
          summary: `${created.reference}: ${input.title}`,
          data: {
            reference: created.reference,
            assigneeKey: assignee.key,
            parentTaskId: input.parentTaskId ?? null,
            priority: input.priority,
          },
        });
        return created.id;
      }
      throw conflict("Could not allocate a task reference. Try again.");
    });
    return this.get(actor, id);
  }

  async list(actor: Actor, options: TaskListOptions = {}): Promise<TaskView[]> {
    requireAgentMonitoringReader(actor);
    const limit = Math.min(Math.max(options.limit ?? 100, 1), 300);
    const conditions = [];
    if (options.status) {
      conditions.push(eq(aiAgentTasks.status, options.status));
    }
    if (options.parentTaskId) {
      assertUuid(options.parentTaskId, "Task");
      conditions.push(eq(aiAgentTasks.parentTaskId, options.parentTaskId));
    }
    if (options.rootsOnly) conditions.push(eq(aiAgentTasks.depth, 0));
    if (options.assigneeKey) {
      conditions.push(eq(aiAgents.key, options.assigneeKey));
    }
    if (options.department) {
      conditions.push(eq(aiAgents.department, options.department));
    }
    return this.views(
      conditions.length ? and(...conditions) : undefined,
      limit,
    );
  }

  async get(actor: Actor, id: string): Promise<TaskView> {
    requireAgentMonitoringReader(actor);
    assertUuid(id, "Task");
    const [view] = await this.views(eq(aiAgentTasks.id, id), 1);
    if (!view) throw notFound("Task not found.");
    return view;
  }

  /** An administrator moves queued work to another agent. Subtasks stay put. */
  async reassign(actor: Actor, id: string, params: unknown): Promise<TaskView> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Task");
    const { assigneeKey } = parseOrFail(
      reassignSchema,
      params,
      'Send { "assigneeKey": string }.',
    );
    await db().transaction(async (tx) => {
      const [task] = await tx
        .select()
        .from(aiAgentTasks)
        .where(eq(aiAgentTasks.id, id))
        .for("update");
      if (!task) throw notFound("Task not found.");
      // Work that already started is the old assignee's to finish or fail first.
      if (task.status !== "queued") {
        throw conflict("Only a queued task can be reassigned.");
      }
      const assignee = await findAgentByKey(tx, assigneeKey);
      if (assignee.implementationStatus === "disabled") {
        throw conflict("That agent is disabled and cannot be given work.");
      }
      if (assignee.id === task.assigneeAgentId) {
        throw conflict("That agent already has this task.");
      }
      const previous = await findAgentById(tx, task.assigneeAgentId);
      await tx
        .update(aiAgentTasks)
        .set({ assigneeAgentId: assignee.id })
        .where(eq(aiAgentTasks.id, id));
      await recordEvent(tx, {
        agentId: assignee.id,
        orgTaskId: id,
        actorUserId: admin.userId,
        type: "org.task_assigned",
        summary: `${task.reference} moved from ${previous.key} to ${assignee.key}.`,
        data: { from: previous.key, to: assignee.key },
      });
    });
    return this.get(actor, id);
  }

  /**
   * Move a task along. The runtime moves its own agent's tasks; an
   * administrator can only cancel (which cancels the unfinished subtasks too).
   */
  async transition(
    actor: Actor,
    id: string,
    params: unknown,
  ): Promise<TaskView> {
    const who = writer(actor);
    assertUuid(id, "Task");
    const input = parseOrFail(
      transitionSchema,
      params,
      "Send { to, agentKey, executionId?, resultSummary?, failureReason?, plan? }.",
    );
    if (who.kind === "admin") {
      if (input.to !== "cancelled") {
        throw forbidden(
          "Only the agent moves a task along. An administrator can cancel it.",
        );
      }
      if (input.agentKey) {
        throw validationFailed("An administrator cancels as themselves.");
      }
    } else if (!input.agentKey) {
      throw validationFailed("Say which agent is reporting.");
    }
    if (input.to === "failed" && !input.failureReason) {
      throw validationFailed("A failed task needs a reason.");
    }
    const plan = cleanPlan(input.plan);

    await db().transaction(async (tx) => {
      const [task] = await tx
        .select()
        .from(aiAgentTasks)
        .where(eq(aiAgentTasks.id, id))
        .for("update");
      if (!task) throw notFound("Task not found.");
      const assignee = await findAgentById(tx, task.assigneeAgentId);

      if (who.kind === "runtime") {
        if (assignee.key !== input.agentKey) {
          throw forbidden("An agent moves only its own tasks.");
        }
        // A paused or disabled agent can still STOP work (fail or cancel it) but
        // not move it along or finish it as done.
        if (input.to !== "failed" && input.to !== "cancelled") {
          requireNotStopped(assignee);
        }
        // Starting work needs an agent that may take work; finishing does not.
        if (input.to === "running" && task.status === "queued") {
          const acceptance = agentAcceptsTasks(assignee);
          if (!acceptance.ok) {
            throw forbidden(
              `This agent cannot start work: ${acceptance.reason}.`,
            );
          }
        }
      }
      if (!canTransitionTask(task.status, input.to)) {
        throw conflict(`A ${task.status} task cannot become ${input.to}.`, {
          reason: "invalid_transition",
          status: task.status,
        });
      }
      if (input.executionId) {
        const [execution] = await tx
          .select({ agentId: aiAgentExecutions.agentId })
          .from(aiAgentExecutions)
          .where(eq(aiAgentExecutions.id, input.executionId));
        if (!execution || execution.agentId !== assignee.id) {
          throw notFound("Execution not found.");
        }
      }
      if (input.to === "done") {
        const children = await tx
          .select({ status: aiAgentTasks.status })
          .from(aiAgentTasks)
          .where(eq(aiAgentTasks.parentTaskId, id));
        const blocked = doneBlockedBy(children.map((c) => c.status));
        if (blocked) throw conflict(blocked, { reason: "open_subtasks" });
      }

      const terminal = isTerminalTask(input.to);
      const [moved] = await tx
        .update(aiAgentTasks)
        .set({
          status: input.to,
          startedAt:
            task.startedAt ?? (input.to === "running" ? sql`now()` : null),
          finishedAt: terminal ? sql`now()` : null,
          executionId: input.executionId ?? task.executionId,
          resultSummary:
            input.to === "done"
              ? redactSummary(input.resultSummary, ORG_LIMITS.result)
              : task.resultSummary,
          failureReason:
            input.to === "failed"
              ? redactSummary(input.failureReason, ORG_LIMITS.failure)
              : task.failureReason,
          ...(plan ? { plan } : {}),
        })
        .where(
          and(eq(aiAgentTasks.id, id), eq(aiAgentTasks.status, task.status)),
        )
        .returning({ id: aiAgentTasks.id });
      if (!moved) {
        throw conflict("This task changed while you were updating it.");
      }

      let cancelledSubtasks = 0;
      // Whatever this ends cannot send anything afterwards: its unsent contacts
      // (and the subtasks' too, below) are withdrawn the way `cancelContact` does.
      const ended = [id];
      if (input.to === "cancelled") {
        const rows = await tx.execute(sql`
          WITH RECURSIVE d AS (
            SELECT id FROM ai_agent_tasks WHERE parent_task_id = ${id}
            UNION ALL
            SELECT t.id FROM ai_agent_tasks t JOIN d ON t.parent_task_id = d.id
          )
          UPDATE ai_agent_tasks SET status = 'cancelled', finished_at = now()
          WHERE id IN (SELECT id FROM d)
            AND status NOT IN ('done', 'failed', 'cancelled')
          RETURNING id`);
        const cancelled = rows as unknown as { id: string }[];
        cancelledSubtasks = cancelled.length;
        ended.push(...cancelled.map((r) => r.id));
      }
      if (input.to === "cancelled" || input.to === "failed") {
        await withdrawOpenContactsForTasks(
          tx,
          ended,
          who.kind === "admin" ? who.userId : null,
          `Withdrawn: its task was ${input.to}. Not sent.`,
        );
      }

      await recordEvent(tx, {
        agentId: assignee.id,
        executionId: input.executionId ?? task.executionId,
        orgTaskId: id,
        actorUserId: who.kind === "admin" ? who.userId : null,
        type: "org.task_status",
        outcome:
          input.to === "done"
            ? "success"
            : input.to === "failed"
              ? "failure"
              : null,
        summary: `${task.reference}: ${task.status} → ${input.to}`,
        data: {
          from: task.status,
          to: input.to,
          ...(cancelledSubtasks > 0 ? { cancelledSubtasks } : {}),
        },
      });
    });
    return this.get(actor, id);
  }

  /** `list` for an HTTP query string: strict, so an unknown parameter is refused. */
  async listFromQuery(
    actor: Actor,
    query: Record<string, string>,
  ): Promise<TaskView[]> {
    requireAgentMonitoringReader(actor);
    const q = parseOrFail(listQuerySchema, query, "Invalid filter.");
    return this.list(actor, {
      assigneeKey: q.assignee,
      department: q.department,
      status: q.status,
      parentTaskId: q.parent,
      rootsOnly: q.roots === "true",
      limit: q.limit,
    });
  }

  /** What happened on one task, oldest first. */
  async events(actor: Actor, id: string, limit = 200): Promise<TaskEventRow[]> {
    requireAgentMonitoringReader(actor);
    assertUuid(id, "Task");
    const rows = await db()
      .select({
        seq: aiAgentEvents.seq,
        occurredAt: aiAgentEvents.occurredAt,
        type: aiAgentEvents.type,
        outcome: aiAgentEvents.outcome,
        summary: aiAgentEvents.summary,
        executionId: aiAgentEvents.executionId,
        agentKey: aiAgents.key,
      })
      .from(aiAgentEvents)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentEvents.agentId))
      .where(eq(aiAgentEvents.orgTaskId, id))
      .orderBy(asc(aiAgentEvents.seq))
      .limit(Math.min(Math.max(limit, 1), 500));
    return rows;
  }

  // --- reads ---------------------------------------------------------------

  private async views(
    where: ReturnType<typeof and>,
    limit: number,
  ): Promise<TaskView[]> {
    const creator = alias(aiAgents, "creator");
    const rows = await db()
      .select({
        task: aiAgentTasks,
        assigneeKey: aiAgents.key,
        assigneeNameEn: aiAgents.nameEn,
        assigneeNameAr: aiAgents.nameAr,
        assigneeDepartment: aiAgents.department,
        creatorKey: creator.key,
      })
      .from(aiAgentTasks)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentTasks.assigneeAgentId))
      .leftJoin(creator, eq(creator.id, aiAgentTasks.createdByAgentId))
      .where(where)
      .orderBy(
        // Open work first, most urgent first, then newest.
        sql`CASE WHEN ${aiAgentTasks.status} IN ('done','failed','cancelled') THEN 1 ELSE 0 END`,
        asc(aiAgentTasks.priority),
        desc(aiAgentTasks.createdAt),
      )
      .limit(limit);
    if (rows.length === 0) return [];

    const counts = await db()
      .select({ parentId: aiAgentTasks.parentTaskId, n: count() })
      .from(aiAgentTasks)
      .where(
        inArray(
          aiAgentTasks.parentTaskId,
          rows.map((r) => r.task.id),
        ),
      )
      .groupBy(aiAgentTasks.parentTaskId);

    return rows.map((row) => ({
      id: row.task.id,
      reference: row.task.reference,
      parentTaskId: row.task.parentTaskId,
      depth: row.task.depth,
      title: row.task.title,
      goal: row.task.goal,
      plan: row.task.plan as PlanStep[],
      status: row.task.status,
      priority: row.task.priority,
      dueAt: row.task.dueAt,
      assignee: {
        key: row.assigneeKey,
        nameEn: row.assigneeNameEn,
        nameAr: row.assigneeNameAr,
        department: row.assigneeDepartment,
      },
      createdBy: row.creatorKey
        ? { kind: "agent", key: row.creatorKey }
        : row.task.createdByUserId
          ? { kind: "user" }
          : null,
      executionId: row.task.executionId,
      resultSummary: row.task.resultSummary,
      failureReason: row.task.failureReason,
      subtasks: counts.find((c) => c.parentId === row.task.id)?.n ?? 0,
      createdAt: row.task.createdAt,
      startedAt: row.task.startedAt,
      finishedAt: row.task.finishedAt,
      updatedAt: row.task.updatedAt,
    }));
  }
}

/** An agent's parents, nearest first. Bounded: the chart is at most three levels. */
async function ancestorsOf(
  executor: DbLike,
  parentId: string | null,
): Promise<string[]> {
  const chain: string[] = [];
  let current = parentId;
  for (let hops = 0; current && hops < 8; hops += 1) {
    chain.push(current);
    const [row] = await executor
      .select({ parent: aiAgents.parentAgentId })
      .from(aiAgents)
      .where(eq(aiAgents.id, current));
    current = row?.parent ?? null;
  }
  return chain;
}
