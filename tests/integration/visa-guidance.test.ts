import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  aiAgentExecutions,
  aiAgentFindings,
  knowledgeArticles,
} from "@/server/db/schema";
import {
  VISA_NOTICE,
  VISA_NOTICE_NO_SOURCE,
} from "@/server/domain/visa-guidance";
import { reviewVisaKnowledge } from "@/server/jobs/handlers";
import type { JobContext } from "@/server/jobs/types";
import { KnowledgeService } from "@/server/services/knowledge.service";
import { VisaGuidanceService } from "@/server/services/visa-guidance.service";

import {
  anonymous,
  createAdmin,
  expectAppError as expectAppErrorWith,
  purgeExecutions,
  purgeTestData,
  runtime,
} from "./ai-agents-kit";

/**
 * Visa Guidance (D-0049) against a real Postgres. The agent answers only from
 * verified, public, sourced `visa-` articles; says so when there are none;
 * hands refusals and legal questions to a person; and always carries the
 * "general information" notice.
 */

const expectAppError = (
  work: PromiseLike<unknown>,
  code: Parameters<typeof expectAppErrorWith>[1],
) => expectAppErrorWith(async () => work, code);

const visa = new VisaGuidanceService();
const kb = new KnowledgeService();
const tag = `vg${Date.now().toString(36)}`;
const made: string[] = [];
const articles: string[] = [];
let admin: Awaited<ReturnType<typeof createAdmin>>;

async function ask(actor: Actor, body: Record<string, unknown>) {
  const result = await visa.answer(actor, body);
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
    ownerName: "Visa team",
    audience: "public",
    ...over,
  });
  articles.push(a.id);
  if (verify) await kb.verify(admin.actor, a.id);
  return a;
}

const SOURCE = "https://example.test/official/student-visa";

beforeAll(async () => {
  admin = await createAdmin();
  await article({
    key: `visa-${tag}-funds`,
    titleEn: `${tag}okapi funds evidence`,
    titleAr: `${tag}okapi إثبات المبلغ`,
    bodyEn: `The official page lists the funds a student shows. ${tag}okapi`,
    bodyAr: `تذكر الصفحة الرسمية المبلغ الذي يظهره الطالب. ${tag}okapi`,
    sourceUrl: SOURCE,
  });
  // Each of these matches the question below and must still never be returned.
  await article({
    key: `${tag}-not-visa-key`,
    titleEn: `${tag}tapir funds evidence`,
    bodyEn: `${tag}tapir`,
    sourceUrl: SOURCE,
  });
  await article({
    key: `visa-${tag}-nosource`,
    titleEn: `${tag}lemur funds evidence`,
    bodyEn: `${tag}lemur`,
  });
  await article(
    {
      key: `visa-${tag}-draft`,
      titleEn: `${tag}ibex funds evidence`,
      bodyEn: `${tag}ibex`,
      sourceUrl: SOURCE,
    },
    false,
  );
  await article({
    key: `visa-${tag}-internal`,
    titleEn: `${tag}yak funds evidence`,
    bodyEn: `${tag}yak`,
    sourceUrl: SOURCE,
    audience: "internal",
  });
});

afterAll(async () => {
  await purgeExecutions(made);
  await db()
    .delete(aiAgentFindings)
    .where(eq(aiAgentFindings.kind, "visa-knowledge"));
  await db()
    .delete(knowledgeArticles)
    .where(inArray(knowledgeArticles.id, articles));
  await purgeTestData();
});

describe("answering", () => {
  it("quotes a verified, public, sourced visa article with its source and the notice", async () => {
    const r = await ask(anonymous, {
      question: `What ${tag}okapi funds evidence does a student show?`,
    });
    expect(r.outcome).toBe("answered");
    expect(r.articles).toHaveLength(1);
    expect(r.articles[0]).toMatchObject({
      key: `visa-${tag}-funds`,
      sourceUrl: SOURCE,
    });
    expect(r.articles[0]).not.toHaveProperty("ownerName");
    expect(r.notice).toBe(VISA_NOTICE.en);
    expect(r.reasons).toEqual([]);
  });

  it("answers in Arabic from the Arabic text when there is some", async () => {
    const r = await ask(anonymous, {
      question: `${tag}okapi إثبات المبلغ`,
      locale: "ar",
    });
    expect(r.outcome).toBe("answered");
    expect(r.articles[0].title).toBe(`${tag}okapi إثبات المبلغ`);
    expect(r.articles[0].excerpt).toContain("الصفحة الرسمية");
    expect(r.notice).toBe(VISA_NOTICE.ar);
  });

  it("says there is no verified source, rather than guessing, when nothing matches", async () => {
    const r = await ask(anonymous, {
      question: `How long is the ${tag}narwhal processing time?`,
    });
    expect(r.outcome).toBe("no_source");
    expect(r.articles).toEqual([]);
    expect(r.notice).toBe(VISA_NOTICE_NO_SOURCE.en);
    expect(r.notice).not.toMatch(/linked below/i);
  });

  it("never returns an article without the visa- key, a source page, verification or a public audience", async () => {
    // Control: the general search does find the two that are only missing the
    // visa key or the source page, so it is the visa rules that exclude them.
    expect(await kb.search(`${tag}tapir`)).toHaveLength(1);
    expect(await kb.search(`${tag}lemur`)).toHaveLength(1);
    for (const animal of ["tapir", "lemur", "ibex", "yak"]) {
      const r = await ask(anonymous, { question: `${tag}${animal}` });
      expect(r.articles, animal).toEqual([]);
      expect(r.outcome, animal).toBe("no_source");
    }
  });

  it("hands a refusal or a legal question to a person and shows no article, even when one matches", async () => {
    for (const question of [
      `My student visa was refused. ${tag}okapi funds evidence?`,
      `Do I need a lawyer for ${tag}okapi funds evidence?`,
      `${tag}okapi funds evidence بعد رفض التأشيرة`,
    ]) {
      const r = await ask(anonymous, { question });
      expect(r.outcome, question).toBe("needs_person");
      expect(r.articles, question).toEqual([]);
      expect(r.reasons.length, question).toBeGreaterThan(0);
      expect(r.notice).toBe(VISA_NOTICE_NO_SOURCE.en);
    }
  });
});

describe("what is recorded", () => {
  it("keeps the question's length and flags but not its words", async () => {
    const question = `Please confirm the ${tag}okapi funds evidence rules`;
    const r = await ask(anonymous, { question });
    const [row] = await db()
      .select()
      .from(aiAgentExecutions)
      .where(eq(aiAgentExecutions.id, r.executionId!));
    expect(row.status).toBe("succeeded");
    const stored = JSON.stringify(row);
    expect(stored).toContain(`question length ${question.length}`);
    expect(stored).not.toContain(tag);
  });
});

describe("the daily knowledge check", () => {
  const run = (now: Date) =>
    reviewVisaKnowledge.run({
      job: {} as JobContext["job"],
      actor: runtime,
      now,
      signal: new AbortController().signal,
    });
  const finding = async (dedupeKey: string) =>
    (
      await db()
        .select()
        .from(aiAgentFindings)
        .where(eq(aiAgentFindings.dedupeKey, dedupeKey))
    )[0];

  it("flags guidance not re-verified for over 180 days, and clears the flag when it is fresh", async () => {
    const later = new Date(Date.now() + 200 * 86_400_000);
    await run(later);
    const stale = await finding("visa:stale");
    expect(stale).toMatchObject({
      agentKey: "visa",
      kind: "visa-knowledge",
      status: "open",
    });
    expect(JSON.stringify(stale.evidence)).toContain(`visa-${tag}-funds`);
    await run(new Date());
    expect((await finding("visa:stale")).status).toBe("resolved");
  });

  it("flags that no sourced guidance exists, and clears the flag when some does", async () => {
    // Take away the one verified, sourced article this suite made.
    await kb.retire(admin.actor, articles[0]);
    const summary = await run(new Date());
    expect(summary.summary).toContain("0 verified visa article(s)");
    expect(await finding("visa:no-guidance")).toMatchObject({
      status: "open",
      severity: "medium",
    });

    await article({
      key: `visa-${tag}-again`,
      titleEn: `${tag}again`,
      bodyEn: `${tag}again`,
      sourceUrl: SOURCE,
    });
    await run(new Date());
    expect((await finding("visa:no-guidance")).status).toBe("resolved");
  });
});

describe("input", () => {
  it("rejects a too-short question, an unknown field and an unknown language", async () => {
    await expectAppError(
      ask(anonymous, { question: "hi" }),
      "validation_failed",
    );
    await expectAppError(
      ask(anonymous, { question: "a real question", sneaky: true }),
      "validation_failed",
    );
    await expectAppError(
      ask(anonymous, { question: "a real question", locale: "fr" }),
      "validation_failed",
    );
  });
});
