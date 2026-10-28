import { describe, expect, it } from "vitest";

import {
  AI_AGENT_EVENT_TYPES,
  AI_APPROVAL_STATUSES,
  AI_EXECUTION_STATUSES,
  PLANNED_AI_AGENTS,
  SENSITIVE_ACTIONS,
  agentAcceptsTasks,
  agentStoppedReason,
  canTransitionApproval,
  canTransitionExecution,
  deriveRuntimeStatus,
  isTerminalExecution,
  requiresApproval,
  type RuntimeInput,
} from "@/server/domain/ai-agents";

const base: RuntimeInput = {
  implementationStatus: "connected",
  controlState: "active",
  inFlight: [],
  lastFinished: null,
};

describe("execution state machine", () => {
  it("walks the happy path", () => {
    expect(canTransitionExecution("queued", "running")).toBe(true);
    expect(canTransitionExecution("running", "waiting_approval")).toBe(true);
    expect(canTransitionExecution("waiting_approval", "running")).toBe(true);
    expect(canTransitionExecution("running", "succeeded")).toBe(true);
    expect(canTransitionExecution("running", "failed")).toBe(true);
  });

  it("never leaves a terminal state", () => {
    for (const from of ["succeeded", "failed", "cancelled"] as const) {
      expect(isTerminalExecution(from)).toBe(true);
      for (const to of AI_EXECUTION_STATUSES) {
        expect(canTransitionExecution(from, to)).toBe(false);
      }
    }
  });

  it("cannot skip work: queued does not succeed, and nothing returns to queued", () => {
    expect(canTransitionExecution("queued", "succeeded")).toBe(false);
    expect(canTransitionExecution("waiting_approval", "succeeded")).toBe(false);
    for (const from of AI_EXECUTION_STATUSES) {
      expect(canTransitionExecution(from, "queued")).toBe(false);
    }
  });

  it("is not reflexive", () => {
    for (const s of AI_EXECUTION_STATUSES) {
      expect(canTransitionExecution(s, s)).toBe(false);
    }
  });
});

describe("approval state machine", () => {
  it("decides a pending approval once", () => {
    expect(canTransitionApproval("pending", "approved")).toBe(true);
    expect(canTransitionApproval("pending", "rejected")).toBe(true);
    expect(canTransitionApproval("pending", "cancelled")).toBe(true);
  });

  it("lets an approved approval be used once or withdrawn, and nothing else", () => {
    expect(canTransitionApproval("approved", "consumed")).toBe(true);
    expect(canTransitionApproval("approved", "cancelled")).toBe(true);
    expect(canTransitionApproval("approved", "rejected")).toBe(false);
    expect(canTransitionApproval("approved", "pending")).toBe(false);
  });

  it("treats rejected, cancelled and consumed as final", () => {
    for (const from of ["rejected", "cancelled", "consumed"] as const) {
      for (const to of AI_APPROVAL_STATUSES) {
        expect(canTransitionApproval(from, to)).toBe(false);
      }
    }
  });

  it("cannot be used without being approved", () => {
    expect(canTransitionApproval("pending", "consumed")).toBe(false);
  });
});

describe("runtime status is derived, never assumed", () => {
  it("is null for a planned or in-development agent: nothing is attached", () => {
    expect(
      deriveRuntimeStatus({ ...base, implementationStatus: "planned" }),
    ).toBeNull();
    expect(
      deriveRuntimeStatus({ ...base, implementationStatus: "in_development" }),
    ).toBeNull();
  });

  it("a registered agent with no executions is idle, not running", () => {
    expect(deriveRuntimeStatus(base)).toBe("idle");
    expect(
      deriveRuntimeStatus({ ...base, implementationStatus: "implemented" }),
    ).toBe("idle");
  });

  it("is running only while an execution is running", () => {
    expect(deriveRuntimeStatus({ ...base, inFlight: ["running"] })).toBe(
      "running",
    );
    // A queued task has not started: still idle.
    expect(deriveRuntimeStatus({ ...base, inFlight: ["queued"] })).toBe("idle");
  });

  it("running wins over waiting, waiting wins over the last result", () => {
    expect(
      deriveRuntimeStatus({
        ...base,
        inFlight: ["waiting_approval", "running"],
        lastFinished: "failed",
      }),
    ).toBe("running");
    expect(
      deriveRuntimeStatus({
        ...base,
        inFlight: ["waiting_approval"],
        lastFinished: "failed",
      }),
    ).toBe("waiting_for_approval");
  });

  it("reports the last finished result when nothing is in flight", () => {
    expect(deriveRuntimeStatus({ ...base, lastFinished: "failed" })).toBe(
      "failed",
    );
    expect(deriveRuntimeStatus({ ...base, lastFinished: "succeeded" })).toBe(
      "succeeded",
    );
    // A cancelled run says nothing about health.
    expect(deriveRuntimeStatus({ ...base, lastFinished: "cancelled" })).toBe(
      "idle",
    );
  });

  it("is paused only once the backend has confirmed it", () => {
    expect(deriveRuntimeStatus({ ...base, controlState: "paused" })).toBe(
      "paused",
    );
    // Requested but work still in flight: it is still running.
    expect(
      deriveRuntimeStatus({
        ...base,
        controlState: "pause_requested",
        inFlight: ["running"],
      }),
    ).toBe("running");
    expect(
      deriveRuntimeStatus({ ...base, controlState: "pause_requested" }),
    ).toBe("idle");
  });

  it("a disabled agent is not shown as idle", () => {
    expect(
      deriveRuntimeStatus({ ...base, implementationStatus: "disabled" }),
    ).toBeNull();
    // Unless work it already accepted is still going.
    expect(
      deriveRuntimeStatus({
        ...base,
        implementationStatus: "disabled",
        inFlight: ["running"],
      }),
    ).toBe("running");
  });
});

describe("who accepts new tasks", () => {
  it("only implemented or connected, active agents", () => {
    expect(agentAcceptsTasks({ ...base })).toEqual({ ok: true });
    expect(
      agentAcceptsTasks({ ...base, implementationStatus: "implemented" }),
    ).toEqual({ ok: true });
  });

  it("refuses planned and in-development agents: there is no runtime", () => {
    for (const s of ["planned", "in_development"] as const) {
      const result = agentAcceptsTasks({ ...base, implementationStatus: s });
      expect(result).toMatchObject({ ok: false, reason: "not_implemented" });
    }
  });

  it("refuses a disabled agent", () => {
    expect(
      agentAcceptsTasks({ ...base, implementationStatus: "disabled" }),
    ).toMatchObject({ ok: false, reason: "disabled" });
  });

  it("refuses a paused agent and one with a pause pending", () => {
    for (const c of ["paused", "pause_requested"] as const) {
      expect(agentAcceptsTasks({ ...base, controlState: c })).toMatchObject({
        ok: false,
        reason: "paused",
      });
    }
  });
});

describe("what needs a human", () => {
  it("every sensitive action always needs approval, whatever the agent says", () => {
    for (const action of SENSITIVE_ACTIONS) {
      expect(requiresApproval([], action)).toBe(true);
    }
  });

  it("an agent can add its own approval-gated actions, never remove sensitive ones", () => {
    expect(requiresApproval(["content.publish"], "content.publish")).toBe(true);
    expect(requiresApproval([], "content.draft")).toBe(false);
  });

  it("covers every example the product names", () => {
    expect(SENSITIVE_ACTIONS).toEqual(
      expect.arrayContaining([
        "email.send_marketing",
        "message.send_customer",
        "message.send_college",
        "booking.confirm_paid",
        "refund.issue",
        "price.change_published",
        "customer_record.modify",
        "data.upload_sensitive",
        "data.export_sensitive",
        "data.delete_sensitive",
      ]),
    );
  });
});

describe("the planned registry", () => {
  it("lists exactly the eight agents, with unique keys", () => {
    expect(PLANNED_AI_AGENTS).toHaveLength(8);
    const keys = PLANNED_AI_AGENTS.map((a) => a.key);
    expect(new Set(keys).size).toBe(8);
    expect(keys).toEqual([
      "marketing",
      "omnichannel-support",
      "sales-advisor",
      "admissions",
      "visa",
      "student-care",
      "complaints",
      "pricing-data",
    ]);
  });

  it("starts every agent as planned: a registry entry is not a working agent", () => {
    for (const agent of PLANNED_AI_AGENTS) {
      expect(agent.implementationStatus).toBe("planned");
    }
  });

  it("is bilingual and every sensitive permission is also approval-gated", () => {
    for (const agent of PLANNED_AI_AGENTS) {
      expect(agent.nameEn.length).toBeGreaterThan(3);
      expect(agent.nameAr.length).toBeGreaterThan(3);
      expect(agent.purposeEn.length).toBeGreaterThan(10);
      expect(agent.purposeAr.length).toBeGreaterThan(10);
      expect(agent.responsibilitiesEn.length).toBeGreaterThan(0);
      expect(agent.responsibilitiesAr).toHaveLength(
        agent.responsibilitiesEn.length,
      );
      for (const tool of agent.permittedTools) {
        if ((SENSITIVE_ACTIONS as readonly string[]).includes(tool)) {
          expect(requiresApproval(agent.approvalActions, tool)).toBe(true);
        }
      }
    }
  });

  it("states that the visa agent guides and does not grant visas (docs/SECURITY.md)", () => {
    const visa = PLANNED_AI_AGENTS.find((a) => a.key === "visa")!;
    const text = visa.purposeEn.toLowerCase();
    expect(text).toContain("guid");
    // Any mention of granting, approving or deciding must be a refusal.
    expect(text).toMatch(/does not (decide|approve|grant)/);
    expect(text).not.toMatch(/(?<!not )(grants|issues|approves) visas/);
  });
});

describe("vocabularies", () => {
  it("has the structured event types the product names", () => {
    expect(AI_AGENT_EVENT_TYPES).toEqual(
      expect.arrayContaining([
        "task.started",
        "task.progress",
        "tool.requested",
        "tool.executed",
        "approval.requested",
        "approval.decided",
        "task.succeeded",
        "task.failed",
      ]),
    );
  });
});

describe("agentStoppedReason: the kill switch holds whatever the implementation", () => {
  const base = {
    implementationStatus: "connected",
    controlState: "active",
  } as const;
  it("says nothing about an active agent, built or not", () => {
    for (const implementationStatus of [
      "connected",
      "planned",
      "in_development",
    ] as const) {
      expect(agentStoppedReason({ ...base, implementationStatus })).toBeNull();
    }
  });
  it("says paused for a pause or a pause request, even on a planned agent", () => {
    for (const implementationStatus of [
      "connected",
      "planned",
      "in_development",
    ] as const) {
      for (const controlState of ["paused", "pause_requested"] as const) {
        expect(agentStoppedReason({ implementationStatus, controlState })).toBe(
          "paused",
        );
      }
    }
  });
  it("says disabled for a disabled agent, first", () => {
    expect(
      agentStoppedReason({
        implementationStatus: "disabled",
        controlState: "paused",
      }),
    ).toBe("disabled");
  });
});
