/**
 * The agent organisation (D-0051): departments, the task tree, and the records
 * of what agents decided, contacted and changed.
 *
 * Pure. No I/O, no framework. The word "agent" alone means a HUMAN advisor in
 * this codebase; every AI agent here is an `ai_agent*`.
 *
 * Three promises are written as code here AND again as database constraints, so
 * a service that forgets one cannot break it:
 *  - a contact is "sent" only with the evidence of a real send;
 *  - an agent never records a change on `main` or `master`;
 *  - a task is never `done` while a child task is unfinished.
 *
 * Who may decide an approval is NOT decided here: that is an authorisation rule
 * and lives in `src/server/auth/ai-agent-access.ts` (administrators only).
 */

/** One executive, six leads, then task agents (the existing eight, and sub-agents). */
export const AGENT_TIERS = ["executive", "lead", "task"] as const;
export type AgentTier = (typeof AGENT_TIERS)[number];

export const AGENT_DEPARTMENTS = [
  "ceo",
  "marketing",
  "sales",
  "rnd",
  "finance",
  "operations",
  "engineering",
] as const;
export type AgentDepartment = (typeof AGENT_DEPARTMENTS)[number];

/** The six departments that have a lead (everything except the executive). */
export const LEAD_DEPARTMENTS = AGENT_DEPARTMENTS.filter(
  (d): d is Exclude<AgentDepartment, "ceo"> => d !== "ceo",
);

export interface AgentPlacement {
  tier: AgentTier;
  department: AgentDepartment | null;
}

/**
 * Why `child` may not sit under `parent`, or null when it may. `parent` is null
 * for an agent with no parent.
 *
 *  - the executive has no parent and the department `ceo`;
 *  - a lead has a department other than `ceo`, and the executive as its parent;
 *  - a task agent may have no parent yet (an agent not placed in the
 *    organisation); with one, the parent is a lead or another task agent in the
 *    SAME department.
 */
export function placementProblem(
  child: AgentPlacement,
  parent: AgentPlacement | null,
): string | null {
  if (child.tier === "executive") {
    if (parent) return "The executive has no parent.";
    if (child.department !== "ceo") {
      return "The executive is the ceo department.";
    }
    return null;
  }
  if (child.department === "ceo") {
    return "Only the executive belongs to the ceo department.";
  }
  if (child.tier === "lead") {
    if (!child.department) return "A department lead needs a department.";
    if (!parent || parent.tier !== "executive") {
      return "A department lead reports to the executive.";
    }
    return null;
  }
  // A task agent.
  if (!parent) return null;
  if (parent.tier === "executive") {
    return "A task agent reports to a department lead, not the executive.";
  }
  if (!child.department || child.department !== parent.department) {
    return "A task agent is in the same department as its parent.";
  }
  return null;
}

/** True when giving `agentId` the parent `newParentId` would make a loop. */
export function wouldCreateCycle(
  agentId: string,
  newParentId: string,
  parentOf: ReadonlyMap<string, string | null>,
): boolean {
  let current: string | null | undefined = newParentId;
  for (let hops = 0; current && hops <= parentOf.size; hops += 1) {
    if (current === agentId) return true;
    current = parentOf.get(current);
  }
  return false;
}

export interface OrgAgent {
  id: string;
  key: string;
  tier: AgentTier;
  department: AgentDepartment | null;
  parentId: string | null;
}

export interface OrgChart {
  /** Key of the executive, if one is registered. */
  executive: string | null;
  /** One entry per department that has a lead, in the fixed department order. */
  departments: {
    department: Exclude<AgentDepartment, "ceo">;
    /** Key of the department lead, or null while the lead is not registered. */
    lead: string | null;
    /** Keys of the task agents in this department, by key. */
    members: string[];
  }[];
  /** Task agents not placed in a department yet. */
  unplaced: string[];
}

/** Group agents into the organisation. Pure: the same rows always give the same chart. */
export function buildOrgChart(agents: readonly OrgAgent[]): OrgChart {
  const byKey = [...agents].sort((a, b) => a.key.localeCompare(b.key));
  return {
    executive: byKey.find((a) => a.tier === "executive")?.key ?? null,
    departments: LEAD_DEPARTMENTS.map((department) => ({
      department,
      lead:
        byKey.find((a) => a.tier === "lead" && a.department === department)
          ?.key ?? null,
      members: byKey
        .filter((a) => a.tier === "task" && a.department === department)
        .map((a) => a.key),
    })),
    unplaced: byKey
      .filter((a) => a.tier === "task" && a.department === null)
      .map((a) => a.key),
  };
}

/**
 * Why `creator` (an agent) may not give work to `assignee`, or null when it may.
 * A person (an administrator) is not bound by this: they may assign to anyone.
 *
 *  - the executive may assign to any agent (it plans and delegates);
 *  - a lead may assign within its own department;
 *  - a task agent may assign only to itself or to its own sub-agents.
 *
 * `ancestorIds` are the assignee's parents, nearest first.
 */
export function assignmentProblem(
  creator: { id: string; tier: AgentTier; department: AgentDepartment | null },
  assignee: {
    id: string;
    department: AgentDepartment | null;
    ancestorIds: readonly string[];
  },
): string | null {
  if (creator.tier === "executive") return null;
  if (creator.tier === "lead") {
    return creator.department !== null &&
      assignee.department === creator.department
      ? null
      : "A department lead gives work only within its own department.";
  }
  return assignee.id === creator.id || assignee.ancestorIds.includes(creator.id)
    ? null
    : "A task agent gives work only to itself or its own sub-agents.";
}

/**
 * Whether an agent may hang a subtask under a parent task: it must be the
 * parent's assignee, the parent's creator, or above the assignee in the chart.
 * The executive is exempt. (An administrator is not an agent, so never asks.)
 */
export function subtaskProblem(
  creator: { id: string; tier: AgentTier },
  parent: {
    assigneeId: string;
    createdByAgentId: string | null;
    assigneeAncestorIds: readonly string[];
  },
): string | null {
  if (creator.tier === "executive") return null;
  return creator.id === parent.assigneeId ||
    creator.id === parent.createdByAgentId ||
    parent.assigneeAncestorIds.includes(creator.id)
    ? null
    : "A subtask goes under a task the agent owns, made, or oversees.";
}

/** An agent may use a tool unless it is prohibited; prohibited always wins. */
export function toolAllowed(
  agent: {
    permittedTools: readonly string[];
    prohibitedActions: readonly string[];
  },
  tool: string,
): boolean {
  return (
    !agent.prohibitedActions.includes(tool) &&
    agent.permittedTools.includes(tool)
  );
}

/** A tool cannot be both permitted and prohibited. Returns the clashing ones. */
export function toolListClashes(
  permitted: readonly string[],
  prohibited: readonly string[],
): string[] {
  return permitted.filter((tool) => prohibited.includes(tool));
}

/* ------------------------------------------------------------------ tasks */

export const TASK_STATUSES = [
  "queued",
  "running",
  "waiting_approval",
  "done",
  "failed",
  "cancelled",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

const TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  queued: ["running", "failed", "cancelled"],
  running: ["waiting_approval", "done", "failed", "cancelled"],
  waiting_approval: ["running", "failed", "cancelled"],
  done: [],
  failed: [],
  cancelled: [],
};

export const canTransitionTask = (from: TaskStatus, to: TaskStatus): boolean =>
  TASK_TRANSITIONS[from].includes(to);

export const isTerminalTask = (status: TaskStatus): boolean =>
  TASK_TRANSITIONS[status].length === 0;

export const ORG_LIMITS = {
  /** Depth 0 is a root task; a subtask of a subtask of a subtask is depth 3. */
  maxTaskDepth: 3,
  title: 160,
  goal: 1000,
  planSteps: 20,
  planStep: 200,
  result: 1000,
  failure: 500,
  priorityMin: 1,
  priorityMax: 5,
  decisionSummary: 300,
  decisionOptions: 5,
  decisionOption: 200,
  decisionChosen: 300,
  decisionRationale: 1500,
  contactSubject: 200,
  contactBody: 500,
  codeTitle: 200,
} as const;

export interface PlanStep {
  step: string;
  state: "todo" | "doing" | "done";
}

/**
 * A plan is a short list of steps, not prose. Bounded so a plan cannot grow
 * into a place to put reasoning that was never meant to be kept.
 */
export function parsePlan(
  input: unknown,
): { ok: true; steps: PlanStep[] } | { ok: false; reason: string } {
  if (!Array.isArray(input)) return { ok: false, reason: "A plan is a list." };
  if (input.length > ORG_LIMITS.planSteps) {
    return {
      ok: false,
      reason: `A plan has at most ${ORG_LIMITS.planSteps} steps.`,
    };
  }
  const steps: PlanStep[] = [];
  for (const item of input) {
    if (typeof item !== "object" || item === null) {
      return { ok: false, reason: "Each plan step is an object." };
    }
    const { step, state } = item as { step?: unknown; state?: unknown };
    if (typeof step !== "string" || step.trim().length === 0) {
      return { ok: false, reason: "Each plan step needs text." };
    }
    if (step.length > ORG_LIMITS.planStep) {
      return {
        ok: false,
        reason: `A plan step is at most ${ORG_LIMITS.planStep} characters.`,
      };
    }
    const s = state ?? "todo";
    if (s !== "todo" && s !== "doing" && s !== "done") {
      return { ok: false, reason: "A step is todo, doing or done." };
    }
    steps.push({ step: step.trim(), state: s });
  }
  return { ok: true, steps };
}

/** Why a task cannot be marked done now, or null. `children` are its subtasks' statuses. */
export function doneBlockedBy(children: readonly TaskStatus[]): string | null {
  return children.some((c) => !isTerminalTask(c))
    ? "A task is done only when all of its subtasks are finished."
    : null;
}

/* -------------------------------------------------------------- decisions */

/**
 * What a decision record is. NOT raw reasoning: a short summary, the options
 * weighed, the choice and a bounded rationale.
 */
export const DECISION_KINDS = [
  "plan",
  "decision",
  "escalation",
  "handoff",
] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

/* --------------------------------------------------------------- contacts */

export const CONTACT_CHANNELS = [
  "email",
  "whatsapp",
  "sms",
  "portal_message",
  "phone",
] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

export const CONTACT_RECIPIENT_KINDS = [
  "student",
  "parent",
  "school",
  "staff",
  "partner",
  "other",
] as const;
export type ContactRecipientKind = (typeof CONTACT_RECIPIENT_KINDS)[number];

export const CONTACT_STATUSES = [
  "drafted",
  "awaiting_approval",
  "approved",
  "sent",
  "failed",
  "cancelled",
] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

const CONTACT_TRANSITIONS: Record<ContactStatus, readonly ContactStatus[]> = {
  drafted: ["awaiting_approval", "cancelled"],
  awaiting_approval: ["approved", "cancelled"],
  approved: ["sent", "failed", "cancelled"],
  sent: [],
  failed: [],
  cancelled: [],
};

export const canTransitionContact = (
  from: ContactStatus,
  to: ContactStatus,
): boolean => CONTACT_TRANSITIONS[from].includes(to);

/** A recipient is an opaque reference, never an address or a number. */
export const RECIPIENT_REF_PATTERN =
  /^(user|school|application|partner):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isRecipientRef = (value: string): boolean =>
  RECIPIENT_REF_PATTERN.test(value);

export interface SendEvidence {
  approvalId: string | null;
  provider: string | null;
  providerMessageId: string | null;
  sentAt: Date | null;
}

/**
 * "Sent" is a claim about the outside world. It needs a consumed approval, the
 * provider that took it, that provider's own message id, and a time. Anything
 * less is not a send and must not be shown as one.
 */
export function hasSendEvidence(e: SendEvidence): boolean {
  return Boolean(e.approvalId && e.provider && e.providerMessageId && e.sentAt);
}

/** What the screen says. Everything that is not `sent` is "not sent". */
export function contactDisplay(
  status: ContactStatus,
): "sent" | "not_sent" | "failed" {
  if (status === "sent") return "sent";
  if (status === "failed") return "failed";
  return "not_sent";
}

/* ----------------------------------------------------------- code changes */

export const CODE_CHANGE_KINDS = ["commit", "pull_request"] as const;
export type CodeChangeKind = (typeof CODE_CHANGE_KINDS)[number];

export const CI_STATUSES = [
  "unknown",
  "pending",
  "passing",
  "failing",
] as const;
export type CiStatus = (typeof CI_STATUSES)[number];

/** `reported` is an agent's own word; `github` was read from GitHub. */
export const CODE_CHANGE_SOURCES = ["reported", "github"] as const;
export type CodeChangeSource = (typeof CODE_CHANGE_SOURCES)[number];

export const PROTECTED_BRANCHES = ["main", "master"] as const;

/** An agent never records work on a protected branch. Handles `refs/heads/` and case. */
export function isProtectedBranch(branch: string): boolean {
  const name = branch
    .trim()
    .replace(/^refs\/heads\//, "")
    .toLowerCase();
  return (PROTECTED_BRANCHES as readonly string[]).includes(name);
}

export const COMMIT_SHA_PATTERN = /^[0-9a-f]{40}$/;
export const isCommitSha = (value: string): boolean =>
  COMMIT_SHA_PATTERN.test(value);

/** Tool keys the organisation layer asks an agent's permitted list for. */
export const ORG_TOOLS = {
  draftContact: "contact.draft",
  sendContact: "contact.send",
  reportCode: "code.report",
} as const;

/**
 * The integration whose last check must be `ok` before a send of that channel is
 * recorded. A channel with no entry has no integration built, so nothing can be
 * recorded as sent through it.
 */
export const CONTACT_INTEGRATION: Partial<Record<ContactChannel, string>> = {
  email: "email",
};

/** Actions an Engineering agent must never take, whatever else it is given. */
export const ENGINEERING_PROHIBITED = [
  "git.merge",
  "git.push_protected",
  "deploy.production",
] as const;
