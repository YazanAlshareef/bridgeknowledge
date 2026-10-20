import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import {
  knowledgeArticles,
  knowledgeArticleVersions,
} from "@/server/db/schema";
import { KnowledgeService } from "@/server/services/knowledge.service";

import {
  anonymous,
  chainText,
  createAdmin,
  purgeTestData,
  runtime,
  userActor,
} from "./ai-agents-kit";

const kb = new KnowledgeService();
let admin: Awaited<ReturnType<typeof createAdmin>>;
const made: string[] = [];
const tag = `kb${Date.now().toString(36)}`;

const draft = (over: Record<string, unknown> = {}) => ({
  key: `${tag}-${made.length}`,
  kind: "faq",
  titleEn: "Withdrawing an application",
  bodyEn: "Open the application, choose Withdraw and confirm.",
  sourceNote: "Applications procedure, 2026",
  ownerName: "Admissions team",
  ...over,
});

async function make(over: Record<string, unknown> = {}) {
  const row = await kb.create(admin.actor, draft(over));
  made.push(row.id);
  return row;
}

beforeAll(async () => {
  admin = await createAdmin();
});
afterAll(async () => {
  if (made.length) {
    await db()
      .delete(knowledgeArticles)
      .where(inArray(knowledgeArticles.id, made));
  }
  await purgeTestData();
});

describe("writing and verifying", () => {
  it("starts as an internal draft nobody can search", async () => {
    const a = await make();
    expect(a).toMatchObject({
      status: "draft",
      audience: "internal",
      origin: "human",
      version: 1,
    });
    expect(await kb.search("withdrawing application")).toEqual([]);
  });

  it("is verified by a person, who is recorded, and is then searchable only if public", async () => {
    const internal = await make({ titleEn: `${tag} zebra procedure` });
    await kb.verify(admin.actor, internal.id);
    expect(await kb.search(`${tag} zebra procedure`)).toEqual([]);

    const pub = await make({
      titleEn: `${tag} giraffe policy`,
      audience: "public",
    });
    const verified = await kb.verify(admin.actor, pub.id);
    expect(verified).toMatchObject({
      status: "verified",
      verifiedByUserId: admin.userId,
    });
    expect(verified.verifiedAt).toBeInstanceOf(Date);
    const hits = await kb.search(`${tag} giraffe policy`);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      key: pub.key,
      ownerName: "Admissions team",
      sourceNote: "Applications procedure, 2026",
    });
  });

  it("refuses to verify an article that says where it comes from nowhere", async () => {
    const a = await make({ sourceNote: undefined });
    await expect(kb.verify(admin.actor, a.id)).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("editing a verified article's text makes it a draft again and keeps the old text", async () => {
    const a = await make({ audience: "public", titleEn: `${tag} okapi rule` });
    await kb.verify(admin.actor, a.id);
    const edited = await kb.update(admin.actor, a.id, {
      bodyEn: "A different claim entirely.",
    });
    expect(edited).toMatchObject({
      status: "draft",
      verifiedAt: null,
      verifiedByUserId: null,
      version: 2,
    });
    expect(await kb.search(`${tag} okapi rule`)).toEqual([]);

    const { versions } = await kb.get(admin.actor, a.id);
    expect(versions.map((v) => v.version)).toEqual([2, 1]);
    expect(versions[1].bodyEn).toBe(
      "Open the application, choose Withdraw and confirm.",
    );
  });

  it("editing only the owner keeps a verified article verified", async () => {
    const a = await make({ audience: "public" });
    await kb.verify(admin.actor, a.id);
    const edited = await kb.update(admin.actor, a.id, {
      ownerName: "Support team",
    });
    expect(edited).toMatchObject({
      status: "verified",
      version: 1,
      ownerName: "Support team",
    });
  });

  it("widening the audience or changing the source also takes verification away", async () => {
    const a = await make({
      audience: "internal",
      titleEn: `${tag} quagga rule`,
    });
    await kb.verify(admin.actor, a.id);
    const widened = await kb.update(admin.actor, a.id, { audience: "public" });
    expect(widened).toMatchObject({
      status: "draft",
      verifiedAt: null,
      version: 1,
    });
    expect(await kb.search(`${tag} quagga rule`)).toEqual([]);

    const b = await make({ audience: "public", titleEn: `${tag} gnu rule` });
    await kb.verify(admin.actor, b.id);
    const resourced = await kb.update(admin.actor, b.id, {
      sourceNote: "A different procedure",
    });
    expect(resourced.status).toBe("draft");
  });

  it("verifying twice would overwrite the verifier, so it is refused", async () => {
    const a = await make();
    await kb.verify(admin.actor, a.id);
    await expect(kb.verify(admin.actor, a.id)).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("removing both sources from a verified article makes it a draft instead of crashing", async () => {
    const a = await make();
    await kb.verify(admin.actor, a.id);
    const out = await kb.update(admin.actor, a.id, {
      sourceNote: null,
      sourceUrl: null,
    });
    expect(out.status).toBe("draft");
  });

  it("a retired article disappears from search and cannot be edited or verified", async () => {
    const a = await make({ audience: "public", titleEn: `${tag} tapir note` });
    await kb.verify(admin.actor, a.id);
    await kb.retire(admin.actor, a.id);
    expect(await kb.search(`${tag} tapir note`)).toEqual([]);
    await expect(
      kb.update(admin.actor, a.id, { ownerName: "x" }),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(kb.verify(admin.actor, a.id)).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("rejects a duplicate key and bad input", async () => {
    const a = await make();
    await expect(
      kb.create(admin.actor, draft({ key: a.key })),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      kb.create(admin.actor, draft({ key: "Bad Key" })),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      kb.create(admin.actor, draft({ sourceUrl: "javascript:alert(1)" })),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      kb.create(admin.actor, { ...draft(), extra: 1 }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });
});

describe("AI suggestions stay apart from the record", () => {
  it("an agent can only write an internal draft marked as AI-written", async () => {
    const s = await kb.suggest(runtime, draft({ audience: "public" }));
    made.push(s.id);
    expect(s).toMatchObject({
      origin: "ai_suggestion",
      status: "draft",
      audience: "internal",
      createdByUserId: null,
    });
  });

  it("a person may verify it after reading it; the origin stays on the record", async () => {
    const s = await kb.suggest(runtime, draft());
    made.push(s.id);
    const v = await kb.verify(admin.actor, s.id);
    expect(v).toMatchObject({ status: "verified", origin: "ai_suggestion" });
  });

  it("the database refuses a verified article with no person, and an origin change", async () => {
    const s = await kb.suggest(runtime, draft());
    made.push(s.id);
    const noPerson = await db()
      .update(knowledgeArticles)
      .set({ status: "verified", verifiedAt: new Date() })
      .where(eq(knowledgeArticles.id, s.id))
      .then(
        () => "allowed",
        (e: unknown) => chainText(e),
      );
    expect(noPerson).toMatch(/knowledge_verified_has_provenance/);

    const origin = await db()
      .update(knowledgeArticles)
      .set({ origin: "human" })
      .where(eq(knowledgeArticles.id, s.id))
      .then(
        () => "allowed",
        (e: unknown) => chainText(e),
      );
    expect(origin).toMatch(/origin cannot be changed/);
  });

  it("version history cannot be edited", async () => {
    const a = await make();
    const outcome = await db()
      .update(knowledgeArticleVersions)
      .set({ bodyEn: "rewritten" })
      .where(eq(knowledgeArticleVersions.articleId, a.id))
      .then(
        () => "allowed",
        (e: unknown) => chainText(e),
      );
    expect(outcome).toMatch(/history/);
  });
});

describe("who may do what", () => {
  it("administrators write; everyone else is refused", async () => {
    const a = await make();
    for (const actor of [anonymous, userActor("student"), runtime]) {
      await expect(kb.list(actor)).rejects.toBeDefined();
      await expect(kb.verify(actor, a.id)).rejects.toBeDefined();
      await expect(kb.create(actor, draft())).rejects.toBeDefined();
    }
    await expect(kb.suggest(admin.actor, draft())).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      kb.suggest(userActor("student"), draft()),
    ).rejects.toBeDefined();
  });

  it("lists with filters", async () => {
    const a = await make({ titleEn: `${tag} unique-title-xyz` });
    const found = await kb.list(admin.actor, { q: "unique-title-xyz" });
    expect(found.map((r) => r.id)).toContain(a.id);
    expect(
      (
        await kb.list(admin.actor, {
          status: "verified",
          q: "unique-title-xyz",
        })
      ).length,
    ).toBe(0);
  });
});
