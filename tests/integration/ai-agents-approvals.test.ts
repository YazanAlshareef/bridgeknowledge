import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db/client";
import { aiAgentApprovals, aiAgentEvents } from "@/server/db/schema";
import { AiAgentApprovalService } from "@/server/services/ai-agent-approval.service";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";
import { createAgentReporter } from "@/server/services/ai-agent-reporter";

import {
  anonymous,
  createAdmin,
  createTestAgent,
  expectAppError,
  purgeTestData,
  runtime,
  userActor,
} from "./ai-agents-kit";

/**
 * Human approval is enforced by the server. These tests are the ones that try
 * to get around it: acting without an approval, with a pending one, with one
 * already used, with a rejected one, after it expired, from the wrong
 * execution, and from the wrong side (an agent approving itself).
 */

const approvals = new AiAgentApprovalService();
const executions = new AiAgentExecutionService();
const registry = new AiAgentRegistryService();

let admin: Awaited<ReturnType<typeof createAdmin>>;
let otherAdmin: Awaited<ReturnType<typeof createAdmin>>;

beforeAll(async () => {
  admin = await createAdmin();
  otherAdmin = await createAdmin();
});
afterAll(purgeTestData);

/** A running execution on a fresh agent, plus an open approval for `actionKey`. */
async function runningWithRequest(actionKey = "refund.issue") {
  const agent = await createTestAgent();
  const { executionId } = await executions.createTask(runtime, {
    agentKey: agent.key,
    description: "Refund a duplicate payment",
  });
  await executions.start(runtime, executionId);
  const { approvalId } = await executions.requestApproval(
    runtime,
    executionId,
    {
      actionKey,
      description: "Refund 120.00 GBP to the customer",
      payloadSummary: "order 4471",
    },
  );
  return { agent, executionId, approvalId };
}

describe("asking for approval", () => {
  it("parks the execution as waiting for approval and puts it in the queue", async () => {
    const { agent, executionId, approvalId } = await runningWithRequest();
    const detail = await executions.get(admin.actor, executionId);
    expect(detail.status).toBe("waiting_approval");
    expect(detail.waitingOn).toBe("approval");
    expect((await registry.get(admin.actor, agent.key)).runtimeStatus).toBe(
      "waiting_for_approval",
    );

    const queue = await approvals.list(admin.actor, { status: "pending" });
    const mine = queue.find((a) => a.id === approvalId)!;
    expect(mine).toMatchObject({
      status: "pending",
      actionKey: "refund.issue",
      agentKey: agent.key,
      expired: false,
    });
    expect(
      (await registry.overview(admin.actor)).pendingApprovals,
    ).toBeGreaterThan(0);
    expect(detail.timeline.map((e) => e.type)).toContain("approval.requested");
  });

  it("will not open a second approval for the same action on the same execution", async () => {
    const { executionId } = await runningWithRequest();
    // Waiting already: it cannot ask again, and cannot be made to run.
    await expectAppError(
      () =>
        executions.requestApproval(runtime, executionId, {
          actionKey: "refund.issue",
          description: "again",
        }),
      "conflict",
    );
  });

  it("refuses to ask for a tool the agent is not permitted to use", async () => {
    const agent = await createTestAgent({ permittedTools: ["content.draft"] });
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "x",
    });
    await executions.start(runtime, executionId);
    await expectAppError(
      () =>
        executions.requestApproval(runtime, executionId, {
          actionKey: "refund.issue",
          description: "I would like to refund",
        }),
      "forbidden",
    );
  });
});

describe("only an administrator decides, and the decision is recorded", () => {
  it("refuses everyone else, including an agent trying to approve itself", async () => {
    const { approvalId } = await runningWithRequest();
    for (const actor of [
      anonymous,
      userActor("student"),
      userActor("school"),
      userActor("agent"),
      runtime, // the agent runtime itself
    ]) {
      await expect(
        approvals.decide(actor, approvalId, { decision: "approve" }),
      ).rejects.toMatchObject({
        code: expect.stringMatching(/unauthenticated|forbidden/),
      });
    }
    const [row] = await db()
      .select()
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, approvalId));
    expect(row.status).toBe("pending");
  });

  it("records who decided, when, the note, and an event naming the administrator", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    const decided = await approvals.decide(admin.actor, approvalId, {
      decision: "approve",
      note: "Checked the original payment",
    });
    expect(decided).toMatchObject({
      status: "approved",
      decidedBy: admin.email,
      decisionNote: "Checked the original payment",
    });
    expect(decided.decidedAt).not.toBeNull();

    const timeline = (await executions.get(admin.actor, executionId)).timeline;
    const event = timeline.find((e) => e.type === "approval.decided")!;
    expect(event.actor).toBe(admin.email);
    expect(event.summary).toContain("Approved");
  });

  it("rejects a malformed decision with 422 and an unknown approval with 404", async () => {
    const { approvalId } = await runningWithRequest();
    await expectAppError(
      () => approvals.decide(admin.actor, approvalId, { decision: "maybe" }),
      "validation_failed",
    );
    await expectAppError(
      () =>
        approvals.decide(admin.actor, approvalId, {
          decision: "approve",
          x: 1,
        }),
      "validation_failed",
    );
    await expectAppError(
      () =>
        approvals.decide(admin.actor, "not-a-uuid", { decision: "approve" }),
      "not_found",
    );
    await expectAppError(
      () =>
        approvals.decide(admin.actor, "00000000-0000-4000-8000-000000000000", {
          decision: "approve",
        }),
      "not_found",
    );
  });

  it("decides an approval only once: a second decision is a conflict", async () => {
    const { approvalId } = await runningWithRequest();
    await approvals.decide(admin.actor, approvalId, { decision: "reject" });
    await expectAppError(
      () => approvals.decide(admin.actor, approvalId, { decision: "approve" }),
      "conflict",
    );
  });

  it("lets exactly one of two simultaneous decisions win", async () => {
    const { approvalId } = await runningWithRequest();
    const results = await Promise.allSettled([
      approvals.decide(admin.actor, approvalId, { decision: "approve" }),
      approvals.decide(otherAdmin.actor, approvalId, { decision: "reject" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const events = await db()
      .select()
      .from(aiAgentEvents)
      .where(
        and(
          eq(aiAgentEvents.type, "approval.decided"),
          sql`${aiAgentEvents.data}->>'approvalId' = ${approvalId}`,
        ),
      );
    expect(events).toHaveLength(1);
  });

  it("cannot approve a request that has expired", async () => {
    const { approvalId } = await runningWithRequest();
    await db().execute(
      sql`update ai_agent_approvals set expires_at = now() - interval '1 minute', requested_at = now() - interval '2 minutes' where id = ${approvalId}`,
    );
    const queue = await approvals.list(admin.actor, { status: "pending" });
    expect(queue.find((a) => a.id === approvalId)!.expired).toBe(true);
    const refused = await expectAppError(
      () => approvals.decide(admin.actor, approvalId, { decision: "approve" }),
      "conflict",
    );
    expect(refused.details).toMatchObject({ reason: "expired" });
    // An expired request can still be turned down.
    await approvals.decide(admin.actor, approvalId, { decision: "reject" });
  });

  it("cancels a pending approval, and withdraws an approved one before it is used", async () => {
    const first = await runningWithRequest();
    expect(
      (
        await approvals.decide(admin.actor, first.approvalId, {
          decision: "cancel",
        })
      ).status,
    ).toBe("cancelled");

    const second = await runningWithRequest();
    await approvals.decide(admin.actor, second.approvalId, {
      decision: "approve",
    });
    expect(
      (
        await approvals.decide(admin.actor, second.approvalId, {
          decision: "cancel",
        })
      ).status,
    ).toBe("cancelled");
    // And a withdrawn approval cannot be spent.
    await expectAppError(
      () =>
        approvals.consume(runtime, {
          executionId: second.executionId,
          actionKey: "refund.issue",
          approvalId: second.approvalId,
        }),
      "forbidden",
    );
  });
});

describe("the gate: a sensitive action cannot run without a valid approval", () => {
  it("does not run the action with no approval id", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    await executions.resumeAfterApproval(runtime, executionId, approvalId);

    const action = vi.fn(async () => "refunded");
    await expectAppError(
      () =>
        executions.runTool(
          runtime,
          executionId,
          { toolKey: "refund.issue" },
          action,
        ),
      "forbidden",
    );
    expect(action).not.toHaveBeenCalled();
  });

  it("does not run the action while the approval is still pending", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    // The execution is still waiting_approval: it cannot even request the tool.
    const action = vi.fn(async () => "x");
    await expect(
      executions.runTool(
        runtime,
        executionId,
        { toolKey: "refund.issue", approvalId },
        action,
      ),
    ).rejects.toBeDefined();
    expect(action).not.toHaveBeenCalled();
    const [row] = await db()
      .select()
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, approvalId));
    expect(row.status).toBe("pending");
  });

  it("does not run the action after a rejection", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    await approvals.decide(admin.actor, approvalId, {
      decision: "reject",
      note: "Not a duplicate",
    });
    expect(
      await executions.resumeAfterApproval(runtime, executionId, approvalId),
    ).toEqual({ decision: "rejected" });

    const action = vi.fn(async () => "x");
    await expect(
      executions.runTool(
        runtime,
        executionId,
        { toolKey: "refund.issue", approvalId },
        action,
      ),
    ).rejects.toBeDefined();
    expect(action).not.toHaveBeenCalled();
    // The agent is told, and ends the execution itself.
    await executions.fail(runtime, executionId, {
      error: "Refund rejected by an administrator.",
    });
  });

  it("runs the action once with a valid approval and records the outcome and who approved", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    expect(
      await executions.resumeAfterApproval(runtime, executionId, approvalId),
    ).toEqual({ decision: "approved" });
    expect((await executions.get(admin.actor, executionId)).status).toBe(
      "running",
    );

    const action = vi.fn(async () => "refund-ref-1");
    const result = await executions.runTool(
      runtime,
      executionId,
      { toolKey: "refund.issue", approvalId, integration: "payments" },
      action,
    );
    expect(result).toBe("refund-ref-1");
    expect(action).toHaveBeenCalledTimes(1);

    const [row] = await db()
      .select()
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, approvalId));
    expect(row.status).toBe("consumed");
    expect(row.consumedAt).not.toBeNull();
    expect(row.outcome).toBe("success");

    const detail = await executions.get(admin.actor, executionId);
    expect(detail.toolsExecuted).toEqual([
      { toolKey: "refund.issue", outcome: "success" },
    ]);
    expect(detail.toolsRequested).toContain("refund.issue");
    const queue = await approvals.list(admin.actor, { id: approvalId });
    expect(queue[0]).toMatchObject({
      status: "consumed",
      decidedBy: admin.email,
      outcome: "success",
    });
  });

  it("cannot be replayed: the same approval does not authorise a second run", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    await executions.resumeAfterApproval(runtime, executionId, approvalId);

    const action = vi.fn(async () => "ok");
    await executions.runTool(
      runtime,
      executionId,
      { toolKey: "refund.issue", approvalId },
      action,
    );
    await expectAppError(
      () =>
        executions.runTool(
          runtime,
          executionId,
          { toolKey: "refund.issue", approvalId },
          action,
        ),
      "forbidden",
    );
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("two concurrent uses of one approval: one acts, the other is refused", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    await executions.resumeAfterApproval(runtime, executionId, approvalId);

    const action = vi.fn(async () => "ok");
    const results = await Promise.allSettled([
      executions.runTool(
        runtime,
        executionId,
        { toolKey: "refund.issue", approvalId },
        action,
      ),
      executions.runTool(
        runtime,
        executionId,
        { toolKey: "refund.issue", approvalId },
        action,
      ),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("binds an approval to its own action: refund approval cannot send marketing email", async () => {
    const { executionId, approvalId } =
      await runningWithRequest("refund.issue");
    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    await executions.resumeAfterApproval(runtime, executionId, approvalId);

    const action = vi.fn(async () => "sent");
    await expectAppError(
      () =>
        executions.runTool(
          runtime,
          executionId,
          { toolKey: "email.send_marketing", approvalId },
          action,
        ),
      "forbidden",
    );
    expect(action).not.toHaveBeenCalled();
    // The approval is untouched and still usable for what it was FOR.
    const [row] = await db()
      .select()
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, approvalId));
    expect(row.status).toBe("approved");
  });

  it("binds an approval to its own execution: another run cannot spend it", async () => {
    const first = await runningWithRequest();
    await approvals.decide(admin.actor, first.approvalId, {
      decision: "approve",
    });

    const second = await executions.createTask(runtime, {
      agentKey: first.agent.key,
      description: "A different task",
    });
    await executions.start(runtime, second.executionId);
    const action = vi.fn(async () => "x");
    await expectAppError(
      () =>
        executions.runTool(
          runtime,
          second.executionId,
          { toolKey: "refund.issue", approvalId: first.approvalId },
          action,
        ),
      "forbidden",
    );
    expect(action).not.toHaveBeenCalled();
  });

  it("does not let an approval granted earlier be spent after the agent was paused or disabled", async () => {
    const paused = await runningWithRequest();
    await approvals.decide(admin.actor, paused.approvalId, {
      decision: "approve",
    });
    await executions.resumeAfterApproval(
      runtime,
      paused.executionId,
      paused.approvalId,
    );
    await registry.control(admin.actor, paused.agent.key, { action: "pause" });
    const action = vi.fn(async () => "x");
    await expectAppError(
      () =>
        executions.runTool(
          runtime,
          paused.executionId,
          { toolKey: "refund.issue", approvalId: paused.approvalId },
          action,
        ),
      "forbidden",
    );

    const disabled = await runningWithRequest();
    await approvals.decide(admin.actor, disabled.approvalId, {
      decision: "approve",
    });
    await executions.resumeAfterApproval(
      runtime,
      disabled.executionId,
      disabled.approvalId,
    );
    await registry.control(admin.actor, disabled.agent.key, {
      action: "disable",
    });
    await expectAppError(
      () =>
        executions.runTool(
          runtime,
          disabled.executionId,
          { toolKey: "refund.issue", approvalId: disabled.approvalId },
          action,
        ),
      "forbidden",
    );
    expect(action).not.toHaveBeenCalled();
  });

  it("an expired approval cannot be spent", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    await executions.resumeAfterApproval(runtime, executionId, approvalId);
    // Time passing is the one thing that may move a decided approval's expiry,
    // and the forward-only trigger forbids a stray UPDATE doing it. The test
    // stands in for the clock by switching the trigger off for one statement.
    await db().transaction(async (tx) => {
      await tx.execute(
        sql`alter table ai_agent_approvals disable trigger ai_agent_approvals_forward_only`,
      );
      await tx.execute(
        sql`update ai_agent_approvals set expires_at = now() - interval '1 second', requested_at = now() - interval '1 hour' where id = ${approvalId}`,
      );
      await tx.execute(
        sql`alter table ai_agent_approvals enable trigger ai_agent_approvals_forward_only`,
      );
    });
    const action = vi.fn(async () => "x");
    await expectAppError(
      () =>
        executions.runTool(
          runtime,
          executionId,
          { toolKey: "refund.issue", approvalId },
          action,
        ),
      "forbidden",
    );
    expect(action).not.toHaveBeenCalled();
  });

  it("an administrator cannot spend an approval: only the runtime can", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    await expectAppError(
      () =>
        approvals.consume(admin.actor, {
          executionId,
          actionKey: "refund.issue",
          approvalId,
        }),
      "forbidden",
    );
  });

  it("a sensitive tool's result cannot be recorded as executed without its approval", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    await executions.resumeAfterApproval(runtime, executionId, approvalId);
    // Trying to write the result directly, skipping the gate.
    await expectAppError(
      () =>
        executions.completeTool(runtime, executionId, {
          toolKey: "refund.issue",
          outcome: "success",
        }),
      "forbidden",
    );
    await expectAppError(
      () =>
        executions.completeTool(runtime, executionId, {
          toolKey: "refund.issue",
          outcome: "success",
          approvalId,
        }),
      "forbidden",
    ); // approved but never spent
    const detail = await executions.get(admin.actor, executionId);
    expect(detail.toolsExecuted).toEqual([]);
  });

  it("gates every sensitive action by default, and an agent's own extra action too", async () => {
    // content.publish is only gated because this agent says so.
    const { executionId, approvalId } =
      await runningWithRequest("content.publish");
    const action = vi.fn(async () => "x");
    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    await executions.resumeAfterApproval(runtime, executionId, approvalId);
    await expectAppError(
      () =>
        executions.runTool(
          runtime,
          executionId,
          { toolKey: "content.publish" },
          action,
        ),
      "forbidden",
    );
    expect(action).not.toHaveBeenCalled();
  });

  it("does not gate an ordinary tool", async () => {
    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "Draft",
    });
    await executions.start(runtime, executionId);
    const result = await executions.runTool(
      runtime,
      executionId,
      { toolKey: "content.draft" },
      async () => "draft",
    );
    expect(result).toBe("draft");
  });

  it("records a failed action as a failure and rethrows it", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    await executions.resumeAfterApproval(runtime, executionId, approvalId);
    await expect(
      executions.runTool(
        runtime,
        executionId,
        { toolKey: "refund.issue", approvalId },
        async () => {
          throw new Error("payment provider timed out");
        },
      ),
    ).rejects.toThrow("payment provider timed out");
    const detail = await executions.get(admin.actor, executionId);
    expect(detail.toolsExecuted).toEqual([
      { toolKey: "refund.issue", outcome: "failure" },
    ]);
    const [row] = await db()
      .select()
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, approvalId));
    expect(row.status).toBe("consumed");
    expect(row.outcome).toBe("failure");
  });
});

describe("a finished execution leaves nothing open", () => {
  it("withdraws a pending approval when the execution fails, and says so", async () => {
    const { executionId, approvalId } = await runningWithRequest();
    await executions.fail(runtime, executionId, {
      error: "Customer withdrew the request",
    });
    const [row] = await db()
      .select()
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, approvalId));
    expect(row.status).toBe("cancelled");
    const types = (await executions.get(admin.actor, executionId)).timeline.map(
      (e) => e.type,
    );
    expect(types).toContain("task.failed");
    expect(
      types.filter((t) => t === "approval.decided").length,
    ).toBeGreaterThanOrEqual(1);
  });
});

describe("the reporter facade enforces the same rules", () => {
  it("walks a task from registration to success and respects the gate", async () => {
    const agent = await createTestAgent();
    const reporter = createAgentReporter(agent.key);
    const task = await reporter.startTask({
      taskId: "facade-1",
      description: "Send the autumn newsletter",
      intendedOutcome: "Newsletter sent to subscribers",
    });
    await task.start({ currentStep: "Drafting" });
    await task.progress({
      message: "Draft ready",
      nextStep: "Ask for approval",
      progress: { current: 1, total: 2 },
    });
    const { approvalId } = await task.requestApproval({
      actionKey: "email.send_marketing",
      description: "Send the newsletter to 1,200 subscribers",
    });
    expect(await task.resume(approvalId)).toEqual({ decision: "pending" });

    await approvals.decide(admin.actor, approvalId, { decision: "approve" });
    expect(await task.resume(approvalId)).toEqual({ decision: "approved" });

    let sent = 0;
    await task.runTool(
      { toolKey: "email.send_marketing", approvalId, integration: "email" },
      async () => {
        sent += 1;
      },
    );
    await task.succeed({ outputSummary: "Sent" });
    expect(sent).toBe(1);

    const detail = await executions.get(admin.actor, task.executionId);
    expect(detail.status).toBe("succeeded");
    expect(detail.timeline.map((e) => e.type)).toEqual(
      expect.arrayContaining([
        "task.created",
        "task.started",
        "task.progress",
        "approval.requested",
        "approval.decided",
        "tool.requested",
        "tool.executed",
        "task.succeeded",
      ]),
    );
  });
});
