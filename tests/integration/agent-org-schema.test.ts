import { randomBytes, randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import {
  aiAgentCodeChanges,
  aiAgentContacts,
  aiAgentDecisions,
  aiAgentEvents,
  aiAgentTasks,
  aiAgents,
  users,
} from "@/server/db/schema";

import {
  createAdmin,
  createTestAgent,
  expectDbRefusal as expectDbRefusalWith,
  purgeTestData,
} from "./ai-agents-kit";

/**
 * The agent organisation (D-0051) against a real Postgres. Each case names the
 * constraint or trigger that must be the one to say no, so a rule cannot be
 * quietly dropped from the database and still pass: the same promises are kept
 * in `src/server/domain/agent-org.ts`, but a service that forgets one must not
 * be able to break them.
 */

const expectDbRefusal = (work: PromiseLike<unknown>, needle: string) =>
  expectDbRefusalWith(async () => work, needle);

let admin: Awaited<ReturnType<typeof createAdmin>>;
let exec: { id: string };
let sales: { id: string };
let marketing: { id: string };
let salesTask: { id: string };

beforeAll(async () => {
  admin = await createAdmin();
  exec = await createTestAgent({
    tier: "executive",
    department: "ceo",
    permittedTools: [],
    approvalActions: [],
  });
  sales = await createTestAgent({
    tier: "lead",
    department: "sales",
    parentAgentId: exec.id,
    permittedTools: [],
    approvalActions: [],
  });
  marketing = await createTestAgent({
    tier: "lead",
    department: "marketing",
    parentAgentId: exec.id,
    permittedTools: [],
    approvalActions: [],
  });
  salesTask = await createTestAgent({
    tier: "task",
    department: "sales",
    parentAgentId: sales.id,
    permittedTools: [],
    approvalActions: [],
  });
});
afterAll(purgeTestData);

const ref = () =>
  `TSK-${randomBytes(6)
    .toString("base64url")
    .replace(/[^A-Za-z0-9]/g, "A")
    .slice(0, 8)
    .toUpperCase()
    .padEnd(8, "A")}`;

async function makeTask(over: Partial<typeof aiAgentTasks.$inferInsert> = {}) {
  const [row] = await db()
    .insert(aiAgentTasks)
    .values({
      reference: ref(),
      title: "A task",
      assigneeAgentId: salesTask.id,
      createdByUserId: admin.userId,
      ...over,
    })
    .returning();
  return row;
}

const finish = (id: string, status: "done" | "failed" | "cancelled") =>
  db()
    .update(aiAgentTasks)
    .set({
      status,
      startedAt: new Date(),
      finishedAt: new Date(),
      ...(status === "failed" ? { failureReason: "It broke." } : {}),
    })
    .where(eq(aiAgentTasks.id, id));

describe("the organisation shape on ai_agents", () => {
  const base = {
    key: "x",
    nameEn: "n",
    nameAr: "ن",
    purposeEn: "p",
    purposeAr: "غ",
  };
  const insert = (over: Partial<typeof aiAgents.$inferInsert>) =>
    db()
      .insert(aiAgents)
      .values({ ...base, key: `it-${randomUUID().slice(0, 8)}`, ...over });

  it("lets the executive be the ceo department with no parent, and nothing else", async () => {
    await expectDbRefusal(
      insert({ tier: "executive", department: "sales" }),
      "ai_agents_org_shape",
    );
    await expectDbRefusal(
      insert({ tier: "executive", department: "ceo", parentAgentId: sales.id }),
      "ai_agents_org_shape",
    );
    await expectDbRefusal(
      insert({ tier: "task", department: "ceo" }),
      "ai_agents_org_shape",
    );
  });

  it("gives a lead a real department and a parent", async () => {
    await expectDbRefusal(
      insert({ tier: "lead", department: "sales" }),
      "ai_agents_org_shape",
    );
    await expectDbRefusal(
      insert({ tier: "lead", department: null, parentAgentId: exec.id }),
      "ai_agents_org_shape",
    );
    await expectDbRefusal(
      insert({ tier: "lead", department: "ceo", parentAgentId: exec.id }),
      "ai_agents_org_shape",
    );
  });

  it("puts a lead under the executive only", async () => {
    await expectDbRefusal(
      insert({
        tier: "lead",
        department: "finance",
        parentAgentId: sales.id,
      }),
      "ai_agents_parent_placement",
    );
  });

  it("puts a task agent under a lead of its own department, never the executive", async () => {
    await expectDbRefusal(
      insert({
        tier: "task",
        department: "sales",
        parentAgentId: marketing.id,
      }),
      "ai_agents_parent_placement",
    );
    await expectDbRefusal(
      insert({ tier: "task", department: "sales", parentAgentId: exec.id }),
      "ai_agents_parent_placement",
    );
  });

  it("allows an unplaced task agent, and a sub-agent of a task agent", async () => {
    await createTestAgent({ permittedTools: [] });
    await createTestAgent({
      tier: "task",
      department: "sales",
      parentAgentId: salesTask.id,
      permittedTools: [],
      approvalActions: [],
    });
  });

  it("refuses an agent as its own parent, and a loop", async () => {
    const a = await createTestAgent({
      tier: "task",
      department: "sales",
      parentAgentId: sales.id,
      permittedTools: [],
      approvalActions: [],
    });
    const b = await createTestAgent({
      tier: "task",
      department: "sales",
      parentAgentId: a.id,
      permittedTools: [],
      approvalActions: [],
    });
    const reparent = (id: string, parentAgentId: string) =>
      db().update(aiAgents).set({ parentAgentId }).where(eq(aiAgents.id, id));
    await expectDbRefusal(reparent(a.id, a.id), "ai_agents_no_cycle");
    await expectDbRefusal(reparent(a.id, b.id), "ai_agents_no_cycle");
  });

  it("never lets a tool be both permitted and prohibited", async () => {
    await expectDbRefusal(
      insert({
        permittedTools: ["git.read", "git.merge"],
        prohibitedActions: ["git.merge"],
      }),
      "ai_agents_tools_not_prohibited",
    );
  });
});

describe("the task tree", () => {
  it("sets depth from the parent, to four levels", async () => {
    const root = await makeTask();
    const child = await makeTask({ parentTaskId: root.id });
    const grand = await makeTask({ parentTaskId: child.id });
    const great = await makeTask({ parentTaskId: grand.id });
    expect([root.depth, child.depth, grand.depth, great.depth]).toEqual([
      0, 1, 2, 3,
    ]);
    await expectDbRefusal(
      makeTask({ parentTaskId: great.id }),
      "ai_agent_tasks_depth_limit",
    );
  });

  it("does not let a task move to another parent", async () => {
    const a = await makeTask();
    const b = await makeTask();
    const child = await makeTask({ parentTaskId: a.id });
    await expectDbRefusal(
      db()
        .update(aiAgentTasks)
        .set({ parentTaskId: b.id })
        .where(eq(aiAgentTasks.id, child.id)),
      "ai_agent_tasks_parent_fixed",
    );
  });

  it("is not done while a subtask is open, and is once they are finished", async () => {
    const parent = await makeTask();
    const child = await makeTask({ parentTaskId: parent.id });
    await expectDbRefusal(
      finish(parent.id, "done"),
      "ai_agent_tasks_children_unfinished",
    );
    await finish(child.id, "cancelled");
    await finish(parent.id, "done");
    const [row] = await db()
      .select()
      .from(aiAgentTasks)
      .where(eq(aiAgentTasks.id, parent.id));
    expect(row.status).toBe("done");
  });

  it("keeps a finished task finished, and refuses a subtask under one", async () => {
    const t = await makeTask();
    await finish(t.id, "done");
    await expectDbRefusal(
      db()
        .update(aiAgentTasks)
        .set({ status: "running" })
        .where(eq(aiAgentTasks.id, t.id)),
      "ai_agent_tasks_finished_is_final",
    );
    await expectDbRefusal(
      makeTask({ parentTaskId: t.id }),
      "ai_agent_tasks_parent_open",
    );
  });

  it("has at most one creator, and survives its person being deleted", async () => {
    await expectDbRefusal(
      makeTask({ createdByAgentId: sales.id, createdByUserId: admin.userId }),
      "ai_agent_tasks_creator_exclusive",
    );
    const person = randomUUID();
    await db()
      .insert(users)
      .values({
        id: person,
        email: `org-${person}@example.test`,
        role: "admin",
        status: "active",
      });
    const t = await makeTask({ createdByUserId: person });
    await db().delete(users).where(eq(users.id, person));
    const [row] = await db()
      .select()
      .from(aiAgentTasks)
      .where(eq(aiAgentTasks.id, t.id));
    expect(row.createdByUserId).toBeNull();
    expect(row.createdByAgentId).toBeNull();
  });

  it("refuses contradictory state and oversized text", async () => {
    const t = await makeTask();
    const set = (values: Partial<typeof aiAgentTasks.$inferInsert>) =>
      db().update(aiAgentTasks).set(values).where(eq(aiAgentTasks.id, t.id));
    await expectDbRefusal(
      set({ status: "done", finishedAt: null }),
      "ai_agent_tasks_finished_iff_terminal",
    );
    await expectDbRefusal(
      set({ status: "running" }),
      "ai_agent_tasks_started_when_working",
    );
    await expectDbRefusal(
      set({ status: "failed", finishedAt: new Date() }),
      "ai_agent_tasks_failed_has_reason",
    );
    await expectDbRefusal(
      set({ priority: 6 }),
      "ai_agent_tasks_priority_range",
    );
    await expectDbRefusal(
      set({ plan: { not: "a list" } }),
      "ai_agent_tasks_plan_bounded",
    );
    await expectDbRefusal(
      set({ plan: Array.from({ length: 21 }, () => ({ step: "s" })) }),
      "ai_agent_tasks_plan_bounded",
    );
    await expectDbRefusal(
      set({ title: "x".repeat(161) }),
      "ai_agent_tasks_text_bounded",
    );
    await expectDbRefusal(
      makeTask({ reference: "nope" }),
      "ai_agent_tasks_reference_format",
    );
  });
});

describe("decisions are history, not reasoning", () => {
  async function decision(
    over: Partial<typeof aiAgentDecisions.$inferInsert> = {},
  ) {
    const t = await makeTask();
    const [row] = await db()
      .insert(aiAgentDecisions)
      .values({
        taskId: t.id,
        agentId: salesTask.id,
        kind: "decision",
        summary: "Chose the cheaper option.",
        chosen: "Option A",
        rationale: "It fits the budget.",
        ...over,
      })
      .returning();
    return row;
  }

  it("cannot be changed or deleted", async () => {
    const d = await decision();
    await expectDbRefusal(
      db()
        .update(aiAgentDecisions)
        .set({ rationale: "Rewritten." })
        .where(eq(aiAgentDecisions.id, d.id)),
      "ai_agent_decisions_append_only",
    );
    await expectDbRefusal(
      db().delete(aiAgentDecisions).where(eq(aiAgentDecisions.id, d.id)),
      "ai_agent_decisions_append_only",
    );
  });

  it("names a choice, and keeps summary, options and rationale short", async () => {
    await expectDbRefusal(
      decision({ chosen: null }),
      "ai_agent_decisions_decision_has_choice",
    );
    await decision({ kind: "plan", chosen: null });
    await expectDbRefusal(
      decision({ options: Array.from({ length: 6 }, () => ({ label: "x" })) }),
      "ai_agent_decisions_options_bounded",
    );
    await expectDbRefusal(
      decision({ rationale: "x".repeat(1501) }),
      "ai_agent_decisions_text_bounded",
    );
    await expectDbRefusal(
      decision({ summary: "" }),
      "ai_agent_decisions_text_bounded",
    );
  });
});

describe("a contact is sent only with the evidence", () => {
  const uuid = "123e4567-e89b-12d3-a456-426614174000";

  async function approval(status: "pending" | "approved" | "consumed") {
    const execution = randomUUID();
    await db().execute(
      sql`insert into ai_agent_executions (id, agent_id, task_description)
          values (${execution}, ${salesTask.id}, 'x')`,
    );
    const id = randomUUID();
    await db().execute(
      sql`insert into ai_agent_approvals
            (id, agent_id, execution_id, action_key, description, expires_at)
          values (${id}, ${salesTask.id}, ${execution}, 'message.send_customer',
                  'x', now() + interval '1 hour')`,
    );
    if (status === "approved" || status === "consumed") {
      await db().execute(
        sql`update ai_agent_approvals
            set status = 'approved', decided_at = now(),
                decided_by_user_id = ${admin.userId}
            where id = ${id}`,
      );
    }
    if (status === "consumed") {
      // Forward only: an approval is approved before it can be used.
      await db().execute(
        sql`update ai_agent_approvals
            set status = 'consumed', consumed_at = now()
            where id = ${id}`,
      );
    }
    return id;
  }

  async function contact(
    over: Partial<typeof aiAgentContacts.$inferInsert> = {},
  ) {
    const t = await makeTask();
    const [row] = await db()
      .insert(aiAgentContacts)
      .values({
        taskId: t.id,
        agentId: salesTask.id,
        channel: "email",
        recipientKind: "student",
        recipientRef: `user:${uuid}`,
        bodySummary: "Asks about the missing document.",
        ...over,
      })
      .returning();
    return row;
  }

  const move = (
    id: string,
    values: Partial<typeof aiAgentContacts.$inferInsert>,
  ) =>
    db().update(aiAgentContacts).set(values).where(eq(aiAgentContacts.id, id));

  it("takes an opaque reference, never an address or a number", async () => {
    for (const recipientRef of [
      "ali@example.com",
      "+966501234567",
      "0501234567",
    ]) {
      await expectDbRefusal(
        contact({ recipientRef }),
        "ai_agent_contacts_recipient_is_reference",
      );
    }
  });

  it("starts as a draft and cannot skip a step", async () => {
    await expectDbRefusal(
      contact({ status: "sent" }),
      "ai_agent_contacts_starts_drafted",
    );
    const c = await contact();
    await expectDbRefusal(
      move(c.id, { status: "approved" }),
      "ai_agent_contacts_transition",
    );
    await expectDbRefusal(
      move(c.id, { status: "awaiting_approval" }),
      "ai_agent_contacts_needs_approval",
    );
  });

  it("is not sent without a consumed approval of its own agent", async () => {
    const pending = await approval("pending");
    const c = await contact();
    await move(c.id, { status: "awaiting_approval", approvalId: pending });
    const approved = await approval("approved");
    await move(c.id, { status: "approved", approvalId: approved });
    // Approved is not consumed: the approval has not been used for this send.
    await expectDbRefusal(
      move(c.id, {
        status: "sent",
        sentAt: new Date(),
        provider: "resend",
        providerMessageId: "m-1",
      }),
      "ai_agent_contacts_send_needs_consumed_approval",
    );
  });

  it("is not sent without the provider, its message id and a time", async () => {
    const consumed = await approval("consumed");
    const c = await contact();
    await move(c.id, { status: "awaiting_approval", approvalId: consumed });
    await move(c.id, { status: "approved" });
    await expectDbRefusal(
      move(c.id, { status: "sent", sentAt: new Date() }),
      "ai_agent_contacts_sent_has_evidence",
    );
    await expectDbRefusal(
      move(c.id, { providerMessageId: "m-2" }),
      "ai_agent_contacts_message_id_only_when_sent",
    );
  });

  it("is sent with all of it, once, and then never changes", async () => {
    const consumed = await approval("consumed");
    const c = await contact();
    await move(c.id, { status: "awaiting_approval", approvalId: consumed });
    await move(c.id, { status: "approved" });
    const message = `m-${randomUUID()}`;
    await move(c.id, {
      status: "sent",
      sentAt: new Date(),
      provider: "resend",
      providerMessageId: message,
    });
    await expectDbRefusal(
      move(c.id, { status: "cancelled" }),
      "ai_agent_contacts_final_is_final",
    );
    // The same provider message cannot be claimed by a second contact.
    const consumed2 = await approval("consumed");
    const other = await contact();
    await move(other.id, {
      status: "awaiting_approval",
      approvalId: consumed2,
    });
    await move(other.id, { status: "approved" });
    await expectDbRefusal(
      move(other.id, {
        status: "sent",
        sentAt: new Date(),
        provider: "resend",
        providerMessageId: message,
      }),
      "ai_agent_contacts_provider_message_uidx",
    );
  });

  it("needs a reason to fail, and a cancelled draft stays cancelled", async () => {
    const consumed = await approval("consumed");
    const c = await contact();
    await move(c.id, { status: "awaiting_approval", approvalId: consumed });
    await move(c.id, { status: "approved" });
    await expectDbRefusal(
      move(c.id, { status: "failed" }),
      "ai_agent_contacts_failed_has_reason",
    );
    await move(c.id, { status: "failed", failureReason: "Provider refused." });
    const d = await contact();
    await move(d.id, { status: "cancelled" });
    await expectDbRefusal(
      move(d.id, { status: "drafted" }),
      "ai_agent_contacts_final_is_final",
    );
  });
});

describe("a code change is never on a protected branch", () => {
  const sha = (n: number) => n.toString(16).padStart(40, "a").slice(-40);
  let counter = 0x1000;
  const change = (
    over: Partial<typeof aiAgentCodeChanges.$inferInsert> = {},
  ) => {
    counter += 1;
    return db()
      .insert(aiAgentCodeChanges)
      .values({
        agentId: salesTask.id,
        kind: "commit",
        repo: "YazanAlshareef/bridgeknowledge",
        branch: "claude/agent-org-control-plane",
        sha: sha(counter),
        title: "Add the thing",
        ...over,
      })
      .returning();
  };

  it("refuses main and master however they are written", async () => {
    for (const branch of ["main", "MAIN", " master ", "refs/heads/main"]) {
      await expectDbRefusal(
        change({ branch }),
        "ai_agent_code_changes_not_protected_branch",
      );
    }
    await change({ branch: "claude/main-fix" });
  });

  it("needs the fields of its kind, and a real hash or number", async () => {
    await expectDbRefusal(
      change({ sha: null }),
      "ai_agent_code_changes_kind_fields",
    );
    await expectDbRefusal(
      change({ sha: "abc123" }),
      "ai_agent_code_changes_kind_fields",
    );
    await expectDbRefusal(
      change({ kind: "pull_request", sha: null, prNumber: null }),
      "ai_agent_code_changes_kind_fields",
    );
    await expectDbRefusal(
      change({ kind: "pull_request", sha: null, prNumber: 0 }),
      "ai_agent_code_changes_kind_fields",
    );
    await expectDbRefusal(
      change({ repo: "not a repo" }),
      "ai_agent_code_changes_repo_format",
    );
    await expectDbRefusal(
      change({ url: "http://example.test/x" }),
      "ai_agent_code_changes_url_https",
    );
  });

  it("calls a change verified only when it was read from GitHub, at a time", async () => {
    await expectDbRefusal(
      change({ source: "github" }),
      "ai_agent_code_changes_verified_iff_github",
    );
    await expectDbRefusal(
      change({ verifiedAt: new Date() }),
      "ai_agent_code_changes_verified_iff_github",
    );
    const [row] = await change();
    await db()
      .update(aiAgentCodeChanges)
      .set({ source: "github", verifiedAt: new Date(), ciStatus: "passing" })
      .where(eq(aiAgentCodeChanges.id, row.id));
    await expectDbRefusal(
      db()
        .update(aiAgentCodeChanges)
        .set({ source: "reported", verifiedAt: null })
        .where(eq(aiAgentCodeChanges.id, row.id)),
      "ai_agent_code_changes_verification_final",
    );
    await expectDbRefusal(
      db()
        .update(aiAgentCodeChanges)
        .set({ branch: "claude/another" })
        .where(eq(aiAgentCodeChanges.id, row.id)),
      "ai_agent_code_changes_identity_fixed",
    );
  });

  it("records one commit and one pull request once", async () => {
    const [first] = await change();
    await expectDbRefusal(
      change({ sha: first.sha }),
      "ai_agent_code_changes_commit_uidx",
    );
    const number = 90_000 + Math.floor(Math.random() * 9_000);
    await change({ kind: "pull_request", sha: null, prNumber: number });
    await expectDbRefusal(
      change({ kind: "pull_request", sha: null, prNumber: number }),
      "ai_agent_code_changes_pr_uidx",
    );
  });
});

describe("the shared event log carries organisation events", () => {
  it("accepts a task event with no execution, and still refuses an orphan", async () => {
    const t = await makeTask();
    await db().insert(aiAgentEvents).values({
      agentId: salesTask.id,
      orgTaskId: t.id,
      type: "org.task_created",
      summary: "Task created.",
    });
    await expectDbRefusal(
      db().insert(aiAgentEvents).values({
        agentId: salesTask.id,
        type: "org.task_created",
        summary: "Floating.",
      }),
      "ai_agent_events_task_has_execution",
    );
  });
});
