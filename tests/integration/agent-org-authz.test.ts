import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import {
  aiAgentApprovals,
  aiAgentTasks,
  aiAgents,
  aiIntegrationChecks,
} from "@/server/db/schema";
import { AgentOrgService } from "@/server/services/agent-org.service";
import { AgentRecordsService } from "@/server/services/agent-records.service";
import { AgentTaskService } from "@/server/services/agent-task.service";
import { AiAgentApprovalService } from "@/server/services/ai-agent-approval.service";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";

import {
  createAdmin,
  createTestAgent,
  expectAppError,
  expectDbRefusal,
  purgeTestData,
  runtime,
  type TestAgent,
} from "./ai-agents-kit";

/**
 * Fixes from the independent authorisation review of the organisation layer
 * (D-0051, "Review fixes"). Each test names the hole it closes. Nothing calls
 * the runtime methods yet, so these are invariants for the runtime to come.
 */

const tasks = new AgentTaskService();
const records = new AgentRecordsService();
const org = new AgentOrgService();
const approvals = new AiAgentApprovalService();
const executions = new AiAgentExecutionService();

const TOOLS = [
  "catalogue.read",
  "contact.draft",
  "contact.send",
  "code.report",
];

let admin: Awaited<ReturnType<typeof createAdmin>>;
let exec: TestAgent;
let salesLead: TestAgent;
let mktLead: TestAgent;
let salesTask: TestAgent;
let salesSub: TestAgent;
let mktTask: TestAgent;
const emailChecks: string[] = [];

const setAgent = (
  agent: TestAgent,
  set: Partial<typeof aiAgents.$inferInsert>,
) => db().update(aiAgents).set(set).where(eq(aiAgents.id, agent.id));

beforeAll(async () => {
  admin = await createAdmin();
  exec = await createTestAgent({ tier: "executive", department: "ceo" });
  salesLead = await createTestAgent({
    tier: "lead",
    department: "sales",
    parentAgentId: exec.id,
  });
  mktLead = await createTestAgent({
    tier: "lead",
    department: "marketing",
    parentAgentId: exec.id,
  });
  salesTask = await createTestAgent({
    tier: "task",
    department: "sales",
    parentAgentId: salesLead.id,
    permittedTools: TOOLS,
  });
  salesSub = await createTestAgent({
    tier: "task",
    department: "sales",
    parentAgentId: salesTask.id,
    permittedTools: TOOLS,
  });
  mktTask = await createTestAgent({
    tier: "task",
    department: "marketing",
    parentAgentId: mktLead.id,
    permittedTools: TOOLS,
  });
});

afterAll(async () => {
  for (const id of emailChecks) {
    await db()
      .delete(aiIntegrationChecks)
      .where(eq(aiIntegrationChecks.id, id));
  }
  await purgeTestData();
});

const adminTask = (assignee: TestAgent, extra: object = {}) =>
  tasks.create(admin.actor, {
    title: "Follow up the open enquiries",
    assigneeKey: assignee.key,
    ...extra,
  });

async function markEmailChecked(outcome: "ok" | "failed" = "ok") {
  const [row] = await db()
    .insert(aiIntegrationChecks)
    .values({ integrationKey: "email", outcome, detail: "Test check." })
    .returning({ id: aiIntegrationChecks.id });
  emailChecks.push(row.id);
}

/** A fresh agent in Sales with its own running execution. */
async function makeWorker(extra: Partial<typeof aiAgents.$inferInsert> = {}) {
  return createTestAgent({
    tier: "task",
    department: "sales",
    parentAgentId: salesLead.id,
    permittedTools: TOOLS,
    ...extra,
  });
}

async function execution(agent: TestAgent) {
  const { executionId } = await executions.createTask(runtime, {
    agentKey: agent.key,
    description: "Follow up",
  });
  await executions.start(runtime, executionId);
  return executionId;
}

const draft = (agent: TestAgent, taskId: string, extra: object = {}) =>
  records.draftContact(runtime, {
    agentKey: agent.key,
    taskId,
    channel: "email",
    recipientKind: "parent",
    recipientRef: `user:${randomUUID()}`,
    bodySummary: "Asks the parent for the intake month.",
    ...extra,
  });

/** A contact for the task, taken as far as `upTo`. */
async function contactAt(
  agent: TestAgent,
  taskId: string,
  upTo: "drafted" | "awaiting_approval" | "approved",
) {
  const row = await draft(agent, taskId);
  if (upTo === "drafted") return { row, approvalId: null as string | null };
  const executionId = await execution(agent);
  const waiting = await records.requestContactApproval(runtime, row.id, {
    agentKey: agent.key,
    executionId,
  });
  if (upTo === "approved") {
    await approvals.decide(admin.actor, waiting.approvalId!, {
      decision: "approve",
    });
  }
  return { row, approvalId: waiting.approvalId };
}

const send = (agent: TestAgent, contactId: string) =>
  records.recordSend(runtime, contactId, {
    agentKey: agent.key,
    provider: "test-mail",
    providerMessageId: `m-${randomUUID()}`,
  });

const contactStatus = async (id: string) =>
  (await records.listContacts(admin.actor, { id }))[0].status;

const approvalStatus = async (id: string) =>
  (
    await db()
      .select({ status: aiAgentApprovals.status })
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, id))
  )[0].status;

describe("1. a finished task cannot send what was approved for it", () => {
  it("cancelling a task withdraws its unsent contacts and their approvals", async () => {
    const worker = await makeWorker();
    const task = await adminTask(worker);
    const drafted = await contactAt(worker, task.id, "drafted");
    const waiting = await contactAt(worker, task.id, "awaiting_approval");
    const approved = await contactAt(worker, task.id, "approved");

    await tasks.transition(admin.actor, task.id, { to: "cancelled" });

    for (const c of [drafted, waiting, approved]) {
      expect(await contactStatus(c.row.id)).toBe("cancelled");
    }
    expect(await approvalStatus(waiting.approvalId!)).toBe("cancelled");
    expect(await approvalStatus(approved.approvalId!)).toBe("cancelled");

    await markEmailChecked();
    await expectAppError(() => send(worker, approved.row.id), "conflict");
  });

  it("failing a task does the same", async () => {
    const worker = await makeWorker();
    const task = await adminTask(worker);
    const approved = await contactAt(worker, task.id, "approved");
    await tasks.transition(runtime, task.id, {
      agentKey: worker.key,
      to: "failed",
      failureReason: "The school asked us to stop.",
    });
    expect(await contactStatus(approved.row.id)).toBe("cancelled");
    expect(await approvalStatus(approved.approvalId!)).toBe("cancelled");
  });

  it("cancelling a parent reaches the contacts of its subtasks, however deep", async () => {
    const worker = await makeWorker();
    const parent = await adminTask(worker);
    const child = await adminTask(worker, { parentTaskId: parent.id });
    const grandchild = await adminTask(worker, { parentTaskId: child.id });
    const deep = await contactAt(worker, grandchild.id, "approved");
    await tasks.transition(admin.actor, parent.id, { to: "cancelled" });
    expect(await contactStatus(deep.row.id)).toBe("cancelled");
    expect(await approvalStatus(deep.approvalId!)).toBe("cancelled");
  });

  it("leaves a contact that was already sent, and another task's contacts, alone", async () => {
    const worker = await makeWorker();
    const mine = await adminTask(worker);
    const other = await adminTask(worker);
    await markEmailChecked();
    const sentContact = await contactAt(worker, mine.id, "approved");
    await send(worker, sentContact.row.id);
    const untouched = await contactAt(worker, other.id, "approved");
    await tasks.transition(admin.actor, mine.id, { to: "cancelled" });
    expect(await contactStatus(sentContact.row.id)).toBe("sent");
    expect(await contactStatus(untouched.row.id)).toBe("approved");
  });

  it("recordSend itself refuses a finished task, and does not spend the approval", async () => {
    const worker = await makeWorker();
    const task = await adminTask(worker);
    const approved = await contactAt(worker, task.id, "approved");
    await markEmailChecked();
    // Finish the task behind the service's back: only recordSend's own check
    // stands between the approval and a recorded send.
    await db()
      .update(aiAgentTasks)
      .set({ status: "cancelled", finishedAt: new Date() })
      .where(eq(aiAgentTasks.id, task.id));
    await expectAppError(() => send(worker, approved.row.id), "conflict");
    expect(await approvalStatus(approved.approvalId!)).toBe("approved");
    expect(await contactStatus(approved.row.id)).toBe("approved");
  });
});

describe("2. prohibition and the kill switch hold at send time", () => {
  it("refuses a send once contact.send is taken away after approval", async () => {
    const worker = await makeWorker();
    const task = await adminTask(worker);
    const approved = await contactAt(worker, task.id, "approved");
    await markEmailChecked();
    await setAgent(worker, { permittedTools: ["contact.draft"] });
    await expectAppError(() => send(worker, approved.row.id), "forbidden");
    expect(await approvalStatus(approved.approvalId!)).toBe("approved");
  });

  it("refuses a send once the action is prohibited after approval", async () => {
    const worker = await makeWorker();
    const task = await adminTask(worker);
    const approved = await contactAt(worker, task.id, "approved");
    await markEmailChecked();
    await setAgent(worker, { permittedTools: ["contact.draft"] });
    await org.setProhibitedActions(admin.actor, worker.key, {
      prohibitedActions: ["contact.send"],
    });
    await expectAppError(() => send(worker, approved.row.id), "forbidden");
  });

  it("refuses a send from a paused or disabled agent", async () => {
    const worker = await makeWorker();
    const task = await adminTask(worker);
    const approved = await contactAt(worker, task.id, "approved");
    await markEmailChecked();
    await setAgent(worker, { controlState: "paused", pausedAt: new Date() });
    await expectAppError(() => send(worker, approved.row.id), "forbidden");
    await setAgent(worker, {
      controlState: "active",
      pausedAt: null,
      implementationStatus: "disabled",
      previousImplementationStatus: "connected",
      disabledAt: new Date(),
    });
    await expectAppError(() => send(worker, approved.row.id), "forbidden");
  });
});

describe("3. a paused or disabled agent writes no new records", () => {
  const stopped: [string, Partial<typeof aiAgents.$inferInsert>][] = [
    ["paused", { controlState: "paused", pausedAt: new Date() }],
    [
      "disabled",
      {
        implementationStatus: "disabled",
        previousImplementationStatus: "connected",
        disabledAt: new Date(),
      },
    ],
  ];

  for (const [name, state] of stopped) {
    it(`refuses a ${name} agent a decision, a draft, an approval request and a code report`, async () => {
      const worker = await makeWorker();
      const task = await adminTask(worker);
      const drafted = await draft(worker, task.id);
      const executionId = await execution(worker);
      await setAgent(worker, state);

      const calls: (() => Promise<unknown>)[] = [
        () =>
          records.recordDecision(runtime, {
            agentKey: worker.key,
            taskId: task.id,
            kind: "plan",
            summary: "x",
          }),
        () => draft(worker, task.id),
        () =>
          records.requestContactApproval(runtime, drafted.id, {
            agentKey: worker.key,
            executionId,
          }),
        () =>
          records.reportCodeChange(runtime, {
            agentKey: worker.key,
            kind: "pull_request",
            repo: "a/b",
            branch: "feature/x",
            prNumber: 1 + Math.floor(Math.random() * 1_000_000),
            title: "x",
          }),
      ];
      for (const call of calls) await expectAppError(call, "forbidden");
    });

    it(`refuses a ${name} agent 'running', 'waiting_approval' and 'done', but lets it fail or cancel the work`, async () => {
      const worker = await makeWorker();
      const running = await adminTask(worker);
      await tasks.transition(runtime, running.id, {
        agentKey: worker.key,
        to: "running",
      });
      const stoppable = await adminTask(worker);
      const queued = await adminTask(worker);
      await setAgent(worker, state);

      const as = (id: string, params: object) =>
        tasks.transition(runtime, id, { agentKey: worker.key, ...params });
      await expectAppError(
        () => as(running.id, { to: "done", resultSummary: "Finished." }),
        "forbidden",
      );
      await expectAppError(
        () => as(running.id, { to: "waiting_approval" }),
        "forbidden",
      );
      expect(
        (await as(running.id, { to: "failed", failureReason: "Stopped." }))
          .status,
      ).toBe("failed");
      expect((await as(stoppable.id, { to: "cancelled" })).status).toBe(
        "cancelled",
      );
      expect(
        (await as(queued.id, { to: "failed", failureReason: "Stopped." }))
          .status,
      ).toBe("failed");
    });

    it(`still lets a ${name} agent report that a send failed`, async () => {
      const worker = await makeWorker();
      const task = await adminTask(worker);
      const approved = await contactAt(worker, task.id, "approved");
      await setAgent(worker, state);
      const failed = await records.recordSendFailure(runtime, approved.row.id, {
        agentKey: worker.key,
        reason: "Mailbox full.",
      });
      expect(failed.status).toBe("failed");
    });
  }
});

describe("4. a subtask goes under a task the creator is part of", () => {
  const sub = (creator: TestAgent, assignee: TestAgent, parentTaskId: string) =>
    tasks.create(runtime, {
      title: "A subtask",
      assigneeKey: assignee.key,
      createdByAgentKey: creator.key,
      parentTaskId,
    });

  it("refuses a lead hanging a subtask under another department's task", async () => {
    const root = await adminTask(salesTask);
    await expectAppError(() => sub(mktLead, mktTask, root.id), "forbidden");
    await expectAppError(() => sub(mktTask, mktTask, root.id), "forbidden");
    // Same department, but a sibling that is neither its owner nor above it.
    const sibling = await makeWorker();
    await expectAppError(() => sub(sibling, sibling, root.id), "forbidden");
  });

  it("allows the assignee, its ancestors, the executive and an administrator", async () => {
    const root = await adminTask(salesTask);
    await sub(salesTask, salesTask, root.id);
    await sub(salesTask, salesSub, root.id);
    await sub(salesLead, salesTask, root.id);
    await sub(exec, mktTask, root.id);
    await adminTask(mktTask, { parentTaskId: root.id });
  });

  it("allows the agent that created the parent, even after it was reassigned", async () => {
    const parent = await tasks.create(runtime, {
      title: "Delegated",
      assigneeKey: salesSub.key,
      createdByAgentKey: salesTask.key,
    });
    await tasks.reassign(admin.actor, parent.id, { assigneeKey: mktTask.key });
    // salesTask made the parent; it is not mktTask nor above it.
    await sub(salesTask, salesTask, parent.id);
    await expectAppError(() => sub(salesSub, salesSub, parent.id), "forbidden");
  });
});

describe("5. two placements cannot build a loop", () => {
  const place = (a: TestAgent, parent: TestAgent) =>
    org.place(admin.actor, a.key, {
      tier: "task",
      department: "sales",
      parentKey: parent.key,
    });

  it("lets exactly one of A under B and B under A through", async () => {
    for (let round = 0; round < 8; round += 1) {
      const a = await makeWorker();
      const b = await makeWorker();
      const results = await Promise.allSettled([place(a, b), place(b, a)]);
      const ok = results.filter((r) => r.status === "fulfilled");
      const refused = results.filter((r) => r.status === "rejected");
      expect(ok).toHaveLength(1);
      expect(refused).toHaveLength(1);
      expect((refused[0] as PromiseRejectedResult).reason).toMatchObject({
        code: "conflict",
      });
    }
  });

  it("holds in the database too: the trigger serialises concurrent placements", async () => {
    const a = await makeWorker();
    const b = await makeWorker();
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let firstUpdated!: () => void;
    const updated = new Promise<void>((resolve) => (firstUpdated = resolve));
    const first = db().transaction(async (tx) => {
      await tx
        .update(aiAgents)
        .set({ parentAgentId: b.id })
        .where(eq(aiAgents.id, a.id));
      firstUpdated();
      await held;
    });
    await updated;
    const second = db().transaction(async (tx) => {
      await tx
        .update(aiAgents)
        .set({ parentAgentId: a.id })
        .where(eq(aiAgents.id, b.id));
    });
    // Observed from now on, so its rejection is never "unhandled" while the
    // first transaction is still being awaited.
    second.catch(() => undefined);
    // Give the second a real chance to run before the first commits.
    await new Promise((resolve) => setTimeout(resolve, 400));
    release();
    await first;
    await expectDbRefusal(() => second, "ai_agents_no_cycle");
    const [rowA] = await db()
      .select()
      .from(aiAgents)
      .where(eq(aiAgents.id, a.id));
    const [rowB] = await db()
      .select()
      .from(aiAgents)
      .where(eq(aiAgents.id, b.id));
    expect(rowA.parentAgentId).toBe(b.id);
    expect(rowB.parentAgentId).toBe(salesLead.id);
  });
});

describe("8. a contact's approval is a contact.send approval, used once", () => {
  it("refuses a contact tied to an approval for another action, or to one approval twice", async () => {
    const worker = await makeWorker({
      permittedTools: [...TOOLS, "content.publish"],
    });
    const task = await adminTask(worker);
    const first = await contactAt(worker, task.id, "awaiting_approval");
    const second = await draft(worker, task.id);
    // Another contact cannot borrow the same approval.
    await expectDbRefusal(
      () =>
        db().execute(
          sql`update ai_agent_contacts set status = 'awaiting_approval',
              approval_id = ${first.approvalId} where id = ${second.id}`,
        ),
      "ai_agent_contacts_approval_uidx",
    );
    // An approval for a different action does not authorise a send.
    const executionId = await execution(worker);
    const { approvalId } = await executions.requestApproval(
      runtime,
      executionId,
      {
        actionKey: "content.publish",
        description: "Publish a page.",
      },
    );
    await expectDbRefusal(
      () =>
        db().execute(
          sql`update ai_agent_contacts set status = 'awaiting_approval',
              approval_id = ${approvalId} where id = ${second.id}`,
        ),
      "ai_agent_contacts_approval_action",
    );
  });
});

/** Second review: the kill switch and the task tree, harder cases. */

type Implementation = "planned" | "in_development";
type Stop = "paused" | "pause_requested" | "disabled";

/** What to write on an agent row to make it `implementation` AND stopped. */
function stoppedPatch(
  implementation: Implementation,
  stop: Stop,
): Partial<typeof aiAgents.$inferInsert> {
  const base = { implementationStatus: implementation, connectedAt: null };
  if (stop === "paused") {
    return { ...base, controlState: "paused", pausedAt: new Date() };
  }
  if (stop === "pause_requested") {
    return {
      ...base,
      controlState: "pause_requested",
      pauseRequestedAt: new Date(),
    };
  }
  return {
    ...base,
    implementationStatus: "disabled",
    previousImplementationStatus: implementation,
    disabledAt: new Date(),
  };
}

describe("6. the kill switch holds for agents that are not built yet", () => {
  const cases: [Implementation, Stop][] = [];
  for (const implementation of ["planned", "in_development"] as const) {
    for (const stop of ["paused", "pause_requested", "disabled"] as const) {
      cases.push([implementation, stop]);
    }
  }

  for (const [implementation, stop] of cases) {
    it(`refuses a ${implementation} agent that is ${stop}: every write, and spending an approval`, async () => {
      const worker = await makeWorker();
      const task = await adminTask(worker);
      const running = await adminTask(worker);
      await tasks.transition(runtime, running.id, {
        agentKey: worker.key,
        to: "running",
      });
      const queued = await adminTask(worker);
      const approved = await contactAt(worker, task.id, "approved");
      const drafted = await draft(worker, task.id);
      const executionId = await execution(worker);
      const [{ executionId: approvedExecution }] = await db()
        .select({ executionId: aiAgentApprovals.executionId })
        .from(aiAgentApprovals)
        .where(eq(aiAgentApprovals.id, approved.approvalId!));
      await markEmailChecked();

      await setAgent(worker, stoppedPatch(implementation, stop));

      const as = (id: string, params: object) =>
        tasks.transition(runtime, id, { agentKey: worker.key, ...params });
      const calls: (() => Promise<unknown>)[] = [
        () => send(worker, approved.row.id),
        () => draft(worker, task.id),
        () =>
          records.recordDecision(runtime, {
            agentKey: worker.key,
            taskId: task.id,
            kind: "plan",
            summary: "x",
          }),
        () =>
          records.requestContactApproval(runtime, drafted.id, {
            agentKey: worker.key,
            executionId,
          }),
        () =>
          records.reportCodeChange(runtime, {
            agentKey: worker.key,
            kind: "pull_request",
            repo: "a/b",
            branch: "feature/x",
            prNumber: 1 + Math.floor(Math.random() * 1_000_000),
            title: "x",
          }),
        () => as(queued.id, { to: "running" }),
        () => as(running.id, { to: "done", resultSummary: "Done." }),
        () =>
          approvals.consume(runtime, {
            executionId: approvedExecution,
            actionKey: "contact.send",
            approvalId: approved.approvalId!,
          }),
      ];
      for (const call of calls) await expectAppError(call, "forbidden");
      expect(await approvalStatus(approved.approvalId!)).toBe("approved");
    });
  }

  it("still lets an active agent that is not built yet be checked (the old behaviour)", async () => {
    const worker = await makeWorker();
    const task = await adminTask(worker);
    const approved = await contactAt(worker, task.id, "approved");
    const [{ executionId }] = await db()
      .select({ executionId: aiAgentApprovals.executionId })
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, approved.approvalId!));
    await setAgent(worker, {
      implementationStatus: "planned",
      connectedAt: null,
    });
    await approvals.consume(runtime, {
      executionId,
      actionKey: "contact.send",
      approvalId: approved.approvalId!,
    });
    expect(await approvalStatus(approved.approvalId!)).toBe("consumed");
  });
});

describe("7. an ended ancestor stops a send, whatever the cancel cascade saw", () => {
  it("refuses a send whose parent or grandparent task has ended", async () => {
    const worker = await makeWorker();
    const root = await adminTask(worker);
    const child = await adminTask(worker, { parentTaskId: root.id });
    const grandchild = await adminTask(worker, { parentTaskId: child.id });
    const approved = await contactAt(worker, grandchild.id, "approved");
    await markEmailChecked();
    // End the root behind the cascade's back, as a grandchild the snapshot missed
    // would stay: open itself, under an ended ancestor.
    await db()
      .update(aiAgentTasks)
      .set({ status: "cancelled", finishedAt: new Date() })
      .where(eq(aiAgentTasks.id, root.id));
    await expectAppError(() => send(worker, approved.row.id), "conflict");
    expect(await approvalStatus(approved.approvalId!)).toBe("approved");
    expect(await contactStatus(approved.row.id)).toBe("approved");
  });

  it("refuses when only the middle task has ended", async () => {
    const worker = await makeWorker();
    const root = await adminTask(worker);
    const child = await adminTask(worker, { parentTaskId: root.id });
    const grandchild = await adminTask(worker, { parentTaskId: child.id });
    const approved = await contactAt(worker, grandchild.id, "approved");
    await markEmailChecked();
    await db()
      .update(aiAgentTasks)
      .set({ status: "cancelled", finishedAt: new Date() })
      .where(eq(aiAgentTasks.id, child.id));
    await expectAppError(() => send(worker, approved.row.id), "conflict");
  });

  it("still sends when every ancestor is open", async () => {
    const worker = await makeWorker();
    const root = await adminTask(worker);
    const child = await adminTask(worker, { parentTaskId: root.id });
    const approved = await contactAt(worker, child.id, "approved");
    await markEmailChecked();
    expect((await send(worker, approved.row.id)).status).toBe("sent");
  });
});

describe("9. loose ends", () => {
  it("L1: a pause that is mid-commit is not missed by a send", async () => {
    const worker = await makeWorker();
    const task = await adminTask(worker);
    const approved = await contactAt(worker, task.id, "approved");
    await markEmailChecked();
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let paused!: () => void;
    const pausedSignal = new Promise<void>((resolve) => (paused = resolve));
    const pauser = db().transaction(async (tx) => {
      await tx
        .update(aiAgents)
        .set({ controlState: "paused", pausedAt: new Date() })
        .where(eq(aiAgents.id, worker.id));
      paused();
      await held;
    });
    await pausedSignal;
    const sending = send(worker, approved.row.id).then(
      () => null,
      (error: unknown) => error,
    );
    await new Promise((resolve) => setTimeout(resolve, 400));
    release();
    await pauser;
    expect(await sending).toMatchObject({ code: "forbidden" });
    expect(await approvalStatus(approved.approvalId!)).toBe("approved");
  });

  it("L2: a failed send leaves no live approval behind", async () => {
    const worker = await makeWorker();
    const task = await adminTask(worker);
    const approved = await contactAt(worker, task.id, "approved");
    await records.recordSendFailure(runtime, approved.row.id, {
      agentKey: worker.key,
      reason: "Mailbox full.",
    });
    expect(await contactStatus(approved.row.id)).toBe("failed");
    expect(await approvalStatus(approved.approvalId!)).toBe("cancelled");
  });

  it("L3: a task that is done withdraws a contact that was approved but never sent", async () => {
    const worker = await makeWorker();
    const task = await adminTask(worker);
    const approved = await contactAt(worker, task.id, "approved");
    await tasks.transition(runtime, task.id, {
      agentKey: worker.key,
      to: "running",
    });
    await tasks.transition(runtime, task.id, {
      agentKey: worker.key,
      to: "done",
      resultSummary: "Finished.",
    });
    expect(await contactStatus(approved.row.id)).toBe("cancelled");
    expect(await approvalStatus(approved.approvalId!)).toBe("cancelled");
  });
});
