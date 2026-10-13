import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";

import {
  requireAgentAdmin,
  requireAgentRuntime,
} from "@/server/auth/ai-agent-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  knowledgeArticles,
  knowledgeArticleVersions,
} from "@/server/db/schema";
import {
  CONFIDENT_SCORE,
  KNOWLEDGE_AUDIENCES,
  KNOWLEDGE_KINDS,
  KNOWLEDGE_LIMITS as L,
  KNOWLEDGE_STATUSES,
  excerpt,
  scoreArticle,
  searchTerms,
} from "@/server/domain/knowledge";
import { conflict, notFound } from "@/server/errors";

import { assertUuid, escapeLike, parseOrFail } from "./ai-agent-shared";

/**
 * The knowledge base (D-0038). Administrators write and verify; the platform's
 * own agents may only SUGGEST (a draft marked `ai_suggestion`); a customer-facing
 * agent searches verified, public articles and nothing else.
 */

const text = (max: number) => z.string().trim().min(1).max(max);
const url = z
  .string()
  .trim()
  .max(L.source)
  .regex(/^https?:\/\/[^\s]+$/, "Use a full http(s) address.");

const fields = {
  kind: z.enum(KNOWLEDGE_KINDS),
  audience: z.enum(KNOWLEDGE_AUDIENCES),
  titleEn: text(L.title),
  titleAr: text(L.title).nullish(),
  bodyEn: text(L.body),
  bodyAr: text(L.body).nullish(),
  sourceUrl: url.nullish(),
  sourceNote: text(L.source).nullish(),
  ownerName: text(L.owner),
  reviewDueAt: z.iso.datetime().nullish(),
};

const createSchema = z
  .object({
    key: text(L.key).regex(
      /^[a-z0-9]+(-[a-z0-9]+)*$/,
      "Use a slug like how-to-withdraw.",
    ),
    ...fields,
    // Safe by default: nothing is shown to customers until someone says so.
    audience: z.enum(KNOWLEDGE_AUDIENCES).default("internal"),
  })
  .strict();

const updateSchema = z
  .object(fields)
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field.");

const listSchema = z
  .object({
    status: z.enum(KNOWLEDGE_STATUSES).optional(),
    q: text(100).optional(),
  })
  .strict();

export type KnowledgeArticle = typeof knowledgeArticles.$inferSelect;

export interface KnowledgeMatch {
  key: string;
  title: string;
  excerpt: string;
  score: number;
  verifiedAt: Date;
  sourceUrl: string | null;
  sourceNote: string | null;
  ownerName: string;
}

const TEXT_FIELDS = ["titleEn", "titleAr", "bodyEn", "bodyAr"] as const;

export class KnowledgeService {
  async create(actor: Actor, params: unknown): Promise<KnowledgeArticle> {
    const admin = requireAgentAdmin(actor);
    const input = parseOrFail(createSchema, params, "Invalid article.");
    return this.insert(input, "human", admin.userId);
  }

  /** An agent's idea. Always a draft, always marked as AI-written, never verified. */
  async suggest(actor: Actor, params: unknown): Promise<KnowledgeArticle> {
    requireAgentRuntime(actor);
    const input = parseOrFail(createSchema, params, "Invalid suggestion.");
    return this.insert(
      { ...input, audience: "internal" },
      "ai_suggestion",
      null,
    );
  }

  private async insert(
    input: z.infer<typeof createSchema>,
    origin: "human" | "ai_suggestion",
    userId: string | null,
  ): Promise<KnowledgeArticle> {
    return db().transaction(async (tx) => {
      const [row] = await tx
        .insert(knowledgeArticles)
        .values({
          ...input,
          origin,
          status: "draft",
          createdByUserId: userId,
          reviewDueAt: input.reviewDueAt ? new Date(input.reviewDueAt) : null,
        })
        .onConflictDoNothing({ target: knowledgeArticles.key })
        .returning();
      if (!row) throw conflict("An article with that key already exists.");
      await snapshot(tx, row, userId);
      return row;
    });
  }

  async update(
    actor: Actor,
    id: string,
    params: unknown,
  ): Promise<KnowledgeArticle> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Article");
    const input = parseOrFail(updateSchema, params, "Invalid article.");
    return db().transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(knowledgeArticles)
        .where(eq(knowledgeArticles.id, id))
        .for("update");
      if (!current) throw notFound("Article not found.");
      if (current.status === "retired")
        throw conflict("A retired article cannot be edited.");

      const textChanged = TEXT_FIELDS.some(
        (f) => f in input && (input[f] ?? null) !== current[f],
      );
      // A changed text is a new claim: whoever verified the old one did not verify
      // this. So is a wider audience or a different source: what was checked was
      // "this text, from this source, for this audience".
      const scopeChanged =
        ("audience" in input && input.audience !== current.audience) ||
        ("sourceUrl" in input &&
          (input.sourceUrl ?? null) !== current.sourceUrl) ||
        ("sourceNote" in input &&
          (input.sourceNote ?? null) !== current.sourceNote);
      const unverify =
        current.status === "verified" && (textChanged || scopeChanged);
      const [row] = await tx
        .update(knowledgeArticles)
        .set({
          ...input,
          reviewDueAt:
            input.reviewDueAt === undefined
              ? undefined
              : input.reviewDueAt
                ? new Date(input.reviewDueAt)
                : null,
          version: textChanged ? current.version + 1 : current.version,
          ...(unverify
            ? {
                status: "draft" as const,
                verifiedAt: null,
                verifiedByUserId: null,
              }
            : {}),
          updatedAt: sql`now()`,
        })
        .where(eq(knowledgeArticles.id, id))
        .returning();
      if (textChanged) await snapshot(tx, row, admin.userId);
      return row;
    });
  }

  async verify(actor: Actor, id: string): Promise<KnowledgeArticle> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Article");
    return db().transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(knowledgeArticles)
        .where(eq(knowledgeArticles.id, id))
        .for("update");
      if (!current) throw notFound("Article not found.");
      if (current.status === "retired")
        throw conflict("A retired article cannot be verified.");
      // Verifying again would overwrite who verified it and when.
      if (current.status === "verified")
        throw conflict("This article is already verified.");
      if (!current.sourceUrl && !current.sourceNote) {
        throw conflict(
          "Add a source (a web address or a note saying where it comes from) before verifying.",
        );
      }
      const [row] = await tx
        .update(knowledgeArticles)
        .set({
          status: "verified",
          verifiedAt: sql`now()`,
          verifiedByUserId: admin.userId,
          updatedAt: sql`now()`,
        })
        .where(eq(knowledgeArticles.id, id))
        .returning();
      return row;
    });
  }

  async retire(actor: Actor, id: string): Promise<KnowledgeArticle> {
    requireAgentAdmin(actor);
    assertUuid(id, "Article");
    const [row] = await db()
      .update(knowledgeArticles)
      .set({ status: "retired", updatedAt: sql`now()` })
      .where(eq(knowledgeArticles.id, id))
      .returning();
    if (!row) throw notFound("Article not found.");
    return row;
  }

  async list(actor: Actor, params: unknown = {}): Promise<KnowledgeArticle[]> {
    requireAgentAdmin(actor);
    const f = parseOrFail(listSchema, params, "Invalid filter.");
    const like = f.q ? `%${escapeLike(f.q)}%` : null;
    return db()
      .select()
      .from(knowledgeArticles)
      .where(
        and(
          f.status ? eq(knowledgeArticles.status, f.status) : undefined,
          like
            ? or(
                ilike(knowledgeArticles.titleEn, like),
                ilike(knowledgeArticles.key, like),
              )
            : undefined,
        ),
      )
      .orderBy(desc(knowledgeArticles.updatedAt))
      .limit(200);
  }

  async get(actor: Actor, id: string) {
    requireAgentAdmin(actor);
    assertUuid(id, "Article");
    const [article] = await db()
      .select()
      .from(knowledgeArticles)
      .where(eq(knowledgeArticles.id, id));
    if (!article) throw notFound("Article not found.");
    const versions = await db()
      .select()
      .from(knowledgeArticleVersions)
      .where(eq(knowledgeArticleVersions.articleId, id))
      .orderBy(desc(knowledgeArticleVersions.version));
    return { article, versions };
  }

  /**
   * What a customer-facing agent may quote: VERIFIED, PUBLIC articles only,
   * best match first, and only those that match well enough to answer from.
   * Open to any actor because it returns nothing an administrator has not
   * chosen to publish.
   */
  async search(
    question: string,
    limit = 3,
    options: {
      /** Only articles whose key starts with this (a fixed constant, never input). */
      keyPrefix?: string;
      /** Only articles that cite an http(s) source page. */
      requireSource?: boolean;
      /** Show the Arabic title and text when the article has them. */
      locale?: "en" | "ar";
    } = {},
  ): Promise<KnowledgeMatch[]> {
    const terms = searchTerms(question);
    if (terms.length === 0) return [];
    const rows = await db()
      .select()
      .from(knowledgeArticles)
      .where(
        and(
          eq(knowledgeArticles.status, "verified"),
          eq(knowledgeArticles.audience, "public"),
          options.keyPrefix
            ? sql`${knowledgeArticles.key} like ${`${escapeLike(options.keyPrefix)}%`}`
            : undefined,
          options.requireSource
            ? sql`${knowledgeArticles.sourceUrl} is not null`
            : undefined,
        ),
      )
      .limit(500);
    const arabic = options.locale === "ar";
    return rows
      .map((row) => ({ row, score: scoreArticle(terms, row) }))
      .filter((m) => m.score >= CONFIDENT_SCORE)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ row, score }) => ({
        key: row.key,
        title: (arabic && row.titleAr) || row.titleEn,
        excerpt: excerpt((arabic && row.bodyAr) || row.bodyEn),
        score,
        verifiedAt: row.verifiedAt!,
        sourceUrl: row.sourceUrl,
        sourceNote: row.sourceNote,
        ownerName: row.ownerName,
      }));
  }
}

async function snapshot(
  tx: Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0],
  row: KnowledgeArticle,
  userId: string | null,
) {
  await tx.insert(knowledgeArticleVersions).values({
    articleId: row.id,
    version: row.version,
    titleEn: row.titleEn,
    titleAr: row.titleAr,
    bodyEn: row.bodyEn,
    bodyAr: row.bodyAr,
    status: row.status,
    changedByUserId: userId,
  });
}
