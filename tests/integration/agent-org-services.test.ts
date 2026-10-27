import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { TRACK_STATES } from "@/server/domain/agent-track";
import {
  aiAgentApprovals,
  aiAgentEvents,
  aiAgents,
  aiIntegrationChecks,
} from "@/server/db/schema";
import { AgentOrgService } from "@/server/services/agent-org.service";
import { AgentRecordsService } from "@/server/services/agent-records.service";
import { AgentTaskService } from "@/server/services/agent-task.service";
import { AiAgentApprovalService } from "@/server/services/ai-agent-approval.service";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";

import {
  anonymous,
  createAdmin,
  createTestAgent,
  expectAppError,
  purgeTestData,
  runtime,
  userActor,
  type TestAgent,
} from "./ai-agents-kit";

/**
 * The organisation layer's services (D-0051). Refusals first: who may NOT do
 * what, then what each door allows. Every agent here is the test's own, so
 * nothing depends on the planned agents' state.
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

async function agentRow(agent: TestAgent) {
  const [row] = await db()
    .select()
    .from(aiAgents)
    .where(eq(aiAgents.id, agent.id));
  return row;
}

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

/** A queued root task assigned by the administrator. */
const adminTask = (assignee: TestAgent, extra: object = {}) =>
  tasks.create(admin.actor, {
    title: "Follow up the open enquiries",
    assigneeKey: assignee.key,
    ...extra,
  });

describe("who may touch the organisation layer", () => {
  const strangers: [string, Actor, "unauthenticated" | "forbidden"][] = [
    ["an anonymous visitor", anonymous, "unauthenticated"],
    ["a parent", userActor("parent"), "forbidden"],
    ["a student", userActor("student"), "forbidden"],
    ["a school", userActor("school"), "forbidden"],
    ["an agent (human advisor)", userActor("agent"), "forbidden"],
  ];

  for (const [who, actor, code] of strangers) {
    it(`refuses ${who} everything: reads and writes`, async () => {
      const id = randomUUID();
      const calls: (() => Promise<unknown>)[] = [
        () => tasks.list(actor),
        () => tasks.get(actor, id),
        () => tasks.create(actor, { title: "x", assigneeKey: salesTask.key }),
        () => tasks.reassign(actor, id, { assigneeKey: salesTask.key }),
        () => tasks.transition(actor, id, { to: "cancelled" }),
        () => records.listDecisions(actor),
        () => records.listContacts(actor),
        () => records.listCodeChanges(actor),
        () => records.cancelContact(actor, id),
        () => org.roster(actor),
        () =>
          org.place(actor, salesTask.key, {
            tier: "task",
            department: "sales",
            parentKey: null,
          }),
        () =>
          org.setProhibitedActions(actor, salesTask.key, {
            prohibitedActions: [],
          }),
      ];
      for (const call of calls) await expectAppError(call, code);
    });
  }

  it("keeps the runtime's doors shut to every person, administrators included", async () => {
    const task = await adminTask(salesTask);
    const id = randomUUID();
    const calls: (() => Promise<unknown>)[] = [
      () =>
        records.recordDecision(admin.actor, {
          agentKey: salesTask.key,
          taskId: task.id,
          kind: "plan",
          summary: "x",
        }),
      () =>
        records.draftContact(admin.actor, {
          agentKey: salesTask.key,
          taskId: task.id,
          channel: "email",
          recipientKind: "parent",
          recipientRef: `user:${randomUUID()}`,
          bodySummary: "x",
        }),
      () =>
        records.recordSend(admin.actor, id, {
          agentKey: salesTask.key,
          provider: "p",
          providerMessageId: "m",
        }),
      () =>
        records.reportCodeChange(admin.actor, {
          agentKey: salesTask.key,
          kind: "pull_request",
          repo: "a/b",
          branch: "feature/x",
          prNumber: 1,
          title: "x",
        }),
    ];
    for (const call of calls) await expectAppError(call, "forbidden");
  });

  it("does not let the runtime (so no agent, and not the CEO) decide an approval", async () => {
    // The runtime is a system actor, not a user, so the role check refuses it
    // as "not signed in as a person" rather than "wrong role". Either way: refused.
    await expectAppError(
      () => approvals.decide(runtime, randomUUID(), { decision: "approve" }),
      "unauthenticated",
    );
  });

  it("does not let an administrator move a task along; they can only cancel it", async () => {
    const task = await adminTask(salesTask);
    await expectAppError(
      () => tasks.transition(admin.actor, task.id, { to: "running" }),
      "forbidden",
    );
    await expectAppError(
      () => tasks.transition(admin.actor, task.id, { to: "done" }),
      "forbidden",
    );
  });
});

describe("creating tasks", () => {
  it("lets an administrator create a task, with a reference, a queued status and an event", async () => {
    const task = await adminTask(salesTask, {
      goal: "Reply to every open enquiry",
      plan: [{ step: "List the enquiries", state: "todo" }],
      priority: 2,
    });
    expect(task.reference).toMatch(/^TSK-[A-Z0-9]{8}$/);
    expect(task).toMatchObject({
      status: "queued",
      depth: 0,
      priority: 2,
      createdBy: { kind: "user" },
      assignee: { key: salesTask.key, department: "sales" },
    });
    expect(task.plan).toEqual([{ step: "List the enquiries", state: "todo" }]);
    const events = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.orgTaskId, task.id));
    expect(events.map((e) => e.type)).toEqual(["org.task_created"]);
  });

  it("refuses a malformed request and names no internals", async () => {
    for (const body of [
      {},
      { title: "", assigneeKey: salesTask.key },
      { title: "x", assigneeKey: salesTask.key, priority: 9 },
      { title: "x", assigneeKey: salesTask.key, surprise: true },
      { title: "x", assigneeKey: salesTask.key, plan: [{ step: "" }] },
      { title: "x", assigneeKey: salesTask.key, plan: "do things" },
    ]) {
      await expectAppError(
        () => tasks.create(admin.actor, body),
        "validation_failed",
      );
    }
    await expectAppError(
      () =>
        tasks.create(admin.actor, { title: "x", assigneeKey: "no-such-agent" }),
      "not_found",
    );
  });

  it("makes the creator exactly one of a person or an agent", async () => {
    await expectAppError(
      () => adminTask(salesTask, { createdByAgentKey: exec.key }),
      "validation_failed",
    );
    await expectAppError(
      () => tasks.create(runtime, { title: "x", assigneeKey: salesTask.key }),
      "validation_failed",
    );
  });

  it("redacts a secret in the title, goal and plan before it is stored", async () => {
    const task = await adminTask(salesTask, {
      title: "Use password: hunter2hunter2 for the portal",
      goal: "Key sk-ant-abcdefghijklmnopqrstuv",
      plan: [{ step: "Send token: abcdef123456789", state: "todo" }],
    });
    const stored = JSON.stringify(task);
    expect(stored).not.toContain("hunter2hunter2");
    expect(stored).not.toContain("sk-ant-abcdefghijklmnopqrstuv");
    expect(stored).not.toContain("abcdef123456789");
  });

  it("will not give work to a disabled agent", async () => {
    const off = await createTestAgent({
      tier: "task",
      department: "sales",
      parentAgentId: salesLead.id,
      implementationStatus: "disabled",
      previousImplementationStatus: "connected",
      disabledAt: new Date(),
    });
    await expectAppError(() => adminTask(off), "conflict");
  });
});

describe("authority when an agent creates work", () => {
  const as = (creator: TestAgent, assignee: TestAgent, extra: object = {}) =>
    tasks.create(runtime, {
      title: "A delegated task",
      assigneeKey: assignee.key,
      createdByAgentKey: creator.key,
      ...extra,
    });

  it("lets the executive give work to any agent in any department", async () => {
    const t = await as(exec, mktTask);
    expect(t.createdBy).toEqual({ kind: "agent", key: exec.key });
    await as(exec, salesLead);
  });

  it("lets a lead give work only within its own department", async () => {
    await as(salesLead, salesTask);
    await expectAppError(() => as(salesLead, mktTask), "forbidden");
    await expectAppError(() => as(salesLead, mktLead), "forbidden");
  });

  it("lets a task agent give work only to itself or its own sub-agents", async () => {
    await as(salesTask, salesTask);
    await as(salesTask, salesSub);
    await expectAppError(() => as(salesTask, salesLead), "forbidden");
    await expectAppError(() => as(salesTask, mktTask), "forbidden");
    // A sub-agent cannot reach up to its parent.
    await expectAppError(() => as(salesSub, salesTask), "forbidden");
  });

  it("refuses work from a paused agent", async () => {
    const paused = await createTestAgent({
      tier: "lead",
      department: "finance",
      parentAgentId: exec.id,
      controlState: "paused",
      pausedAt: new Date(),
    });
    await expectAppError(() => as(paused, salesTask), "forbidden");
  });
});

describe("subtasks", () => {
  it("nests to four levels and no further", async () => {
    let parent = await adminTask(salesTask);
    for (let depth = 1; depth <= 3; depth++) {
      parent = await adminTask(salesTask, { parentTaskId: parent.id });
      expect(parent.depth).toBe(depth);
    }
    await expectAppError(
      () => adminTask(salesTask, { parentTaskId: parent.id }),
      "conflict",
    );
  });

  it("cannot be added to a finished task, or a task that is not there", async () => {
    const parent = await adminTask(salesTask);
    await tasks.transition(admin.actor, parent.id, { to: "cancelled" });
    await expectAppError(
      () => adminTask(salesTask, { parentTaskId: parent.id }),
      "conflict",
    );
    await expectAppError(
      () => adminTask(salesTask, { parentTaskId: randomUUID() }),
      "not_found",
    );
  });

  it("holds a parent open until every subtask is finished", async () => {
    const parent = await adminTask(salesTask);
    const child = await adminTask(salesTask, { parentTaskId: parent.id });
    expect((await tasks.get(admin.actor, parent.id)).subtasks).toBe(1);

    const go = (id: string, to: string, extra: object = {}) =>
      tasks.transition(runtime, id, { to, agentKey: salesTask.key, ...extra });
    await go(parent.id, "running");
    const refused = await expectAppError(
      () => go(parent.id, "done"),
      "conflict",
    );
    expect(refused.details).toMatchObject({ reason: "open_subtasks" });

    await go(child.id, "running");
    await go(child.id, "done", { resultSummary: "Child finished." });
    const done = await go(parent.id, "done", {
      resultSummary: "All finished.",
    });
    expect(done).toMatchObject({
      status: "done",
      resultSummary: "All finished.",
    });
    expect(done.finishedAt).not.toBeNull();
  });

  it("is cancelled with its parent, however deep", async () => {
    const parent = await adminTask(salesTask);
    const child = await adminTask(salesTask, { parentTaskId: parent.id });
    const grandchild = await adminTask(salesTask, { parentTaskId: child.id });
    const cancelled = await tasks.transition(admin.actor, parent.id, {
      to: "cancelled",
    });
    expect(cancelled.status).toBe("cancelled");
    expect((await tasks.get(admin.actor, child.id)).status).toBe("cancelled");
    expect((await tasks.get(admin.actor, grandchild.id)).status).toBe(
      "cancelled",
    );
    const events = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.orgTaskId, parent.id))
      .orderBy(aiAgentEvents.seq);
    expect(events.at(-1)?.data).toMatchObject({ cancelledSubtasks: 2 });
  });
});

describe("moving a task along", () => {
  const as = (agent: TestAgent, id: string, params: object) =>
    tasks.transition(runtime, id, { agentKey: agent.key, ...params });

  it("lets only the assignee report on its own task", async () => {
    const task = await adminTask(salesTask);
    await expectAppError(
      () => as(mktTask, task.id, { to: "running" }),
      "forbidden",
    );
    await expectAppError(
      () => as(salesLead, task.id, { to: "running" }),
      "forbidden",
    );
    expect(
      (await as(salesTask, task.id, { to: "running" })).startedAt,
    ).not.toBeNull();
  });

  it("follows the state machine and cannot leave a final state", async () => {
    const task = await adminTask(salesTask);
    await expectAppError(
      () => as(salesTask, task.id, { to: "done" }),
      "conflict",
    );
    await as(salesTask, task.id, { to: "running" });
    await as(salesTask, task.id, { to: "waiting_approval" });
    await as(salesTask, task.id, { to: "running" });
    await as(salesTask, task.id, {
      to: "failed",
      failureReason: "The portal was down.",
    });
    await expectAppError(
      () => as(salesTask, task.id, { to: "running" }),
      "conflict",
    );
    await expectAppError(
      () => tasks.transition(admin.actor, task.id, { to: "cancelled" }),
      "conflict",
    );
  });

  it("says why a task failed, and refuses a failure with no reason", async () => {
    const task = await adminTask(salesTask);
    await as(salesTask, task.id, { to: "running" });
    await expectAppError(
      () => as(salesTask, task.id, { to: "failed" }),
      "validation_failed",
    );
    const failed = await as(salesTask, task.id, {
      to: "failed",
      failureReason: "No answer from the school.",
    });
    expect(failed).toMatchObject({
      status: "failed",
      failureReason: "No answer from the school.",
    });
  });

  it("will not let a paused or not-yet-built agent start work or finish it as done, but lets it stop it", async () => {
    const worker = await createTestAgent({
      tier: "task",
      department: "sales",
      parentAgentId: salesLead.id,
    });
    const started = await adminTask(worker);
    await as(worker, started.id, { to: "running" });
    await db()
      .update(aiAgents)
      .set({ controlState: "paused", pausedAt: new Date() })
      .where(eq(aiAgents.id, worker.id));
    const waiting = await adminTask(worker);
    await expectAppError(
      () => as(worker, waiting.id, { to: "running" }),
      "forbidden",
    );
    // D-0051 "Review fixes": a paused agent does not finish work as done...
    await expectAppError(
      () =>
        as(worker, started.id, {
          to: "done",
          resultSummary: "Finished while paused.",
        }),
      "forbidden",
    );
    // ...but it can report that the work was stopped.
    expect(
      (
        await as(worker, started.id, {
          to: "failed",
          failureReason: "Paused by an administrator.",
        })
      ).status,
    ).toBe("failed");

    const planned = await createTestAgent({
      implementationStatus: "planned",
      connectedAt: null,
    });
    const queued = await adminTask(planned);
    await expectAppError(
      () => as(planned, queued.id, { to: "running" }),
      "forbidden",
    );
  });

  it("will not link an execution that belongs to another agent", async () => {
    const task = await adminTask(salesTask);
    const { executionId } = await executions.createTask(runtime, {
      agentKey: mktTask.key,
      description: "Someone else's run",
    });
    await expectAppError(
      () => as(salesTask, task.id, { to: "running", executionId }),
      "not_found",
    );
    const mine = await executions.createTask(runtime, {
      agentKey: salesTask.key,
      description: "My run",
    });
    const linked = await as(salesTask, task.id, {
      to: "running",
      executionId: mine.executionId,
    });
    expect(linked.executionId).toBe(mine.executionId);
  });

  it("reassigns only queued work, and only for an administrator", async () => {
    const task = await adminTask(salesTask);
    const moved = await tasks.reassign(admin.actor, task.id, {
      assigneeKey: salesSub.key,
    });
    expect(moved.assignee.key).toBe(salesSub.key);
    await expectAppError(
      () => tasks.reassign(runtime, task.id, { assigneeKey: salesTask.key }),
      "unauthenticated",
    );
    await expectAppError(
      () => tasks.reassign(admin.actor, task.id, { assigneeKey: salesSub.key }),
      "conflict",
    );
    await as(salesSub, task.id, { to: "running" });
    await expectAppError(
      () =>
        tasks.reassign(admin.actor, task.id, { assigneeKey: salesTask.key }),
      "conflict",
    );
  });

  it("filters the list by department, assignee and status", async () => {
    const mine = await adminTask(mktTask, { title: "Marketing only" });
    const bySales = await tasks.list(admin.actor, {
      department: "sales",
      limit: 300,
    });
    expect(bySales.find((t) => t.id === mine.id)).toBeUndefined();
    const byMarketing = await tasks.list(admin.actor, {
      department: "marketing",
      status: "queued",
      limit: 300,
    });
    expect(byMarketing.find((t) => t.id === mine.id)).toBeDefined();
    expect(
      (await tasks.list(runtime, { assigneeKey: mktTask.key })).length,
    ).toBeGreaterThan(0);
  });
});

describe("decisions", () => {
  const decide = (agent: TestAgent, taskId: string, extra: object = {}) =>
    records.recordDecision(runtime, {
      agentKey: agent.key,
      taskId,
      kind: "decision",
      summary: "Contact the school first",
      options: [
        { label: "Contact the school first" },
        { label: "Email the parent", whyNot: "We have no answer yet" },
      ],
      chosen: "Contact the school first",
      rationale: "The parent is waiting on the school's answer.",
      ...extra,
    });

  it("records the summary, options, choice and rationale, and an event", async () => {
    const task = await adminTask(salesTask);
    const row = await decide(salesTask, task.id);
    expect(row).toMatchObject({
      kind: "decision",
      taskReference: task.reference,
      agentKey: salesTask.key,
      chosen: "Contact the school first",
    });
    expect(row.options).toHaveLength(2);
    const events = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.orgTaskId, task.id));
    expect(events.map((e) => e.type)).toContain("org.decision_recorded");
    expect(
      await records.listDecisions(admin.actor, { taskId: task.id }),
    ).toHaveLength(1);
  });

  it("lets an agent write only about its own tasks", async () => {
    const task = await adminTask(salesTask);
    await expectAppError(() => decide(mktTask, task.id), "forbidden");
    await expectAppError(() => decide(salesTask, randomUUID()), "not_found");
  });

  it("holds a decision to the shape: it names its choice, within the limits", async () => {
    const task = await adminTask(salesTask);
    await expectAppError(
      () => decide(salesTask, task.id, { chosen: undefined }),
      "validation_failed",
    );
    await expectAppError(
      () => decide(salesTask, task.id, { rationale: "x".repeat(1501) }),
      "validation_failed",
    );
    await expectAppError(
      () =>
        decide(salesTask, task.id, {
          options: Array.from({ length: 6 }, (_, i) => ({ label: `o${i}` })),
        }),
      "validation_failed",
    );
  });

  it("redacts secrets before storing, in every text field", async () => {
    const task = await adminTask(salesTask);
    const row = await decide(salesTask, task.id, {
      summary: "Use password: hunter2hunter2",
      chosen: "Key sk-ant-abcdefghijklmnopqrstuv",
      rationale: "Reached amal.longname@example.com on +966 50 123 4567",
      options: [
        {
          label: "token: abcdef123456789",
          whyNot: "Bearer abcdefghijklmnopqrstuvwx",
        },
      ],
    });
    const stored = JSON.stringify(row);
    for (const secret of [
      "hunter2hunter2",
      "sk-ant-abcdefghijklmnopqrstuv",
      "amal.longname",
      "966 50 123",
      "abcdef123456789",
      "abcdefghijklmnopqrstuvwx",
    ]) {
      expect(stored).not.toContain(secret);
    }
  });
});

describe("contacts: drafted is not sent", () => {
  const draft = (agent: TestAgent, taskId: string, extra: object = {}) =>
    records.draftContact(runtime, {
      agentKey: agent.key,
      taskId,
      channel: "email",
      recipientKind: "parent",
      recipientRef: `user:${randomUUID()}`,
      subject: "Your enquiry",
      bodySummary: "Asks the parent for the intake month.",
      ...extra,
    });

  /** A running execution for the agent plus a task. */
  async function ready(agent: TestAgent) {
    const task = await adminTask(agent);
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "Follow up",
    });
    await executions.start(runtime, executionId);
    return { task, executionId };
  }

  async function markEmailChecked(outcome: "ok" | "failed") {
    const [row] = await db()
      .insert(aiIntegrationChecks)
      .values({ integrationKey: "email", outcome, detail: "Test check." })
      .returning({ id: aiIntegrationChecks.id });
    emailChecks.push(row.id);
  }

  const send = (agent: TestAgent, id: string, providerMessageId?: string) =>
    records.recordSend(runtime, id, {
      agentKey: agent.key,
      provider: "test-mail",
      providerMessageId: providerMessageId ?? `m-${randomUUID()}`,
    });

  it("records a draft as NOT sent, with no provider evidence", async () => {
    const { task } = await ready(salesTask);
    const row = await draft(salesTask, task.id);
    expect(row).toMatchObject({
      status: "drafted",
      display: "not_sent",
      provider: null,
      providerMessageId: null,
      sentAt: null,
      approvalId: null,
    });
  });

  it("names a recipient by reference only: an address or a number is refused", async () => {
    const { task } = await ready(salesTask);
    for (const recipientRef of [
      "amal@example.com",
      "+966501234567",
      "user:not-a-uuid",
      "student:" + randomUUID(),
    ]) {
      await expectAppError(
        () => draft(salesTask, task.id, { recipientRef }),
        "validation_failed",
      );
    }
  });

  it("needs the permission, and the task to be the agent's", async () => {
    const bare = await createTestAgent({
      tier: "task",
      department: "sales",
      parentAgentId: salesLead.id,
      permittedTools: ["catalogue.read"],
    });
    const task = await adminTask(bare);
    await expectAppError(() => draft(bare, task.id), "forbidden");
    const { task: other } = await ready(salesTask);
    await expectAppError(() => draft(mktTask, other.id), "forbidden");
    // "Prohibited wins over permitted" cannot be set up here: the database
    // refuses an agent that has a tool on both lists (ai_agents_tools_not_prohibited,
    // tested in agent-org-schema.test.ts), and toolAllowed is unit-tested.
  });

  it("cannot be sent before a person approves, even with email working", async () => {
    await markEmailChecked("ok");
    const { task, executionId } = await ready(salesTask);
    const row = await draft(salesTask, task.id);

    // A draft that was never put up cannot be sent.
    await expectAppError(() => send(salesTask, row.id), "conflict");

    const waiting = await records.requestContactApproval(runtime, row.id, {
      agentKey: salesTask.key,
      executionId,
    });
    expect(waiting).toMatchObject({
      status: "awaiting_approval",
      display: "not_sent",
    });
    expect(waiting.approvalId).not.toBeNull();
    // Still pending: nothing may be recorded as sent.
    await expectAppError(() => send(salesTask, row.id), "conflict");
    expect(
      (await records.listContacts(admin.actor, { id: row.id }))[0].display,
    ).toBe("not_sent");
  });

  it("is recorded as sent only after approval, a working email check and the provider's message id", async () => {
    const { task, executionId } = await ready(salesTask);
    const row = await draft(salesTask, task.id);
    const waiting = await records.requestContactApproval(runtime, row.id, {
      agentKey: salesTask.key,
      executionId,
    });

    // The contact follows the person's decision.
    await approvals.decide(admin.actor, waiting.approvalId!, {
      decision: "approve",
    });
    expect(
      (await records.listContacts(admin.actor, { id: row.id }))[0].status,
    ).toBe("approved");

    // Email last checked as failing: refused, and the approval is NOT burned.
    await markEmailChecked("failed");
    await expectAppError(() => send(salesTask, row.id), "conflict");
    const [stillApproved] = await db()
      .select()
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, waiting.approvalId!));
    expect(stillApproved.status).toBe("approved");

    // Another agent cannot record the send.
    await markEmailChecked("ok");
    await expectAppError(() => send(mktTask, row.id), "forbidden");

    const sent = await send(salesTask, row.id);
    expect(sent).toMatchObject({
      status: "sent",
      display: "sent",
      provider: "test-mail",
    });
    expect(sent.providerMessageId).toMatch(/^m-/);
    expect(sent.sentAt).not.toBeNull();
    const [spent] = await db()
      .select()
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, waiting.approvalId!));
    expect(spent.status).toBe("consumed");

    // And only once.
    await expectAppError(() => send(salesTask, row.id), "conflict");
  });

  it("refuses a provider message id that is already recorded", async () => {
    await markEmailChecked("ok");
    const providerMessageId = `dup-${randomUUID()}`;
    const make = async () => {
      const { task, executionId } = await ready(salesTask);
      const row = await draft(salesTask, task.id);
      const w = await records.requestContactApproval(runtime, row.id, {
        agentKey: salesTask.key,
        executionId,
      });
      await approvals.decide(admin.actor, w.approvalId!, {
        decision: "approve",
      });
      return row.id;
    };
    const first = await make();
    const second = await make();
    await send(salesTask, first, providerMessageId);
    await expectAppError(
      () => send(salesTask, second, providerMessageId),
      "conflict",
    );
  });

  it("cannot record a send on a channel with no integration", async () => {
    await markEmailChecked("ok");
    const { task, executionId } = await ready(salesTask);
    const row = await draft(salesTask, task.id, { channel: "whatsapp" });
    const w = await records.requestContactApproval(runtime, row.id, {
      agentKey: salesTask.key,
      executionId,
    });
    await approvals.decide(admin.actor, w.approvalId!, {
      decision: "approve",
    });
    await expectAppError(() => send(salesTask, row.id), "conflict");
  });

  it("is cancelled when its approval is rejected, and never becomes sendable", async () => {
    const { task, executionId } = await ready(salesTask);
    const row = await draft(salesTask, task.id);
    const w = await records.requestContactApproval(runtime, row.id, {
      agentKey: salesTask.key,
      executionId,
    });
    await approvals.decide(admin.actor, w.approvalId!, {
      decision: "reject",
      note: "Not now.",
    });
    expect(
      (await records.listContacts(admin.actor, { id: row.id }))[0],
    ).toMatchObject({
      status: "cancelled",
      display: "not_sent",
    });
    await markEmailChecked("ok");
    await expectAppError(() => send(salesTask, row.id), "conflict");
  });

  it("can be withdrawn by an administrator or its own agent, which withdraws the approval too", async () => {
    const { task, executionId } = await ready(salesTask);
    const row = await draft(salesTask, task.id);
    const w = await records.requestContactApproval(runtime, row.id, {
      agentKey: salesTask.key,
      executionId,
    });
    await expectAppError(
      () => records.cancelContact(runtime, row.id, { agentKey: mktTask.key }),
      "forbidden",
    );
    await expectAppError(
      () => records.cancelContact(runtime, row.id),
      "validation_failed",
    );
    expect((await records.cancelContact(admin.actor, row.id)).status).toBe(
      "cancelled",
    );
    const [approval] = await db()
      .select()
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, w.approvalId!));
    expect(approval.status).toBe("cancelled");
    await expectAppError(
      () => records.cancelContact(admin.actor, row.id),
      "conflict",
    );

    const second = await draft(salesTask, task.id);
    expect(
      (
        await records.cancelContact(runtime, second.id, {
          agentKey: salesTask.key,
        })
      ).status,
    ).toBe("cancelled");
  });

  it("records a failed send as failed, with a reason, and as not delivered", async () => {
    const { task, executionId } = await ready(salesTask);
    const row = await draft(salesTask, task.id);
    const w = await records.requestContactApproval(runtime, row.id, {
      agentKey: salesTask.key,
      executionId,
    });
    const fail = () =>
      records.recordSendFailure(runtime, row.id, {
        agentKey: salesTask.key,
        reason: "Mailbox full.",
      });
    // Not approved yet, so there was nothing to try.
    await expectAppError(fail, "conflict");
    await approvals.decide(admin.actor, w.approvalId!, {
      decision: "approve",
    });
    expect(await fail()).toMatchObject({
      status: "failed",
      display: "failed",
      failureReason: "Mailbox full.",
      providerMessageId: null,
    });
  });
});

describe("code changes", () => {
  const sha = "0123456789abcdef0123456789abcdef01234567";
  const report = (agent: TestAgent, extra: object = {}) =>
    records.reportCodeChange(runtime, {
      agentKey: agent.key,
      kind: "pull_request",
      repo: "YazanAlshareef/bridgeknowledge",
      branch: `feature/${randomUUID().slice(0, 8)}`,
      prNumber: Math.floor(Math.random() * 1_000_000) + 1,
      title: "Add the enquiry follow-up",
      ...extra,
    });

  it("records a change as reported, never as verified", async () => {
    const task = await adminTask(salesTask);
    const row = await report(salesTask, {
      taskId: task.id,
      ciStatus: "passing",
    });
    expect(row).toMatchObject({
      source: "reported",
      verifiedAt: null,
      ciStatus: "passing",
      kind: "pull_request",
    });
    const events = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.orgTaskId, task.id));
    expect(events.map((e) => e.type)).toContain("org.code_change_recorded");
  });

  it("refuses work on a protected branch, however it is spelt", async () => {
    for (const branch of [
      "main",
      "MAIN",
      "master",
      "refs/heads/main",
      " main ",
    ]) {
      await expectAppError(
        () => report(salesTask, { branch }),
        "validation_failed",
      );
    }
  });

  it("holds a commit to a 40-character sha and a pull request to a number", async () => {
    const bad: object[] = [
      { kind: "commit", prNumber: undefined },
      { kind: "commit", prNumber: undefined, sha: "abc123" },
      { kind: "commit", sha },
      { prNumber: undefined },
      { sha },
      { url: "http://example.com/pr/1" },
      { repo: "not a repo" },
    ];
    for (const extra of bad) {
      await expectAppError(() => report(salesTask, extra), "validation_failed");
    }
    const commit = await report(salesTask, {
      kind: "commit",
      prNumber: undefined,
      sha: randomUUID().replaceAll("-", "").padEnd(40, "a").slice(0, 40),
    });
    expect(commit.kind).toBe("commit");
  });

  it("refuses a duplicate, a tool the agent lacks and a task that is not its own", async () => {
    const number = Math.floor(Math.random() * 1_000_000) + 1;
    await report(salesTask, { prNumber: number });
    await expectAppError(
      () => report(salesTask, { prNumber: number }),
      "conflict",
    );

    const bare = await createTestAgent({ permittedTools: ["catalogue.read"] });
    await expectAppError(() => report(bare), "forbidden");

    const task = await adminTask(salesTask);
    await expectAppError(
      () => report(mktTask, { taskId: task.id }),
      "forbidden",
    );
  });

  it("lists by agent, newest first", async () => {
    const row = await report(salesSub);
    const list = await records.listCodeChanges(admin.actor, {
      agentKey: salesSub.key,
    });
    expect(list[0].id).toBe(row.id);
    expect(list.every((c) => c.agentKey === salesSub.key)).toBe(true);
  });
});

describe("the organisation chart", () => {
  it("lists every agent with its place, its prohibited actions and its open work", async () => {
    await adminTask(salesTask);
    const roster = await org.roster(admin.actor);
    const view = roster.agents.find((a) => a.key === salesTask.key)!;
    expect(view).toMatchObject({
      tier: "task",
      department: "sales",
      parentKey: salesLead.key,
    });
    expect(view.openTasks).toBeGreaterThan(0);
    const sales = roster.chart.departments.find(
      (d) => d.department === "sales",
    )!;
    expect(sales.members).toContain(salesTask.key);
    expect(roster.chart.departments.map((d) => d.department)).not.toContain(
      "ceo",
    );
  });

  it("carries the race-track state the Control Room draws, worked out from real state (D-0063)", async () => {
    const roster = await org.roster(admin.actor);
    expect(roster.agents.length).toBeGreaterThan(0);
    for (const agent of roster.agents) {
      expect(TRACK_STATES).toContain(agent.track);
      // A car is only ever "driving" when a run is actually running.
      if (agent.track === "driving") {
        expect(agent.runtimeStatus).toBe("running");
      }
      // An agent that is not connected and not running is in the garage.
      if (
        agent.implementationStatus !== "connected" &&
        agent.runtimeStatus === null &&
        agent.pendingApprovals === 0 &&
        agent.controlState === "active"
      ) {
        expect(agent.track).toBe("garage");
      }
    }
  });

  it("refuses a placement the rules forbid, with a reason", async () => {
    const worker = await createTestAgent();
    const bad: [object, "validation_failed" | "not_found"][] = [
      [
        { tier: "task", department: "sales", parentKey: exec.key },
        "validation_failed",
      ],
      [
        { tier: "task", department: "marketing", parentKey: salesLead.key },
        "validation_failed",
      ],
      [
        { tier: "lead", department: "sales", parentKey: salesLead.key },
        "validation_failed",
      ],
      [
        { tier: "task", department: "ceo", parentKey: null },
        "validation_failed",
      ],
      [
        { tier: "executive", department: "ceo", parentKey: exec.key },
        "validation_failed",
      ],
      [
        { tier: "task", department: "sales", parentKey: "no-such-agent" },
        "not_found",
      ],
      [
        { tier: "wizard", department: "sales", parentKey: null },
        "validation_failed",
      ],
    ];
    for (const [body, code] of bad) {
      await expectAppError(
        () => org.place(admin.actor, worker.key, body),
        code,
      );
    }
  });

  it("places an agent, and refuses a loop", async () => {
    const a = await createTestAgent();
    const b = await createTestAgent();
    await org.place(admin.actor, a.key, {
      tier: "task",
      department: "sales",
      parentKey: salesLead.key,
    });
    await org.place(admin.actor, b.key, {
      tier: "task",
      department: "sales",
      parentKey: a.key,
    });
    expect((await agentRow(b)).parentAgentId).toBe(a.id);
    await expectAppError(
      () =>
        org.place(admin.actor, a.key, {
          tier: "task",
          department: "sales",
          parentKey: b.key,
        }),
      "conflict",
    );
    expect((await agentRow(a)).parentAgentId).toBe(salesLead.id);
  });

  it("keeps prohibited and permitted apart", async () => {
    const worker = await createTestAgent({
      permittedTools: ["content.draft", "catalogue.read"],
    });
    await expectAppError(
      () =>
        org.setProhibitedActions(admin.actor, worker.key, {
          prohibitedActions: ["content.draft"],
        }),
      "conflict",
    );
    const view = await org.setProhibitedActions(admin.actor, worker.key, {
      prohibitedActions: ["git.merge", "deploy.production"],
    });
    expect(view.prohibitedActions).toEqual(["git.merge", "deploy.production"]);
    // The other door says the same: permitting a prohibited tool is refused
    // plainly, not as a database error.
    await expectAppError(
      () =>
        new AiAgentRegistryService().updateConfig(admin.actor, worker.key, {
          permittedTools: ["catalogue.read", "git.merge"],
        }),
      "conflict",
    );
    await expectAppError(
      () =>
        org.setProhibitedActions(admin.actor, worker.key, {
          prohibitedActions: ["Not A Key"],
        }),
      "validation_failed",
    );
  });
});
