import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import { aiAgentEvents, aiAgents } from "@/server/db/schema";
import { PLANNED_AI_AGENTS } from "@/server/domain/ai-agents";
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
} from "./ai-agents-kit";

/**
 * The registry, who may see and control it, and the rule that a registered
 * agent is not a running agent.
 */

const registry = new AiAgentRegistryService();
const executions = new AiAgentExecutionService();

let admin: Awaited<ReturnType<typeof createAdmin>>;

/**
 * Agents with real code. All others are registry rows only.
 * `pricing-data` has one real job so far (the scheduled catalogue quality scan,
 * D-0046); it attaches itself when the worker first runs it. `student-care`
 * is the same: one scheduled scan that opens care tasks (D-0048).
 */
const BUILT_AGENTS = [
  "sales-advisor",
  "omnichannel-support",
  "complaints",
  "admissions",
  "pricing-data",
  "student-care",
  "visa",
  "marketing",
];

beforeAll(async () => {
  admin = await createAdmin();
});
afterAll(purgeTestData);

describe("the planned registry", () => {
  it("registers exactly the eight planned agents, once, however often it is asked", async () => {
    await registry.ensurePlanned(admin.actor);
    await registry.ensurePlanned(admin.actor);
    const list = await registry.list(admin.actor);
    const planned = list.filter((a) =>
      PLANNED_AI_AGENTS.some((p) => p.key === a.key),
    );
    expect(planned.map((a) => a.key).sort()).toEqual(
      PLANNED_AI_AGENTS.map((p) => p.key).sort(),
    );
  });

  it("does not overwrite an administrator's configuration when it runs again", async () => {
    await registry.updateConfig(admin.actor, "marketing", {
      integrations: ["Email provider", "Test-only integration"],
    });
    await registry.ensurePlanned(admin.actor);
    const detail = await registry.get(admin.actor, "marketing");
    expect(detail.integrations).toContain("Test-only integration");
    // put it back so other runs see the default
    await registry.updateConfig(admin.actor, "marketing", {
      integrations: ["Email provider"],
    });
  });

  it("starts every planned agent as planned with NO runtime status", async () => {
    const list = await registry.list(admin.actor);
    // The Sales Advisor has a real implementation (D-0037) and attaches itself
    // the first time it runs, so it is the one agent that may legitimately be
    // connected. Every other agent has no code and must still be planned.
    for (const planned of PLANNED_AI_AGENTS.filter(
      (p) => !BUILT_AGENTS.includes(p.key),
    )) {
      const agent = list.find((a) => a.key === planned.key)!;
      expect(agent.implementationStatus).toBe("planned");
      // Not "idle": nothing is attached, so there is nothing to be idle.
      expect(agent.runtimeStatus).toBeNull();
      expect(agent.currentTask).toBeNull();
      expect(agent.lastSuccessAt).toBeNull();
    }
  });

  it("refuses a task for a planned agent: there is no runtime to take it", async () => {
    // Every registry agent now has code, so use a fixture that is still planned.
    const planned = await createTestAgent({
      implementationStatus: "planned",
      connectedAt: null,
    });
    const result = await expectAppError(
      () =>
        executions.createTask(runtime, {
          agentKey: planned.key,
          description: "Should never be accepted",
        }),
      "conflict",
    );
    expect(result.details).toMatchObject({ reason: "not_implemented" });
  });

  it("keeps the visa agent's purpose to guidance", async () => {
    const detail = await registry.get(admin.actor, "visa");
    expect(detail.purposeEn.toLowerCase()).toContain("guid");
    expect(detail.purposeEn.toLowerCase()).toMatch(
      /does not (decide|approve|grant)/,
    );
  });
});

describe("who may see and change the control room", () => {
  it("refuses an anonymous visitor with 401", async () => {
    await expectAppError(() => registry.list(anonymous), "unauthenticated");
    await expectAppError(
      () => registry.get(anonymous, "visa"),
      "unauthenticated",
    );
    await expectAppError(() => registry.overview(anonymous), "unauthenticated");
  });

  it("refuses every non-administrator role with 403", async () => {
    for (const role of ["student", "parent", "school", "agent"] as const) {
      const actor = userActor(role);
      await expectAppError(() => registry.list(actor), "forbidden");
      await expectAppError(() => registry.get(actor, "visa"), "forbidden");
      await expectAppError(
        () => registry.control(actor, "visa", { action: "pause" }),
        "forbidden",
      );
      await expectAppError(
        () => registry.updateConfig(actor, "visa", { integrations: ["x"] }),
        "forbidden",
      );
      await expectAppError(() => executions.list(actor, {}), "forbidden");
    }
  });

  it("an administrator cannot forge an agent's report: reporting is for the runtime only", async () => {
    const agent = await createTestAgent();
    await expectAppError(
      () =>
        executions.createTask(admin.actor, {
          agentKey: agent.key,
          description: "forged",
        }),
      "forbidden",
    );
    await expectAppError(
      () =>
        executions.createTask(anonymous, {
          agentKey: agent.key,
          description: "forged",
        }),
      "unauthenticated",
    );
  });

  it("the runtime cannot use the administrator's controls", async () => {
    const agent = await createTestAgent();
    // A `system` actor is not a signed-in user, so it is not an administrator.
    await expectAppError(
      () => registry.control(runtime, agent.key, { action: "disable" }),
      "unauthenticated",
    );
  });

  it("rejects a malformed control with 422, not a 500", async () => {
    const agent = await createTestAgent();
    await expectAppError(
      () => registry.control(admin.actor, agent.key, { action: "explode" }),
      "validation_failed",
    );
    await expectAppError(
      () =>
        registry.control(admin.actor, agent.key, { action: "pause", extra: 1 }),
      "validation_failed",
    );
    await expectAppError(
      () => registry.control(admin.actor, "no-such-agent", { action: "pause" }),
      "not_found",
    );
  });
});

describe("implementation status is separate from runtime status", () => {
  it("a connected agent with no executions is idle, not running", async () => {
    const agent = await createTestAgent();
    const detail = await registry.get(admin.actor, agent.key);
    expect(detail.implementationStatus).toBe("connected");
    expect(detail.runtimeStatus).toBe("idle");
    expect(detail.inFlight).toEqual({
      queued: 0,
      running: 0,
      waiting_approval: 0,
    });
  });

  it("only an execution that is running makes an agent running", async () => {
    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "Draft a campaign",
    });
    // Queued: accepted, not started.
    expect((await registry.get(admin.actor, agent.key)).runtimeStatus).toBe(
      "idle",
    );
    await executions.start(runtime, executionId);
    expect((await registry.get(admin.actor, agent.key)).runtimeStatus).toBe(
      "running",
    );
    await executions.succeed(runtime, executionId, { outputSummary: "done" });
    const after = await registry.get(admin.actor, agent.key);
    expect(after.runtimeStatus).toBe("succeeded");
    expect(after.lastSuccessAt).not.toBeNull();
    expect(after.currentTask).toBeNull();
  });

  it("an administrator can mark planned, in development and implemented, never connected", async () => {
    // A fixture: every registry agent has code now and can be connected.
    const planned = await createTestAgent({
      implementationStatus: "planned",
      connectedAt: null,
    });
    const before = (await registry.get(admin.actor, planned.key))
      .implementationStatus;
    for (const status of [
      "in_development",
      "implemented",
      "planned",
    ] as const) {
      const detail = await registry.setImplementationStatus(
        admin.actor,
        planned.key,
        { status },
      );
      expect(detail.implementationStatus).toBe(status);
      // Still no runtime status for planned or in-development.
      if (status !== "implemented") expect(detail.runtimeStatus).toBeNull();
    }
    await expectAppError(
      () =>
        registry.setImplementationStatus(admin.actor, planned.key, {
          status: "connected",
        }),
      "validation_failed",
    );
    await registry.setImplementationStatus(admin.actor, planned.key, {
      status: before as "planned",
    });
  });

  it("only a runtime can connect an agent, and a connected agent has a time and a label", async () => {
    const agent = await createTestAgent({
      implementationStatus: "implemented",
      connectedAt: null,
    });
    await expectAppError(
      () => registry.registerRuntime(admin.actor, agent.key, { label: "x" }),
      "forbidden",
    );
    await registry.registerRuntime(runtime, agent.key, {
      label: "test-runtime 1.0",
    });
    const detail = await registry.get(admin.actor, agent.key);
    expect(detail.implementationStatus).toBe("connected");
    expect(detail.connectedAt).not.toBeNull();
    expect(detail.runtimeLabel).toBe("test-runtime 1.0");

    const connectedEvents = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.agentId, agent.id));
    expect(
      connectedEvents.filter((e) => e.type === "agent.connected"),
    ).toHaveLength(1);

    // Asking again is harmless and does not log a second connection.
    await registry.registerRuntime(runtime, agent.key, {
      label: "test-runtime 1.0",
    });
    const again = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.agentId, agent.id));
    expect(again.filter((e) => e.type === "agent.connected")).toHaveLength(1);
  });
});

describe("pause, resume, disable and enable", () => {
  it("pauses an idle agent at once, and it then refuses new tasks", async () => {
    const agent = await createTestAgent();
    const result = await registry.control(admin.actor, agent.key, {
      action: "pause",
    });
    expect(result.outcome).toBe("paused");
    expect(result.agent.runtimeStatus).toBe("paused");

    const refused = await expectAppError(
      () =>
        executions.createTask(runtime, {
          agentKey: agent.key,
          description: "later",
        }),
      "conflict",
    );
    expect(refused.details).toMatchObject({ reason: "paused" });

    const resumed = await registry.control(admin.actor, agent.key, {
      action: "resume",
    });
    expect(resumed.outcome).toBe("resumed");
    expect(resumed.agent.runtimeStatus).toBe("idle");
    await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "now fine",
    });
  });

  it("does NOT claim a pause while work is running: it asks, then confirms when the work ends", async () => {
    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "A long task",
    });
    await executions.start(runtime, executionId);

    const asked = await registry.control(admin.actor, agent.key, {
      action: "pause",
    });
    expect(asked.outcome).toBe("pause_requested");
    // Still honestly running: nothing has stopped.
    expect(asked.agent.runtimeStatus).toBe("running");
    expect(asked.agent.controlState).toBe("pause_requested");

    // The runtime is told on its next report.
    const signal = await executions.progress(runtime, executionId, {
      message: "still going",
    });
    expect(signal.agentControl).toBe("pause_requested");

    await executions.succeed(runtime, executionId, {});
    const confirmed = await registry.get(admin.actor, agent.key);
    expect(confirmed.controlState).toBe("paused");
    expect(confirmed.runtimeStatus).toBe("paused");
    expect(confirmed.pausedAt).not.toBeNull();

    const events = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.agentId, agent.id));
    const types = events.map((e) => e.type);
    expect(types).toContain("agent.pause_requested");
    expect(types).toContain("agent.paused");
  });

  it("will not pause twice or resume something that is not paused", async () => {
    const agent = await createTestAgent();
    await expectAppError(
      () => registry.control(admin.actor, agent.key, { action: "resume" }),
      "conflict",
    );
    await registry.control(admin.actor, agent.key, { action: "pause" });
    await expectAppError(
      () => registry.control(admin.actor, agent.key, { action: "pause" }),
      "conflict",
    );
  });

  it("disables an agent, refuses new tasks, and remembers what to restore", async () => {
    const agent = await createTestAgent();
    const disabled = await registry.control(admin.actor, agent.key, {
      action: "disable",
    });
    expect(disabled.outcome).toBe("disabled");
    expect(disabled.agent.implementationStatus).toBe("disabled");
    // Not shown as idle: it is off.
    expect(disabled.agent.runtimeStatus).toBeNull();

    const refused = await expectAppError(
      () =>
        executions.createTask(runtime, {
          agentKey: agent.key,
          description: "no",
        }),
      "conflict",
    );
    expect(refused.details).toMatchObject({ reason: "disabled" });

    const enabled = await registry.control(admin.actor, agent.key, {
      action: "enable",
    });
    expect(enabled.agent.implementationStatus).toBe("connected");
    await expectAppError(
      () => registry.control(admin.actor, agent.key, { action: "enable" }),
      "conflict",
    );
  });

  it("says plainly that disabling does not stop work already accepted", async () => {
    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "Already underway",
    });
    await executions.start(runtime, executionId);

    const disabled = await registry.control(admin.actor, agent.key, {
      action: "disable",
    });
    expect(disabled.outcome).toBe("disabled_work_in_flight");
    // It is still honestly running.
    expect(disabled.agent.runtimeStatus).toBe("running");

    const signal = await executions.progress(runtime, executionId, {
      message: "ping",
    });
    expect(signal.agentDisabled).toBe(true);
  });
});

describe("the dashboard overview", () => {
  it("counts each agent once and reports what is genuinely not running", async () => {
    const before = await registry.overview(admin.actor);
    expect(before.total).toBeGreaterThanOrEqual(8);
    const sum = Object.values(before.counts).reduce((a, b) => a + b, 0);
    expect(sum).toBe(before.total);
    // The eight planned agents are "not running", never idle or running.
    expect(before.counts.notRunning).toBeGreaterThanOrEqual(
      PLANNED_AI_AGENTS.length - BUILT_AGENTS.length,
    );
    expect(before.byImplementation.planned).toBeGreaterThanOrEqual(
      PLANNED_AI_AGENTS.length - BUILT_AGENTS.length,
    );

    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "Overview probe",
    });
    await executions.start(runtime, executionId);
    const during = await registry.overview(admin.actor);
    expect(during.counts.running).toBe(before.counts.running + 1);
    expect(during.total).toBe(before.total + 1);
    expect(during.latestSeq).toBeGreaterThan(before.latestSeq);
    expect(during.recentActivity[0].agentKey).toBe(agent.key);
    await executions.succeed(runtime, executionId, {});
  });

  it("is empty-safe: recent activity is a list even with nothing in it", async () => {
    const overview = await registry.overview(admin.actor, 1);
    expect(Array.isArray(overview.recentActivity)).toBe(true);
    expect(overview.recentActivity.length).toBeLessThanOrEqual(1);
  });
});

describe("agent warnings", () => {
  it("flags a run that says it is running but has gone quiet", async () => {
    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "Goes quiet",
    });
    await executions.start(runtime, executionId);
    expect((await registry.get(admin.actor, agent.key)).warnings).toEqual([]);

    // Make it look 30 minutes old, as a stalled run would.
    await db().execute(
      sql`update ai_agent_executions set last_event_at = now() - interval '30 minutes' where id = ${executionId}`,
    );
    const warned = await registry.get(admin.actor, agent.key);
    expect(warned.warnings.map((w) => w.kind)).toContain("stalled");
    const page = await executions.list(admin.actor, { agent: agent.key });
    expect(page.items[0].stalled).toBe(true);
    await executions.succeed(runtime, executionId, {});
  });

  it("records failures as errors an administrator can read", async () => {
    const agent = await createTestAgent();
    const { executionId } = await executions.createTask(runtime, {
      agentKey: agent.key,
      description: "Will fail",
    });
    await executions.start(runtime, executionId);
    await executions.fail(runtime, executionId, {
      error: "Upstream service returned 503",
    });
    const detail = await registry.get(admin.actor, agent.key);
    expect(detail.runtimeStatus).toBe("failed");
    expect(detail.failuresLast24h).toBe(1);
    expect(detail.recentErrors[0]).toMatchObject({
      executionId,
      message: "Upstream service returned 503",
    });
    expect(
      await db().select().from(aiAgents).where(eq(aiAgents.id, agent.id)),
    ).toHaveLength(1);
  });
});
