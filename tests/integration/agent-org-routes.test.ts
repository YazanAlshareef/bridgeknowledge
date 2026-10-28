import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { Actor } from "@/server/auth/context";
import { AgentRecordsService } from "@/server/services/agent-records.service";
import { AgentTaskService } from "@/server/services/agent-task.service";

import {
  anonymous,
  createAdmin,
  createTestAgent,
  purgeTestData,
  runtime,
  userActor,
  type TestAgent,
} from "./ai-agents-kit";

/**
 * The organisation layer over HTTP (D-0051): the route handlers, called as
 * Next would call them, with the signed-in person swapped by the test. The
 * point is the doors: who gets a body and who gets a refusal with none.
 */

let actor: Actor = anonymous;
vi.mock("@/lib/current-actor", () => ({ currentActor: async () => actor }));

type Handler = (request: Request, context?: unknown) => Promise<Response>;

const asRequest = (method: string, path: string, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function call(
  loader: () => Promise<Record<string, unknown>>,
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: unknown,
  params?: Record<string, string>,
) {
  const handler = (await loader())[method] as Handler;
  const response = await handler(asRequest(method, path, body), {
    params: Promise.resolve(params ?? {}),
  });
  return { status: response.status, body: await response.json() };
}

const routes = {
  org: () => import("@/app/api/v1/admin/agent-org/route"),
  placement: () => import("@/app/api/v1/admin/agents/[key]/placement/route"),
  prohibited: () =>
    import("@/app/api/v1/admin/agents/[key]/prohibited-actions/route"),
  tasks: () => import("@/app/api/v1/admin/agent-tasks/route"),
  task: () => import("@/app/api/v1/admin/agent-tasks/[id]/route"),
  reassign: () => import("@/app/api/v1/admin/agent-tasks/[id]/reassign/route"),
  cancel: () => import("@/app/api/v1/admin/agent-tasks/[id]/cancel/route"),
  decisions: () => import("@/app/api/v1/admin/agent-decisions/route"),
  contacts: () => import("@/app/api/v1/admin/agent-contacts/route"),
  contactCancel: () =>
    import("@/app/api/v1/admin/agent-contacts/[id]/cancel/route"),
  codeChanges: () => import("@/app/api/v1/admin/agent-code-changes/route"),
} as const;

let admin: Awaited<ReturnType<typeof createAdmin>>;
let lead: TestAgent;
let worker: TestAgent;
let other: TestAgent;

beforeAll(async () => {
  admin = await createAdmin();
  const exec = await createTestAgent({ tier: "executive", department: "ceo" });
  lead = await createTestAgent({
    tier: "lead",
    department: "engineering",
    parentAgentId: exec.id,
  });
  worker = await createTestAgent({
    tier: "task",
    department: "engineering",
    parentAgentId: lead.id,
    permittedTools: ["contact.draft", "code.report"],
  });
  other = await createTestAgent();
});
afterAll(purgeTestData);

describe("every organisation route refuses everyone but an administrator", () => {
  const id = randomUUID();
  const doors: [string, () => ReturnType<typeof call>][] = [
    ["GET agent-org", () => call(routes.org, "GET", "/x")],
    [
      "PUT placement",
      () =>
        call(
          routes.placement,
          "PUT",
          "/x",
          { tier: "task", department: "sales", parentKey: null },
          { key: "any" },
        ),
    ],
    [
      "PUT prohibited-actions",
      () =>
        call(
          routes.prohibited,
          "PUT",
          "/x",
          { prohibitedActions: [] },
          { key: "any" },
        ),
    ],
    ["GET agent-tasks", () => call(routes.tasks, "GET", "/x")],
    [
      "POST agent-tasks",
      () =>
        call(routes.tasks, "POST", "/x", { title: "x", assigneeKey: "any" }),
    ],
    [
      "GET agent-tasks/:id",
      () => call(routes.task, "GET", "/x", undefined, { id }),
    ],
    [
      "POST reassign",
      () => call(routes.reassign, "POST", "/x", { assigneeKey: "any" }, { id }),
    ],
    ["POST cancel", () => call(routes.cancel, "POST", "/x", undefined, { id })],
    ["GET agent-decisions", () => call(routes.decisions, "GET", "/x")],
    ["GET agent-contacts", () => call(routes.contacts, "GET", "/x")],
    [
      "POST contact cancel",
      () => call(routes.contactCancel, "POST", "/x", undefined, { id }),
    ],
    ["GET agent-code-changes", () => call(routes.codeChanges, "GET", "/x")],
  ];

  const visitors: [string, Actor, number][] = [
    ["an anonymous visitor", anonymous, 401],
    ["a parent", userActor("parent"), 403],
    ["a student", userActor("student"), 403],
    ["a school", userActor("school"), 403],
    ["a human advisor (agent role)", userActor("agent"), 403],
  ];

  for (const [who, visitor, status] of visitors) {
    it(`gives ${who} a ${status} and no data from any of them`, async () => {
      actor = visitor;
      for (const [name, door] of doors) {
        const result = await door();
        expect(result.status, name).toBe(status);
        expect(result.body, name).not.toHaveProperty("data");
        expect(result.body.error.code, name).toBe(
          status === 401 ? "unauthenticated" : "forbidden",
        );
      }
    });
  }
});

describe("an administrator", () => {
  it("creates a task over HTTP, finds it, and reads its full record", async () => {
    actor = admin.actor;
    const created = await call(routes.tasks, "POST", "/x", {
      title: "Ship the enquiry follow-up",
      assigneeKey: worker.key,
      priority: 2,
    });
    expect(created.status).toBe(201);
    const task = created.body.data;
    expect(task.reference).toMatch(/^TSK-[A-Z0-9]{8}$/);

    const list = await call(
      routes.tasks,
      "GET",
      `/x?assignee=${worker.key}&status=queued&roots=true`,
    );
    expect(list.status).toBe(200);
    expect(list.body.data.map((t: { id: string }) => t.id)).toContain(task.id);

    // The runtime records what the agent did; the detail route shows it all.
    const records = new AgentRecordsService();
    await records.recordDecision(runtime, {
      agentKey: worker.key,
      taskId: task.id,
      kind: "plan",
      summary: "Start with the branch",
    });
    await records.reportCodeChange(runtime, {
      agentKey: worker.key,
      taskId: task.id,
      kind: "pull_request",
      repo: "YazanAlshareef/bridgeknowledge",
      branch: "feature/follow-up",
      prNumber: 9_000_001,
      title: "Follow-up",
    });
    const detail = await call(routes.task, "GET", "/x", undefined, {
      id: task.id,
    });
    expect(detail.status).toBe(200);
    expect(Object.keys(detail.body.data).sort()).toEqual([
      "codeChanges",
      "contacts",
      "decisions",
      "events",
      "subtasks",
      "task",
    ]);
    expect(detail.body.data.decisions).toHaveLength(1);
    expect(detail.body.data.codeChanges[0]).toMatchObject({
      source: "reported",
      verifiedAt: null,
    });
    expect(
      detail.body.data.events.map((e: { type: string }) => e.type),
    ).toEqual([
      "org.task_created",
      "org.decision_recorded",
      "org.code_change_recorded",
    ]);

    const moved = await call(
      routes.reassign,
      "POST",
      "/x",
      { assigneeKey: other.key },
      { id: task.id },
    );
    expect(moved.status).toBe(200);
    expect(moved.body.data.assignee.key).toBe(other.key);

    const cancelled = await call(routes.cancel, "POST", "/x", undefined, {
      id: task.id,
    });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe("cancelled");
    const again = await call(routes.cancel, "POST", "/x", undefined, {
      id: task.id,
    });
    expect(again.status).toBe(409);
  });

  it("is refused an unknown filter, an oversized limit and a bad id, in plain words", async () => {
    actor = admin.actor;
    for (const path of [
      "/x?surprise=1",
      "/x?limit=9999",
      "/x?status=sleeping",
      "/x?department=wizardry",
      "/x?assignee=a&assignee=b",
    ]) {
      const result = await call(routes.tasks, "GET", path);
      expect(result.status, path).toBe(422);
      expect(JSON.stringify(result.body)).not.toMatch(/select |ai_agent_/i);
    }
    const bad = await call(routes.task, "GET", "/x", undefined, {
      id: "not-a-uuid",
    });
    expect(bad.status).toBe(404);
    const missing = await call(routes.task, "GET", "/x", undefined, {
      id: randomUUID(),
    });
    expect(missing.status).toBe(404);
    const noBody = await call(routes.tasks, "POST", "/x", { title: "" });
    expect(noBody.status).toBe(422);
  });

  it("reads the organisation, places an agent and refuses an impossible placement", async () => {
    actor = admin.actor;
    const org = await call(routes.org, "GET", "/x");
    expect(org.status).toBe(200);
    expect(org.body.data.agents.length).toBeGreaterThan(0);
    expect(
      org.body.data.chart.departments.map(
        (d: { department: string }) => d.department,
      ),
    ).toHaveLength(6);

    const placed = await call(
      routes.placement,
      "PUT",
      "/x",
      { tier: "task", department: "engineering", parentKey: lead.key },
      { key: other.key },
    );
    expect(placed.status).toBe(200);

    const bad = await call(
      routes.placement,
      "PUT",
      "/x",
      { tier: "task", department: "sales", parentKey: lead.key },
      { key: other.key },
    );
    expect(bad.status).toBe(422);

    const prohibited = await call(
      routes.prohibited,
      "PUT",
      "/x",
      { prohibitedActions: ["git.merge", "deploy.production"] },
      { key: worker.key },
    );
    expect(prohibited.status).toBe(200);
    expect(prohibited.body.data.prohibitedActions).toEqual([
      "git.merge",
      "deploy.production",
    ]);
  });

  it("lists decisions, contacts and code changes, and cannot withdraw a contact that is not there", async () => {
    actor = admin.actor;
    for (const route of [
      routes.decisions,
      routes.contacts,
      routes.codeChanges,
    ]) {
      const result = await call(route, "GET", `/x?agent=${worker.key}`);
      expect(result.status).toBe(200);
      expect(Array.isArray(result.body.data)).toBe(true);
    }
    const missing = await call(routes.contactCancel, "POST", "/x", undefined, {
      id: randomUUID(),
    });
    expect(missing.status).toBe(404);
  });

  it("only ever shows a draft as not sent", async () => {
    actor = admin.actor;
    const task = await new AgentTaskService().create(admin.actor, {
      title: "Reply to the parent",
      assigneeKey: worker.key,
    });
    const draft = await new AgentRecordsService().draftContact(runtime, {
      agentKey: worker.key,
      taskId: task.id,
      channel: "email",
      recipientKind: "parent",
      recipientRef: `user:${randomUUID()}`,
      bodySummary: "Asks for the intake month.",
    });
    const result = await call(routes.contacts, "GET", `/x?task=${task.id}`);
    expect(result.body.data).toHaveLength(1);
    expect(result.body.data[0]).toMatchObject({
      id: draft.id,
      status: "drafted",
      display: "not_sent",
      providerMessageId: null,
    });
    const withdrawn = await call(
      routes.contactCancel,
      "POST",
      "/x",
      undefined,
      { id: draft.id },
    );
    expect(withdrawn.body.data).toMatchObject({
      status: "cancelled",
      display: "not_sent",
    });
  });
});
