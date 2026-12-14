import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import { aiAgentEvents, aiAgentExecutions } from "@/server/db/schema";
import {
  MAX_ATTEMPTS,
  AiAgentExecutionService,
} from "@/server/services/ai-agent-execution.service";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";

import {
  createAdmin,
  createTestAgent,
  expectAppError,
  expectDbRefusal,
  purgeTestData,
  runtime,
  storedTextFor,
  userActor,
} from "./ai-agents-kit";

const executions = new AiAgentExecutionService();
const registry = new AiAgentRegistryService();

/** Fake credentials assembled at run time (no literal secret-shaped string in the file). */
const FAKE_KEY = ["sk", "live", "4eC39HqLyjWDarjtT1zdp7dc"].join("_");
const FAKE_BEARER = "Bearer " + "abcDEF1234567890xyz";
const FAKE_CARD = "4111 1111 1111 1111";

let admin: Awaited<ReturnType<typeof createAdmin>>;
beforeAll(async () => {
  admin = await createAdmin();
});
afterAll(purgeTestData);

async function runningTask(description = "Prepare the weekly report") {
  const agent = await createTestAgent();
  const { executionId } = await executions.createTask(runtime, {
    agentKey: agent.key,
    description,
  });
  await executions.start(runtime, executionId);
  return { agent, executionId };
}

describe("creating a task and its status transitions", () => {
  it("creates a queued execution with its own id, trigger and time, and logs it", async () => {
    const agent = await createTestAgent();
    const { executionId, created } = await executions.createTask(runtime, {
      agentKey: agent.key,
      taskId: "weekly-report-1",
      description: "Prepare the weekly report",
      intendedOutcome: "A PDF the team can read on Monday",
      trigger: { kind: "schedule", ref: "weekly" },
      inputSummary: "Last week's applications",
    });
    expect(created).toBe(true);
    expect(executionId).toMatch(/^[0-9a-f-]{36}$/);

    const detail = await executions.get(admin.actor, executionId);
    expect(detail).toMatchObject({
      status: "queued",
      taskId: "weekly-report-1",
      attempt: 1,
      triggerKind: "schedule",
      triggerRef: "weekly",
      intendedOutcome: "A PDF the team can read on Monday",
      inputSummary: "Last week's applications",
      startedAt: null,
      finishedAt: null,
    });
    expect(detail.timeline.map((e) => e.type)).toEqual(["task.created"]);
  });

  it("is idempotent for the same task id", async () => {
    const agent = await createTestAgent();
    const first = await executions.createTask(runtime, {
      agentKey: agent.key,
      taskId: "t-1",
      description: "x",
    });
    const second = await executions.createTask(runtime, {
      agentKey: agent.key,
      taskId: "t-1",
      description: "x",
    });
    expect(second.executionId).toBe(first.executionId);
    expect(second.created).toBe(false);
    const all = await executions.list(admin.actor, { agent: agent.key });
    expect(all.total).toBe(1);
  });

  it("walks queued -> running -> succeeded and stamps the times", async () => {
    const { executionId } = await runningTask();
    let detail = await executions.get(admin.actor, executionId);
    expect(detail.status).toBe("running");
    expect(detail.startedAt).not.toBeNull();
    expect(detail.finishedAt).toBeNull();

    await executions.succeed(runtime, executionId, {
      outputSummary: "Report written",
    });
    detail = await executions.get(admin.actor, executionId);
    expect(detail.status).toBe("succeeded");
    expect(detail.finishedAt).not.toBeNull();
    expect(detail.outputSummary).toBe("Report written");
  });

  it("refuses transitions the state machine forbids, with a 409 that names them", async () => {
    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "x",
    });
    // queued cannot succeed
    const err = await expectAppError(
      () => executions.succeed(runtime, executionId, {}),
      "conflict",
    );
    expect(err.details).toMatchObject({
      reason: "invalid_transition",
      from: "queued",
      to: "succeeded",
    });
    await executions.start(runtime, executionId);
    // cannot start twice
    await expectAppError(
      () => executions.start(runtime, executionId),
      "conflict",
    );
    await executions.succeed(runtime, executionId, {});
    // a finished execution is final
    await expectAppError(
      () => executions.succeed(runtime, executionId, {}),
      "conflict",
    );
    await expectAppError(
      () => executions.fail(runtime, executionId, { error: "late" }),
      "conflict",
    );
    await expectAppError(
      () => executions.progress(runtime, executionId, { message: "late" }),
      "conflict",
    );
    await expectAppError(
      () => executions.start(runtime, executionId),
      "conflict",
    );
  });

  it("rejects a malformed report with 422 and an unknown execution with 404", async () => {
    const { executionId } = await runningTask();
    await expectAppError(
      () => executions.progress(runtime, executionId, {}),
      "validation_failed",
    );
    await expectAppError(
      () =>
        executions.progress(runtime, executionId, {
          message: "x",
          progress: { current: 5, total: 2 },
        }),
      "validation_failed",
    );
    await expectAppError(
      () =>
        executions.progress(runtime, executionId, {
          message: "x",
          bogus: true,
        }),
      "validation_failed",
    );
    await expectAppError(
      () => executions.progress(runtime, randomUUID(), { message: "x" }),
      "not_found",
    );
    await expectAppError(
      () => executions.progress(runtime, "nope", { message: "x" }),
      "not_found",
    );
  });
});

describe("what the agent says it is doing, and what comes next", () => {
  it("shows a next step and progress ONLY when the agent reported them", async () => {
    const { executionId } = await runningTask();
    let detail = await executions.get(admin.actor, executionId);
    expect(detail.nextStep).toBeNull();
    expect(detail.progress).toBeNull();

    await executions.progress(runtime, executionId, {
      message: "Collected the figures",
      currentStep: "Summarising",
    });
    detail = await executions.get(admin.actor, executionId);
    expect(detail.currentStep).toBe("Summarising");
    // Still no guess about what comes next, and no invented percentage.
    expect(detail.nextStep).toBeNull();
    expect(detail.progress).toBeNull();

    await executions.progress(runtime, executionId, {
      message: "Halfway",
      nextStep: "Render the PDF",
      progress: { current: 2, total: 4 },
      lastAction: "Queried applications",
    });
    detail = await executions.get(admin.actor, executionId);
    expect(detail.nextStep).toBe("Render the PDF");
    expect(detail.progress).toEqual({ current: 2, total: 4 });
    expect(detail.lastAction).toBe("Queried applications");

    // The agent can take it back, and then it is not shown.
    await executions.progress(runtime, executionId, {
      message: "Changed plan",
      nextStep: null,
      progress: null,
    });
    detail = await executions.get(admin.actor, executionId);
    expect(detail.nextStep).toBeNull();
    expect(detail.progress).toBeNull();
  });

  it("reports what it is waiting on, and clears it when it stops", async () => {
    const { executionId } = await runningTask();
    await executions.progress(runtime, executionId, {
      message: "Calling the provider",
      waitingOn: "service",
      waitingDetail: "Email provider",
    });
    let detail = await executions.get(admin.actor, executionId);
    expect(detail.waitingOn).toBe("service");
    expect(detail.waitingDetail).toBe("Email provider");
    await executions.progress(runtime, executionId, {
      message: "Answer came back",
      waitingOn: null,
    });
    detail = await executions.get(admin.actor, executionId);
    expect(detail.waitingOn).toBeNull();
    expect(detail.waitingDetail).toBeNull();
  });

  it("clears the next step and the wait when an execution finishes", async () => {
    const { executionId } = await runningTask();
    await executions.progress(runtime, executionId, {
      message: "x",
      nextStep: "More",
      waitingOn: "tool",
      waitingDetail: "t",
    });
    await executions.succeed(runtime, executionId, {});
    const detail = await executions.get(admin.actor, executionId);
    expect(detail.nextStep).toBeNull();
    expect(detail.waitingOn).toBeNull();
  });
});

describe("tools: permitted, requested, executed", () => {
  it("records a requested tool and its execution as separate events", async () => {
    const { executionId } = await runningTask();
    const { requiresApproval } = await executions.requestTool(
      runtime,
      executionId,
      { toolKey: "catalogue.read", integration: "catalogue" },
    );
    expect(requiresApproval).toBe(false);
    await executions.completeTool(runtime, executionId, {
      toolKey: "catalogue.read",
      outcome: "success",
      integration: "catalogue",
      summary: "Read 20 schools",
    });
    const detail = await executions.get(admin.actor, executionId);
    expect(detail.toolsRequested).toEqual(["catalogue.read"]);
    expect(detail.toolsExecuted).toEqual([
      { toolKey: "catalogue.read", outcome: "success" },
    ]);
    const executed = detail.timeline.find((e) => e.type === "tool.executed")!;
    expect(executed.integration).toBe("catalogue");
    expect(executed.outcome).toBe("success");
  });

  it("refuses a tool outside the permitted list and logs the refusal", async () => {
    const { executionId } = await runningTask();
    await expectAppError(
      () =>
        executions.requestTool(runtime, executionId, {
          toolKey: "customer_record.modify",
        }),
      "forbidden",
    );
    const detail = await executions.get(admin.actor, executionId);
    const refused = detail.timeline.find((e) => e.type === "tool.requested")!;
    expect(refused.outcome).toBe("failure");
    expect(refused.summary).toMatch(/Refused/);
    // A refused request is not a requested tool, and nothing ran.
    expect(detail.toolsRequested).toEqual([]);
    expect(detail.toolsExecuted).toEqual([]);
  });

  it("tells the runtime that a sensitive tool needs approval before it asks", async () => {
    const { executionId } = await runningTask();
    expect(
      (
        await executions.requestTool(runtime, executionId, {
          toolKey: "refund.issue",
        })
      ).requiresApproval,
    ).toBe(true);
  });
});

describe("persistence", () => {
  it("history survives a restart: a brand-new service reads the same timeline in order", async () => {
    const { executionId } = await runningTask("Survives restarts");
    await executions.progress(runtime, executionId, { message: "step one" });
    await executions.progress(runtime, executionId, { message: "step two" });
    await executions.succeed(runtime, executionId, { outputSummary: "ok" });

    // Fresh instances share nothing in memory with the ones that wrote.
    const reborn = new AiAgentExecutionService();
    const detail = await reborn.get(admin.actor, executionId);
    expect(detail.timeline.map((e) => e.type)).toEqual([
      "task.created",
      "task.started",
      "task.progress",
      "task.progress",
      "task.succeeded",
    ]);
    const seqs = detail.timeline.map((e) => e.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
    expect(new Set(seqs).size).toBe(seqs.length);
  });

  it("an event's order number only ever goes up across executions", async () => {
    const a = await runningTask();
    const b = await runningTask();
    await executions.progress(runtime, a.executionId, { message: "a" });
    await executions.progress(runtime, b.executionId, { message: "b" });
    const feed = await executions.listEvents(admin.actor, { pageSize: 4 });
    const seqs = feed.items.map((e) => e.seq);
    expect(seqs).toEqual([...seqs].sort((x, y) => y - x));
  });
});

describe("failures, retries and recovery", () => {
  it("records a failure with its error and finishes the execution", async () => {
    const { agent, executionId } = await runningTask();
    await executions.fail(runtime, executionId, {
      error: "Provider returned 503 after 3 tries",
    });
    const detail = await executions.get(admin.actor, executionId);
    expect(detail).toMatchObject({
      status: "failed",
      errorSummary: "Provider returned 503 after 3 tries",
    });
    expect(detail.finishedAt).not.toBeNull();
    expect((await registry.get(admin.actor, agent.key)).runtimeStatus).toBe(
      "failed",
    );
  });

  it("requires an error to fail", async () => {
    const { executionId } = await runningTask();
    await expectAppError(
      () => executions.fail(runtime, executionId, {}),
      "validation_failed",
    );
    await expectAppError(
      () => executions.fail(runtime, executionId, { error: "   " }),
      "validation_failed",
    );
  });

  it("a queued task can fail before it ever started", async () => {
    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "x",
    });
    await executions.fail(runtime, executionId, {
      error: "Input could not be read",
    });
    expect((await executions.get(admin.actor, executionId)).status).toBe(
      "failed",
    );
  });

  it("retry makes a NEW linked attempt and leaves the failed one untouched", async () => {
    const { agent, executionId } = await runningTask();
    await executions.fail(runtime, executionId, { error: "Timed out" });
    const before = await executions.get(admin.actor, executionId);

    const retried = await executions.retry(admin.actor, executionId);
    expect(retried.attempt).toBe(2);
    expect(retried.executionId).not.toBe(executionId);

    const after = await executions.get(admin.actor, executionId);
    expect(after.status).toBe("failed");
    expect(after.errorSummary).toBe(before.errorSummary);
    expect(after.finishedAt).toEqual(before.finishedAt);

    const next = await executions.get(admin.actor, retried.executionId);
    expect(next).toMatchObject({
      status: "queued",
      attempt: 2,
      retryOfExecutionId: executionId,
      taskDescription: before.taskDescription,
    });
    expect(next.timeline[0]).toMatchObject({
      type: "task.retried",
      actor: admin.email,
    });
    expect(next.timeline[0].data).toMatchObject({
      retryOf: executionId,
      previousError: "Timed out",
    });
    expect(after.retries.map((r) => r.attempt)).toContain(2);

    // The new attempt can complete. The agent's status moves on.
    await executions.start(runtime, retried.executionId);
    await executions.succeed(runtime, retried.executionId, {});
    expect((await registry.get(admin.actor, agent.key)).runtimeStatus).toBe(
      "succeeded",
    );
  });

  it("will not retry something that did not fail, or retry the same failure twice", async () => {
    const { executionId } = await runningTask();
    await expectAppError(
      () => executions.retry(admin.actor, executionId),
      "conflict",
    );
    await executions.fail(runtime, executionId, { error: "boom" });
    await executions.retry(admin.actor, executionId);
    const second = await expectAppError(
      () => executions.retry(admin.actor, executionId),
      "conflict",
    );
    expect(second.details).toMatchObject({ reason: "already_retried" });
  });

  it("two simultaneous retries make exactly one attempt", async () => {
    const { executionId } = await runningTask();
    await executions.fail(runtime, executionId, { error: "boom" });
    const results = await Promise.allSettled([
      executions.retry(admin.actor, executionId),
      executions.retry(admin.actor, executionId),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("stops after the maximum number of attempts", async () => {
    const agent = await createTestAgent();
    const first = await executions.createTask(runtime, {
      agentKey: agent.key,
      taskId: "loop",
      description: "Flaky",
    });
    let current = first.executionId;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      await executions.start(runtime, current);
      await executions.fail(runtime, current, { error: `failure ${attempt}` });
      if (attempt < MAX_ATTEMPTS)
        current = (await executions.retry(runtime, current)).executionId;
    }
    const refused = await expectAppError(
      () => executions.retry(admin.actor, current),
      "conflict",
    );
    expect(refused.details).toMatchObject({ reason: "max_attempts" });
  });

  it("will not retry onto a disabled or paused agent", async () => {
    const { agent, executionId } = await runningTask();
    await executions.fail(runtime, executionId, { error: "boom" });
    await registry.control(admin.actor, agent.key, { action: "disable" });
    const refused = await expectAppError(
      () => executions.retry(admin.actor, executionId),
      "conflict",
    );
    expect(refused.details).toMatchObject({ reason: "disabled" });
  });

  it("only an administrator or the runtime may retry", async () => {
    const { executionId } = await runningTask();
    await executions.fail(runtime, executionId, { error: "boom" });
    await expectAppError(
      () => executions.retry(userActor("student"), executionId),
      "forbidden",
    );
  });

  it("records recovery attempts as progress, so the timeline tells the story", async () => {
    const { executionId } = await runningTask();
    await executions.progress(runtime, executionId, {
      message: "Email provider timed out. Retrying (1 of 3)",
      waitingOn: "service",
      waitingDetail: "Email provider",
    });
    await executions.progress(runtime, executionId, {
      message: "Retry 1 succeeded",
      waitingOn: null,
    });
    const types = (await executions.get(admin.actor, executionId)).timeline.map(
      (e) => e.summary,
    );
    expect(types).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Retrying (1 of 3)"),
        "Retry 1 succeeded",
      ]),
    );
  });
});

describe("cancelling", () => {
  it("cancels a task that has not started, on the spot", async () => {
    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "x",
    });
    expect(
      (await executions.requestCancel(admin.actor, executionId)).outcome,
    ).toBe("cancelled");
    const detail = await executions.get(admin.actor, executionId);
    expect(detail.status).toBe("cancelled");
    expect(detail.timeline.at(-1)).toMatchObject({
      type: "task.cancelled",
      actor: admin.email,
    });
  });

  it("does NOT claim a started task has stopped: it flags it, and the agent must acknowledge", async () => {
    const { executionId } = await runningTask();
    expect(
      (await executions.requestCancel(admin.actor, executionId)).outcome,
    ).toBe("cancel_requested");
    expect(
      (await executions.requestCancel(admin.actor, executionId)).outcome,
    ).toBe("already_requested");

    let detail = await executions.get(admin.actor, executionId);
    expect(detail.status).toBe("running"); // honest: it is still running
    expect(detail.cancelRequestedAt).not.toBeNull();

    // The runtime learns of it on its next report, and a warning shows meanwhile.
    const signal = await executions.progress(runtime, executionId, {
      message: "still going",
    });
    expect(signal.cancelRequested).toBe(true);

    await executions.acknowledgeCancel(runtime, executionId, {
      summary: "Stopped before sending anything",
    });
    detail = await executions.get(admin.actor, executionId);
    expect(detail.status).toBe("cancelled");
    expect(detail.timeline.map((e) => e.type)).toEqual(
      expect.arrayContaining(["task.cancel_requested", "task.cancelled"]),
    );
  });

  it("cannot cancel a finished execution, and only an administrator can ask", async () => {
    const { executionId } = await runningTask();
    await expectAppError(
      () => executions.requestCancel(userActor("school"), executionId),
      "forbidden",
    );
    await executions.succeed(runtime, executionId, {});
    await expectAppError(
      () => executions.requestCancel(admin.actor, executionId),
      "conflict",
    );
  });
});

describe("sensitive data is redacted BEFORE it is stored", () => {
  it("keeps secrets, tokens and card numbers out of every table", async () => {
    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: `Charge the customer using ${FAKE_KEY}`,
      inputSummary: `Contact jane.doe@example.com card ${FAKE_CARD}`,
    });
    await executions.start(runtime, executionId, {
      currentStep: `Calling the API with ${FAKE_BEARER}`,
    });
    await executions.progress(runtime, executionId, {
      message: `Retrying with token ${FAKE_BEARER}`,
    });
    await executions.requestTool(runtime, executionId, {
      toolKey: "catalogue.read",
      input: {
        query: "schools",
        apiKey: "should-never-be-stored-123",
        password: "hunter2hunter2",
        headers: { Authorization: FAKE_BEARER },
      },
    });
    await executions.completeTool(runtime, executionId, {
      toolKey: "catalogue.read",
      outcome: "success",
      output: {
        rows: 20,
        access_token: "also-never-stored-456",
        card: FAKE_CARD,
      },
    });
    await executions.fail(runtime, executionId, {
      error: `Failed for jane.doe@example.com using ${FAKE_KEY}`,
    });

    const stored = await storedTextFor(agent.id);
    for (const secret of [
      FAKE_KEY,
      "abcDEF1234567890xyz",
      "1111 1111 1111",
      // Not the bare "4111": a random UUID in the stored rows can contain it by chance.
      "4111 1111",
      "should-never-be-stored-123",
      "hunter2hunter2",
      "also-never-stored-456",
      "jane.doe",
    ]) {
      expect(stored, `"${secret}" was stored`).not.toContain(secret);
    }
    // But the useful, non-sensitive parts are still there.
    expect(stored).toContain("[REDACTED]");
    expect(stored).toContain("example.com");
    expect(stored).toContain("catalogue.read");

    const detail = await executions.get(admin.actor, executionId);
    expect(detail.errorSummary).not.toContain(FAKE_KEY);
    expect(detail.errorSummary).toContain("@example.com");
  });
});

describe("the activity log is append-only", () => {
  it("refuses to change or delete an event, and says why", async () => {
    const { executionId } = await runningTask();
    const [event] = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.executionId, executionId))
      .limit(1);
    await expectDbRefusal(
      () =>
        db().execute(
          sql`update ai_agent_events set summary = 'rewritten' where id = ${event.id}`,
        ),
      "append-only",
    );
    await expectDbRefusal(
      () =>
        db().execute(sql`delete from ai_agent_events where id = ${event.id}`),
      "append-only",
    );
    // TRUNCATE runs inside a transaction that ALWAYS rolls back: if the trigger
    // were ever missing, this test would fail rather than empty the log.
    await expectDbRefusal(
      () =>
        db().transaction(async (tx) => {
          await tx.execute(sql`truncate ai_agent_events`);
          throw new Error("rolled back on purpose");
        }),
      "append-only",
    );
    const [still] = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.id, event.id));
    expect(still.summary).not.toBe("rewritten");
  });

  it("allows only the erasure of a deleted user's id, nothing else", async () => {
    const eraser = await createAdmin();
    const agent = await createTestAgent();
    await registry.control(eraser.actor, agent.key, { action: "pause" });
    const [event] = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.agentId, agent.id));
    expect(event.actorUserId).toBe(eraser.userId);
    // What ON DELETE SET NULL does when the account is erased.
    await db().execute(
      sql`update ai_agent_events set actor_user_id = null where id = ${event.id}`,
    );
    const [erased] = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.id, event.id));
    expect(erased.actorUserId).toBeNull();
    expect(erased.summary).toBe(event.summary);
    // Changing the id to ANOTHER user, or anything else alongside it, is refused.
    await expectDbRefusal(
      () =>
        db().execute(
          sql`update ai_agent_events set actor_user_id = null, summary = 'x' where id = ${event.id}`,
        ),
      "append-only",
    );
  });
});

describe("searching and filtering the history", () => {
  async function seed() {
    const agent = await createTestAgent();
    const make = async (
      description: string,
      outcome: "succeed" | "fail" | "leave",
    ) => {
      const { executionId } = await executions.createTask(runtime, {
        agentKey: agent.key,
        description,
      });
      await executions.start(runtime, executionId);
      if (outcome === "succeed")
        await executions.succeed(runtime, executionId, {});
      if (outcome === "fail")
        await executions.fail(runtime, executionId, {
          error: `error in ${description}`,
        });
      return executionId;
    };
    const ok = await make("Send welcome emails", "succeed");
    const bad = await make("Update 100% of the prices", "fail");
    const live = await make("Check visa wording", "leave");
    return { agent, ok, bad, live };
  }

  it("filters by agent, status and event type", async () => {
    const { agent, ok, bad, live } = await seed();
    const all = await executions.list(admin.actor, { agent: agent.key });
    expect(all.total).toBe(3);
    expect(all.items.map((i) => i.id).sort()).toEqual([ok, bad, live].sort());
    expect(
      (
        await executions.list(admin.actor, {
          agent: agent.key,
          status: "failed",
        })
      ).items.map((i) => i.id),
    ).toEqual([bad]);
    expect(
      (
        await executions.list(admin.actor, {
          agent: agent.key,
          status: "running",
        })
      ).items.map((i) => i.id),
    ).toEqual([live]);
    expect(
      (
        await executions.list(admin.actor, {
          agent: agent.key,
          eventType: "task.succeeded",
        })
      ).items.map((i) => i.id),
    ).toEqual([ok]);
    expect(
      (
        await executions.list(admin.actor, {
          agent: agent.key,
          eventType: "task.failed",
        })
      ).items.map((i) => i.id),
    ).toEqual([bad]);
  });

  it("filters by date, inclusive of the whole last day", async () => {
    const { agent } = await seed();
    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86_400_000)
      .toISOString()
      .slice(0, 10);
    const yesterday = new Date(Date.now() - 86_400_000)
      .toISOString()
      .slice(0, 10);
    expect(
      (
        await executions.list(admin.actor, {
          agent: agent.key,
          from: today,
          to: today,
        })
      ).total,
    ).toBe(3);
    expect(
      (await executions.list(admin.actor, { agent: agent.key, from: tomorrow }))
        .total,
    ).toBe(0);
    expect(
      (await executions.list(admin.actor, { agent: agent.key, to: yesterday }))
        .total,
    ).toBe(0);
    await expectAppError(
      () => executions.list(admin.actor, { from: "13/10/2026" }),
      "validation_failed",
    );
  });

  it("searches descriptions, task ids, errors and id prefixes; wildcards are literals", async () => {
    const { agent, bad } = await seed();
    expect(
      (await executions.list(admin.actor, { agent: agent.key, q: "welcome" }))
        .total,
    ).toBe(1);
    expect(
      (await executions.list(admin.actor, { agent: agent.key, q: "error in" }))
        .total,
    ).toBe(1);
    expect(
      (
        await executions.list(admin.actor, {
          agent: agent.key,
          q: bad.slice(0, 8),
        })
      ).items.map((i) => i.id),
    ).toEqual([bad]);
    // "%" must match only the literal percent sign in "100% of", not everything.
    expect(
      (await executions.list(admin.actor, { agent: agent.key, q: "%" })).total,
    ).toBe(1);
    expect(
      (await executions.list(admin.actor, { agent: agent.key, q: "_" })).total,
    ).toBe(0);
  });

  it("pages the results and caps the page size", async () => {
    const { agent } = await seed();
    const first = await executions.list(admin.actor, {
      agent: agent.key,
      pageSize: 2,
      page: 1,
    });
    const second = await executions.list(admin.actor, {
      agent: agent.key,
      pageSize: 2,
      page: 2,
    });
    expect(first.items).toHaveLength(2);
    expect(second.items).toHaveLength(1);
    expect(first.total).toBe(3);
    await expectAppError(
      () => executions.list(admin.actor, { pageSize: 500 }),
      "validation_failed",
    );
    await expectAppError(
      () => executions.list(admin.actor, { unknown: "x" } as never),
      "validation_failed",
    );
  });

  it("lists the activity feed newest first and filters it by type and agent", async () => {
    const { agent } = await seed();
    const feed = await executions.listEvents(admin.actor, { agent: agent.key });
    expect(feed.items.length).toBeGreaterThan(0);
    expect(feed.items.every((e) => e.agentKey === agent.key)).toBe(true);
    const failures = await executions.listEvents(admin.actor, {
      agent: agent.key,
      eventType: "task.failed",
    });
    expect(failures.items).toHaveLength(1);
    expect(failures.items[0].outcome).toBe("failure");
  });

  it("returns an empty page, not an error, when nothing matches", async () => {
    const page = await executions.list(admin.actor, {
      q: `nothing-matches-${randomUUID()}`,
    });
    expect(page).toMatchObject({ items: [], total: 0 });
  });
});

describe("token usage and cost", () => {
  it("stores usage only when the provider reported it", async () => {
    const { executionId } = await runningTask();
    expect((await executions.get(admin.actor, executionId)).usage).toBeNull();
    await executions.succeed(runtime, executionId, {
      usage: {
        inputTokens: 1200,
        outputTokens: 340,
        estimatedCostMicroUsd: 5400,
        source: "provider-usage-field",
      },
    });
    expect((await executions.get(admin.actor, executionId)).usage).toEqual({
      inputTokens: 1200,
      outputTokens: 340,
      estimatedCostMicroUsd: 5400,
      source: "provider-usage-field",
    });
  });

  it("does not make up a cost when only tokens are known", async () => {
    const { executionId } = await runningTask();
    await executions.succeed(runtime, executionId, {
      usage: { inputTokens: 10, outputTokens: 5, source: "provider" },
    });
    expect(
      (await executions.get(admin.actor, executionId)).usage
        ?.estimatedCostMicroUsd,
    ).toBeNull();
  });
});

describe("raw rows match what the service says", () => {
  it("the execution row carries the structured fields", async () => {
    const { executionId } = await runningTask();
    const [row] = await db()
      .select()
      .from(aiAgentExecutions)
      .where(eq(aiAgentExecutions.id, executionId));
    expect(row.status).toBe("running");
    expect(row.lastEventAt.getTime()).toBeGreaterThan(
      row.createdAt.getTime() - 1,
    );
  });
});
