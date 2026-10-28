import { describe, expect, it } from "vitest";

import {
  AGENT_DEPARTMENTS,
  LEAD_DEPARTMENTS,
  ORG_LIMITS,
  assignmentProblem,
  buildOrgChart,
  canTransitionContact,
  canTransitionTask,
  contactDisplay,
  doneBlockedBy,
  hasSendEvidence,
  isCommitSha,
  isProtectedBranch,
  isRecipientRef,
  isTerminalTask,
  parsePlan,
  placementProblem,
  subtaskProblem,
  toolAllowed,
  toolListClashes,
  wouldCreateCycle,
  type AgentPlacement,
} from "@/server/domain/agent-org";
import { requiresApproval } from "@/server/domain/ai-agents";

const exec: AgentPlacement = { tier: "executive", department: "ceo" };
const lead = (d: AgentPlacement["department"]): AgentPlacement => ({
  tier: "lead",
  department: d,
});
const task = (d: AgentPlacement["department"]): AgentPlacement => ({
  tier: "task",
  department: d,
});

describe("the department shape", () => {
  it("has the executive and six leads, and the leads exclude the ceo", () => {
    expect(AGENT_DEPARTMENTS).toHaveLength(7);
    expect(LEAD_DEPARTMENTS).toEqual([
      "marketing",
      "sales",
      "rnd",
      "finance",
      "operations",
      "engineering",
    ]);
  });

  it("lets the executive stand alone, and nothing else be the ceo", () => {
    expect(placementProblem(exec, null)).toBeNull();
    expect(placementProblem(exec, exec)).toMatch(/no parent/);
    expect(
      placementProblem({ tier: "executive", department: "sales" }, null),
    ).toMatch(/ceo/);
    expect(placementProblem(lead("ceo"), exec)).toMatch(/Only the executive/);
    expect(placementProblem(task("ceo"), lead("sales"))).toMatch(
      /Only the executive/,
    );
  });

  it("puts a lead under the executive and nowhere else", () => {
    expect(placementProblem(lead("sales"), exec)).toBeNull();
    expect(placementProblem(lead("sales"), null)).toMatch(/executive/);
    expect(placementProblem(lead("sales"), lead("marketing"))).toMatch(
      /executive/,
    );
    expect(placementProblem(lead(null), exec)).toMatch(/needs a department/);
  });

  it("puts a task agent under a lead or task agent of the same department", () => {
    expect(placementProblem(task("sales"), lead("sales"))).toBeNull();
    expect(placementProblem(task("sales"), task("sales"))).toBeNull();
    expect(placementProblem(task("sales"), lead("marketing"))).toMatch(
      /same department/,
    );
    expect(placementProblem(task(null), lead("sales"))).toMatch(
      /same department/,
    );
    expect(placementProblem(task("sales"), exec)).toMatch(/not the executive/);
  });

  it("allows a task agent that has not been placed yet", () => {
    expect(placementProblem(task(null), null)).toBeNull();
  });

  it("finds a loop before it is made", () => {
    const parents = new Map<string, string | null>([
      ["a", null],
      ["b", "a"],
      ["c", "b"],
    ]);
    expect(wouldCreateCycle("a", "c", parents)).toBe(true);
    expect(wouldCreateCycle("a", "a", parents)).toBe(true);
    expect(wouldCreateCycle("c", "a", parents)).toBe(false);
    // A map that already contains a loop ends instead of hanging.
    const looped = new Map<string, string | null>([
      ["x", "y"],
      ["y", "x"],
    ]);
    expect(wouldCreateCycle("z", "x", looped)).toBe(false);
  });
});

describe("the org chart", () => {
  const a = (
    key: string,
    tier: AgentPlacement["tier"],
    department: AgentPlacement["department"],
  ) => ({ id: key, key, tier, department, parentId: null });

  it("groups agents by department and lists leads, members and the unplaced", () => {
    const chart = buildOrgChart([
      a("visa", "task", "operations"),
      a("sales-lead", "lead", "sales"),
      a("ceo", "executive", "ceo"),
      a("advisor", "task", "sales"),
      a("complaints", "task", "operations"),
      a("loose", "task", null),
    ]);
    expect(chart.executive).toBe("ceo");
    expect(chart.departments.map((d) => d.department)).toEqual([
      "marketing",
      "sales",
      "rnd",
      "finance",
      "operations",
      "engineering",
    ]);
    const sales = chart.departments.find((d) => d.department === "sales")!;
    expect(sales).toEqual({
      department: "sales",
      lead: "sales-lead",
      members: ["advisor"],
    });
    const ops = chart.departments.find((d) => d.department === "operations")!;
    // No lead registered yet: shown as missing, never invented.
    expect(ops.lead).toBeNull();
    expect(ops.members).toEqual(["complaints", "visa"]);
    expect(chart.unplaced).toEqual(["loose"]);
  });

  it("is empty and honest when nothing is registered", () => {
    const chart = buildOrgChart([]);
    expect(chart.executive).toBeNull();
    expect(chart.unplaced).toEqual([]);
    expect(chart.departments.every((d) => d.lead === null)).toBe(true);
  });
});

describe("who may give work to whom", () => {
  const ceo = {
    id: "c",
    tier: "executive" as const,
    department: "ceo" as const,
  };
  const salesLead = {
    id: "s",
    tier: "lead" as const,
    department: "sales" as const,
  };
  const worker = {
    id: "w",
    tier: "task" as const,
    department: "sales" as const,
  };
  const target = (
    id: string,
    department: AgentPlacement["department"],
    ancestorIds: string[] = [],
  ) => ({ id, department, ancestorIds });

  it("lets the executive delegate to anyone", () => {
    expect(assignmentProblem(ceo, target("x", "finance"))).toBeNull();
    expect(assignmentProblem(ceo, target("y", null))).toBeNull();
  });

  it("keeps a lead inside its own department", () => {
    expect(assignmentProblem(salesLead, target("x", "sales"))).toBeNull();
    expect(assignmentProblem(salesLead, target("x", "marketing"))).toMatch(
      /own department/,
    );
    expect(assignmentProblem(salesLead, target("x", null))).toMatch(
      /own department/,
    );
  });

  it("lets a task agent give work only to itself or its sub-agents", () => {
    expect(assignmentProblem(worker, target("w", "sales"))).toBeNull();
    expect(
      assignmentProblem(worker, target("sub", "sales", ["w", "s"])),
    ).toBeNull();
    expect(assignmentProblem(worker, target("peer", "sales", ["s"]))).toMatch(
      /sub-agents/,
    );
  });
});

describe("who may hang a subtask under a task", () => {
  const parent = (
    assigneeId: string,
    createdByAgentId: string | null,
    assigneeAncestorIds: string[] = [],
  ) => ({ assigneeId, createdByAgentId, assigneeAncestorIds });
  const agent = (id: string, tier: "executive" | "lead" | "task" = "task") => ({
    id,
    tier,
  });

  it("lets the assignee, the creator and anyone above the assignee", () => {
    expect(subtaskProblem(agent("w"), parent("w", null))).toBeNull();
    expect(subtaskProblem(agent("m"), parent("w", "m"))).toBeNull();
    expect(
      subtaskProblem(agent("s", "lead"), parent("w", null, ["s", "c"])),
    ).toBeNull();
  });

  it("lets the executive in whatever the chart says", () => {
    expect(
      subtaskProblem(agent("c", "executive"), parent("w", null)),
    ).toBeNull();
  });

  it("refuses everyone else, a lead of another department included", () => {
    expect(
      subtaskProblem(agent("m", "lead"), parent("w", null, ["s"])),
    ).toMatch(/owns, made, or oversees/);
    expect(
      subtaskProblem(agent("peer"), parent("w", null, ["s"])),
    ).not.toBeNull();
    // Below the assignee is not above it.
    expect(
      subtaskProblem(agent("sub"), parent("w", null, ["s"])),
    ).not.toBeNull();
  });
});

describe("tools: prohibited always wins", () => {
  const agent = {
    permittedTools: ["git.read", "git.merge"],
    prohibitedActions: ["git.merge"],
  };
  it("refuses a prohibited tool even when it is also permitted", () => {
    expect(toolAllowed(agent, "git.read")).toBe(true);
    expect(toolAllowed(agent, "git.merge")).toBe(false);
    expect(toolAllowed(agent, "email.send")).toBe(false);
  });
  it("reports a tool that is on both lists", () => {
    expect(
      toolListClashes(agent.permittedTools, agent.prohibitedActions),
    ).toEqual(["git.merge"]);
    expect(toolListClashes(["a"], ["b"])).toEqual([]);
  });
});

describe("the task state machine", () => {
  it("moves forward and never out of a finished state", () => {
    expect(canTransitionTask("queued", "running")).toBe(true);
    expect(canTransitionTask("running", "waiting_approval")).toBe(true);
    expect(canTransitionTask("waiting_approval", "running")).toBe(true);
    expect(canTransitionTask("queued", "done")).toBe(false);
    for (const finished of ["done", "failed", "cancelled"] as const) {
      expect(isTerminalTask(finished)).toBe(true);
      expect(canTransitionTask(finished, "running")).toBe(false);
    }
  });

  it("does not let a parent finish while a subtask is unfinished", () => {
    expect(doneBlockedBy(["done", "cancelled", "failed"])).toBeNull();
    expect(doneBlockedBy([])).toBeNull();
    expect(doneBlockedBy(["done", "running"])).toMatch(/subtasks/);
    expect(doneBlockedBy(["queued"])).toMatch(/subtasks/);
  });
});

describe("a plan is a short list, not prose", () => {
  it("accepts steps and defaults them to todo", () => {
    expect(
      parsePlan([
        { step: " Read the brief " },
        { step: "Draft", state: "doing" },
      ]),
    ).toEqual({
      ok: true,
      steps: [
        { step: "Read the brief", state: "todo" },
        { step: "Draft", state: "doing" },
      ],
    });
    expect(parsePlan([])).toEqual({ ok: true, steps: [] });
  });

  it("refuses what is not a bounded list of steps", () => {
    const bad = (value: unknown) => {
      const r = parsePlan(value);
      return r.ok ? null : r.reason;
    };
    expect(bad("a long paragraph of reasoning")).toMatch(/list/);
    expect(bad([{ step: "" }])).toMatch(/text/);
    expect(bad([{ step: "ok", state: "thinking" }])).toMatch(/todo/);
    expect(bad(["a string"])).toMatch(/object/);
    expect(bad([{ step: "x".repeat(ORG_LIMITS.planStep + 1) }])).toMatch(
      /at most/,
    );
    expect(
      bad(
        Array.from({ length: ORG_LIMITS.planSteps + 1 }, () => ({ step: "s" })),
      ),
    ).toMatch(/at most/);
  });
});

describe("contacts: only a real send is shown as sent", () => {
  it("allows the approval path and nothing around it", () => {
    expect(canTransitionContact("drafted", "awaiting_approval")).toBe(true);
    expect(canTransitionContact("awaiting_approval", "approved")).toBe(true);
    expect(canTransitionContact("approved", "sent")).toBe(true);
    // Never straight to sent, and never back out of a final state.
    expect(canTransitionContact("drafted", "sent")).toBe(false);
    expect(canTransitionContact("awaiting_approval", "sent")).toBe(false);
    expect(canTransitionContact("sent", "cancelled")).toBe(false);
    expect(canTransitionContact("failed", "sent")).toBe(false);
  });

  it("calls a send a send only with all four pieces of evidence", () => {
    const full = {
      approvalId: "a",
      provider: "resend",
      providerMessageId: "m1",
      sentAt: new Date(),
    };
    expect(hasSendEvidence(full)).toBe(true);
    for (const missing of [
      "approvalId",
      "provider",
      "providerMessageId",
      "sentAt",
    ] as const) {
      expect(hasSendEvidence({ ...full, [missing]: null }), missing).toBe(
        false,
      );
    }
  });

  it("shows everything that is not sent as not sent", () => {
    expect(contactDisplay("sent")).toBe("sent");
    expect(contactDisplay("failed")).toBe("failed");
    for (const s of [
      "drafted",
      "awaiting_approval",
      "approved",
      "cancelled",
    ] as const) {
      expect(contactDisplay(s), s).toBe("not_sent");
    }
  });

  it("accepts an opaque reference and refuses an address or a number", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    expect(isRecipientRef(`user:${id}`)).toBe(true);
    expect(isRecipientRef(`school:${id}`)).toBe(true);
    for (const bad of [
      "ali@example.com",
      "+966501234567",
      "0501234567",
      `user:${id}x`,
      "user:123",
      `staff:${id}`,
    ]) {
      expect(isRecipientRef(bad), bad).toBe(false);
    }
  });
});

describe("code changes: never on a protected branch", () => {
  it("knows main and master however they are written", () => {
    for (const b of [
      "main",
      "MAIN",
      " master ",
      "refs/heads/main",
      "refs/heads/Master",
    ]) {
      expect(isProtectedBranch(b), b).toBe(true);
    }
    for (const b of [
      "claude/agent-org",
      "main-fix",
      "feature/main",
      "remains",
    ]) {
      expect(isProtectedBranch(b), b).toBe(false);
    }
  });

  it("accepts a full lowercase commit hash only", () => {
    expect(isCommitSha("a".repeat(40))).toBe(true);
    expect(isCommitSha("A".repeat(40))).toBe(false);
    expect(isCommitSha("abc123")).toBe(false);
    expect(isCommitSha("g".repeat(40))).toBe(false);
  });
});

describe("consequential actions wait for a person", () => {
  it("covers publish, spend, merge and deploy as well as messages and prices", () => {
    for (const action of [
      "content.publish",
      "spend.money",
      "git.merge",
      "deploy.production",
      "message.send_customer",
      "price.change_published",
    ]) {
      expect(requiresApproval([], action), action).toBe(true);
    }
    expect(requiresApproval([], "catalogue.read")).toBe(false);
  });
});
