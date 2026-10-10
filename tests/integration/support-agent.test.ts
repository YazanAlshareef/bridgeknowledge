import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  aiAgentEvents,
  aiAgentExecutions,
  applications,
  courses,
  knowledgeArticles,
  users,
} from "@/server/db/schema";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";
import { ApplicationService } from "@/server/services/application.service";
import { KnowledgeService } from "@/server/services/knowledge.service";
import { SupportAgentService } from "@/server/services/support-agent.service";

import {
  anonymous,
  createAdmin,
  purgeExecutions,
  purgeTestData,
} from "./ai-agents-kit";

const support = new SupportAgentService();
const kb = new KnowledgeService();
const registry = new AiAgentRegistryService();
const apps = new ApplicationService();
const ids = { alice: randomUUID(), bob: randomUUID() };
const student = (userId: string): Actor => ({
  kind: "user",
  userId,
  role: "student",
  schoolIds: [],
  guardedStudentIds: [],
});
const alice = student(ids.alice);
const bob = student(ids.bob);
const tag = `sp${Date.now().toString(36)}`;
const made: string[] = [];
const articles: string[] = [];
let admin: Awaited<ReturnType<typeof createAdmin>>;
let aliceApp: { id: string; reference: string; schoolName: string };

async function ask(actor: Actor, body: Record<string, unknown>) {
  const result = await support.answer(actor, body);
  if (result.executionId) made.push(result.executionId);
  return result;
}

async function article(over: Record<string, unknown>, verify = true) {
  const a = await kb.create(admin.actor, {
    key: `${tag}-${articles.length}`,
    kind: "faq",
    titleEn: "x",
    bodyEn: "x",
    sourceNote: "Test procedure",
    ownerName: "Support team",
    ...over,
  });
  articles.push(a.id);
  if (verify) await kb.verify(admin.actor, a.id);
  return a;
}

beforeAll(async () => {
  admin = await createAdmin();
  await db()
    .insert(users)
    .values(
      Object.entries(ids).map(([name, id]) => ({
        id,
        email: `${name}-${id}@example.test`,
        role: "student" as const,
        status: "active" as const,
      })),
    );
  const [course] = await db()
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.status, "published"))
    .limit(1);
  const created = await apps.create(alice, {
    courseId: course.id,
    durationWeeks: 4,
  });
  const detail = await apps.getById(alice, created.id);
  aliceApp = {
    id: created.id,
    reference: detail.reference,
    schoolName: detail.school.name,
  };
  await article({
    titleEn: `${tag}quokka withdrawal`,
    bodyEn: `To withdraw, open the application and choose Withdraw. ${tag}`,
    audience: "public",
  });
  await article({
    titleEn: `${tag}wombat staff procedure`,
    bodyEn: "Internal only.",
    audience: "internal",
  });
  await article(
    {
      titleEn: `${tag}dingo draft policy`,
      bodyEn: "Not verified yet.",
      audience: "public",
    },
    false,
  );
});

afterAll(async () => {
  await purgeExecutions(made);
  await db()
    .delete(knowledgeArticles)
    .where(inArray(knowledgeArticles.id, articles));
  await db()
    .delete(applications)
    .where(eq(applications.studentUserId, ids.alice));
  await db()
    .delete(users)
    .where(inArray(users.id, Object.values(ids)));
  await purgeTestData();
});

describe("answering from verified knowledge", () => {
  it("quotes a verified public article with its source, and records the run", async () => {
    const r = await ask(anonymous, {
      question: `How do I ${tag}quokka withdrawal?`,
    });
    expect(r.outcome).toBe("answered");
    expect(r.articles).toHaveLength(1);
    expect(r.articles[0]).toMatchObject({ sourceNote: "Test procedure" });
    expect(r.articles[0]).not.toHaveProperty("ownerName");
    expect(r.canSendToTeam).toBe(false);
    const events = await db()
      .select({ type: aiAgentEvents.type, tool: aiAgentEvents.toolKey })
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.executionId, r.executionId!));
    expect(events.map((e) => e.tool ?? e.type)).toEqual(
      expect.arrayContaining(["knowledge.search", "task.succeeded"]),
    );
  });

  it("never quotes an internal or an unverified article", async () => {
    for (const q of [
      `${tag}wombat staff procedure`,
      `${tag}dingo draft policy`,
    ]) {
      const r = await ask(anonymous, { question: q });
      expect(r.articles).toEqual([]);
      expect(r.outcome).toBe("needs_person");
    }
  });

  it("says it cannot answer and offers a person, instead of guessing", async () => {
    const r = await ask(alice, {
      question: "What is the meaning of everything under heaven?",
    });
    expect(r).toMatchObject({
      outcome: "needs_person",
      articles: [],
      application: null,
      canSendToTeam: true,
    });
  });

  it("does not keep the question text in the record", async () => {
    const r = await ask(alice, {
      question: `secret-marker-${tag} my phone is +966501234567 ${tag}quokka withdrawal`,
    });
    const [exec] = await db()
      .select()
      .from(aiAgentExecutions)
      .where(eq(aiAgentExecutions.id, r.executionId!));
    const events = await db()
      .select()
      .from(aiAgentEvents)
      .where(eq(aiAgentEvents.executionId, r.executionId!));
    const dump = JSON.stringify([exec, events]);
    expect(dump).not.toContain("secret-marker");
    expect(dump).not.toContain("966501234567");
  });

  it("flags topics that need a person even when an article matches", async () => {
    const r = await ask(alice, {
      question: `I want a refund and a visa. ${tag}quokka withdrawal`,
    });
    expect(r.humanReview).toEqual(expect.arrayContaining(["refund", "visa"]));
    expect(r.outcome).toBe("needs_person");
    expect(r.articles.length).toBe(1);
  });
});

describe("application status and customer isolation", () => {
  it("shows a person their own application's status, and only that", async () => {
    const r = await ask(alice, {
      question: "Where is my application up to?",
      applicationId: aliceApp.id,
    });
    expect(r.outcome).toBe("answered");
    expect(r.application).toEqual({
      reference: aliceApp.reference,
      status: "draft",
      currentStage: expect.any(String),
      schoolName: aliceApp.schoolName,
      courseName: expect.any(String),
    });
    expect(Object.keys(r.application!).sort()).toEqual([
      "courseName",
      "currentStage",
      "reference",
      "schoolName",
      "status",
    ]);
  });

  it("answers another customer exactly as if the application did not exist", async () => {
    const other = await ask(bob, {
      question: "Where is my application up to?",
      applicationId: aliceApp.id,
    });
    const missing = await ask(bob, {
      question: "Where is my application up to?",
      applicationId: randomUUID(),
    });
    for (const r of [other, missing]) {
      expect(r.application).toBeNull();
      expect(r.applicationNote).toBe("not_found");
      expect(r.outcome).toBe("needs_person");
    }
    expect(JSON.stringify(other)).not.toContain(aliceApp.reference);
    expect(JSON.stringify(other)).not.toContain(aliceApp.schoolName);
    expect({ ...other, executionId: null }).toEqual({
      ...missing,
      executionId: null,
    });
  });

  it("asks an anonymous visitor to sign in rather than reading anything", async () => {
    const r = await ask(anonymous, {
      question: "Where is my application?",
      applicationId: aliceApp.id,
    });
    expect(r).toMatchObject({
      application: null,
      applicationNote: "sign_in_required",
      outcome: "needs_person",
    });
  });
});

describe("input and controls", () => {
  it("validates input", async () => {
    await expect(
      support.answer(anonymous, { question: "hi" }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      support.answer(anonymous, { question: "x".repeat(1001) }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      support.answer(anonymous, {
        question: "a valid question",
        applicationId: "nope",
      }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      support.answer(anonymous, { question: "a valid question", surprise: 1 }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("takes no new questions while paused, and says so", async () => {
    await registry.control(admin.actor, "omnichannel-support", {
      action: "pause",
    });
    try {
      const r = await support.answer(anonymous, {
        question: "How do I withdraw?",
      });
      expect(r).toMatchObject({
        outcome: "unavailable",
        unavailableReason: "paused",
        executionId: null,
      });
    } finally {
      await registry.control(admin.actor, "omnichannel-support", {
        action: "resume",
      });
    }
  });

  it("shows up as connected, website text only, with no way to send anything", async () => {
    const detail = await registry.get(admin.actor, "omnichannel-support");
    expect(detail.implementationStatus).toBe("connected");
    expect(detail.runtimeLabel).toMatch(/website text only/);
    expect(detail.permittedTools).toEqual([
      "knowledge.search",
      "application.read",
    ]);
  });
});
