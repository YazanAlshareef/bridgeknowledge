import { randomBytes } from "node:crypto";

import { and, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  cities,
  countries,
  courses,
  marketingDraftEvents,
  marketingDrafts,
  schools,
} from "@/server/db/schema";
import {
  MARKETING_CHANNELS,
  MARKETING_LIMITS,
  announceSchool,
  canEditMarketing,
  canTransitionMarketing,
  checkCopy,
  type CopyViolation,
  type MarketingStatus,
} from "@/server/domain/marketing";
import { conflict, notFound, validationFailed } from "@/server/errors";
import { redactSummary } from "@/server/security/redact";

import { assertUuid, parseOrFail } from "./ai-agent-shared";
import { beginTask, executions, runtimeActor } from "./ai-agent-inprocess";

/**
 * Marketing (D-0050). The agent prepares DRAFTS from catalogue facts; a person
 * edits, approves and posts. Every method needs an administrator. Nothing here
 * sends, posts or schedules anything: `published` only records that a person
 * says they posted the approved copy themselves.
 */

const AGENT_KEY = "marketing";
const runtime = runtimeActor(AGENT_KEY);

export type MarketingDraftRow = typeof marketingDrafts.$inferSelect;

export interface MarketingDraftView extends MarketingDraftRow {
  /** Rules the current copy breaks. A draft with any cannot be approved. */
  violations: CopyViolation[];
}

const locale = z.enum(["en", "ar"]);
const channel = z.enum(MARKETING_CHANNELS);
const title = z.string().trim().min(1).max(MARKETING_LIMITS.title);
const body = z.string().trim().min(1).max(MARKETING_LIMITS.body);

const createSchema = z
  .object({ channel, locale: locale.default("en"), title, body })
  .strict();

const prepareSchema = z
  .object({
    schoolId: z.string().max(64),
    channel,
    locale: locale.default("en"),
  })
  .strict();

const actSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("edit"),
      title: title.optional(),
      body: body.optional(),
    })
    .strict()
    .refine((v) => v.title !== undefined || v.body !== undefined, {
      message: "Nothing to change.",
    }),
  z
    .object({
      action: z.enum(["approve", "reject"]),
      note: z.string().trim().max(MARKETING_LIMITS.note).nullish(),
    })
    .strict(),
  z.object({ action: z.literal("publish") }).strict(),
]);

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newReference(): string {
  const bytes = randomBytes(8);
  return `MKT-${Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("")}`;
}

const view = (row: MarketingDraftRow): MarketingDraftView => ({
  ...row,
  violations:
    row.status === "draft" || row.status === "approved"
      ? checkCopy(row.title, row.body)
      : [],
});

async function addEvent(
  tx: Pick<ReturnType<typeof db>, "insert">,
  draftId: string,
  kind: string,
  actorUserId: string | null,
  summary: string,
) {
  await tx.insert(marketingDraftEvents).values({
    draftId,
    kind,
    actorUserId,
    summary: redactSummary(summary, 300) ?? kind,
  });
}

export class MarketingService {
  async list(
    actor: Actor,
    filters: { status?: MarketingStatus; limit?: number } = {},
  ): Promise<MarketingDraftView[]> {
    requireAgentAdmin(actor);
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
    const rows = await db()
      .select()
      .from(marketingDrafts)
      .where(
        filters.status ? eq(marketingDrafts.status, filters.status) : undefined,
      )
      .orderBy(desc(marketingDrafts.createdAt))
      .limit(limit);
    return rows.map(view);
  }

  /** Schools a draft can be prepared from: published, with a published course. */
  async listSchools(actor: Actor): Promise<{ id: string; name: string }[]> {
    requireAgentAdmin(actor);
    return db()
      .select({ id: schools.id, name: schools.name })
      .from(schools)
      .where(
        and(
          eq(schools.status, "published"),
          sql`exists (select 1 from ${courses} where ${courses.schoolId} = ${schools.id} and ${courses.status} = 'published')`,
        ),
      )
      .orderBy(schools.name)
      .limit(300);
  }

  /** Staff write a draft themselves. It is still a draft until approved. */
  async create(actor: Actor, input: unknown): Promise<MarketingDraftView> {
    const admin = requireAgentAdmin(actor);
    const data = parseOrFail(createSchema, input, "Invalid draft.");
    return db().transaction(async (tx) => {
      const [row] = await tx
        .insert(marketingDrafts)
        .values({
          reference: newReference(),
          channel: data.channel,
          locale: data.locale,
          title: data.title,
          body: data.body,
          origin: "human",
          createdByUserId: admin.userId,
        })
        .returning();
      await addEvent(tx, row.id, "created", admin.userId, "Written by staff.");
      return view(row);
    });
  }

  /**
   * The agent's one job: turn a published school's catalogue facts into a
   * draft. Fixed wording, no price, no ranking, no model. Recorded as an agent
   * run so it shows in the Control Room.
   */
  async prepare(actor: Actor, input: unknown): Promise<MarketingDraftView> {
    const admin = requireAgentAdmin(actor);
    const data = parseOrFail(prepareSchema, input, "Invalid request.");
    assertUuid(data.schoolId, "School");

    const taken = await beginTask({
      agentKey: AGENT_KEY,
      runtimeLabel: "web app, in-process (admin request)",
      description: "Prepare a marketing draft from catalogue facts",
      intendedOutcome: "One draft for a person to review; nothing is posted",
      inputSummary: `channel ${data.channel}, locale ${data.locale}`,
      firstStep: "Reading the school's catalogue entry",
    });
    if (!taken.ok) {
      throw conflict(`The Marketing agent is not available (${taken.reason}).`);
    }
    const { executionId } = taken;

    try {
      const facts = await executions.runTool(
        runtime,
        executionId,
        {
          toolKey: "catalogue.read",
          integration: "catalogue",
          summary: "Read one published school and its course count",
        },
        async () => {
          const [school] = await db()
            .select({
              id: schools.id,
              name: schools.name,
              accreditations: schools.accreditations,
              city: cities.nameEn,
              country: countries.nameEn,
            })
            .from(schools)
            .innerJoin(cities, eq(cities.id, schools.cityId))
            .innerJoin(countries, eq(countries.code, cities.countryCode))
            .where(
              and(
                eq(schools.id, data.schoolId),
                eq(schools.status, "published"),
              ),
            );
          if (!school) throw notFound("School not found.");
          const [{ n }] = await db()
            .select({ n: count() })
            .from(courses)
            .where(
              and(
                eq(courses.schoolId, school.id),
                eq(courses.status, "published"),
              ),
            );
          return { school, publishedCourses: n };
        },
      );
      if (facts.publishedCourses === 0) {
        throw conflict("This school has no published course to write about.");
      }
      const text = announceSchool(
        {
          name: facts.school.name,
          city: facts.school.city,
          country: facts.school.country,
          publishedCourses: facts.publishedCourses,
          accreditations: facts.school.accreditations,
        },
        data.locale,
      );
      const row = await db().transaction(async (tx) => {
        const [created] = await tx
          .insert(marketingDrafts)
          .values({
            reference: newReference(),
            channel: data.channel,
            locale: data.locale,
            title: text.title,
            body: text.body,
            origin: "agent",
            sourceSchoolId: facts.school.id,
            createdByUserId: admin.userId,
          })
          .returning();
        await addEvent(
          tx,
          created.id,
          "prepared",
          null,
          `Prepared from the catalogue entry for ${facts.school.name}.`,
        );
        return created;
      });
      await executions.succeed(runtime, executionId, {
        outputSummary: `Draft ${row.reference} prepared; nothing posted.`,
      });
      return view(row);
    } catch (error) {
      await executions
        .fail(runtime, executionId, {
          error:
            `The marketing agent could not finish: ${error instanceof Error ? error.message : "unknown error"}`.slice(
              0,
              900,
            ),
        })
        .catch(() => undefined);
      throw error;
    }
  }

  /** edit | approve | reject | publish. One guarded UPDATE per step. */
  async act(
    actor: Actor,
    id: string,
    input: unknown,
  ): Promise<MarketingDraftView> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Draft");
    const data = parseOrFail(actSchema, input, "Invalid action.");
    const [current] = await db()
      .select()
      .from(marketingDrafts)
      .where(eq(marketingDrafts.id, id));
    if (!current) throw notFound("Draft not found.");
    const from = current.status as MarketingStatus;

    if (data.action === "edit") {
      if (!canEditMarketing(from)) {
        throw conflict("Only a draft that is not yet approved can be edited.");
      }
      return db().transaction(async (tx) => {
        const [row] = await tx
          .update(marketingDrafts)
          .set({
            ...(data.title !== undefined ? { title: data.title } : {}),
            ...(data.body !== undefined ? { body: data.body } : {}),
            updatedAt: sql`now()`,
          })
          .where(
            and(
              eq(marketingDrafts.id, id),
              eq(marketingDrafts.status, "draft"),
            ),
          )
          .returning();
        if (!row) throw conflict("This draft is no longer editable.");
        await addEvent(tx, id, "edited", admin.userId, "Edited by staff.");
        return view(row);
      });
    }

    const to: MarketingStatus =
      data.action === "approve"
        ? "approved"
        : data.action === "reject"
          ? "rejected"
          : "published";
    if (!canTransitionMarketing(from, to)) {
      throw conflict(`A ${from} draft cannot become ${to}.`);
    }
    if (to === "approved") {
      const violations = checkCopy(current.title, current.body);
      if (violations.length > 0) {
        throw validationFailed("This copy breaks the marketing rules.", {
          rules: violations.map((v) => v.rule),
        });
      }
    }
    const note = "note" in data ? (data.note ?? null) : null;
    return db().transaction(async (tx) => {
      const [row] = await tx
        .update(marketingDrafts)
        .set({
          status: to,
          updatedAt: sql`now()`,
          ...(to === "published"
            ? { publishedAt: sql`now()` }
            : {
                decidedAt: sql`now()`,
                decidedByUserId: admin.userId,
                decisionNote: note || null,
              }),
        })
        .where(
          and(
            eq(marketingDrafts.id, id),
            eq(marketingDrafts.status, from),
            // The copy check above ran on exactly this text. If an edit landed
            // since, the check no longer covers what would be approved.
            eq(marketingDrafts.title, current.title),
            eq(marketingDrafts.body, current.body),
          ),
        )
        .returning();
      if (!row) {
        throw conflict("This draft changed first. Reload and try again.");
      }
      await addEvent(
        tx,
        id,
        to,
        admin.userId,
        to === "published"
          ? "Marked as posted by a person. Nothing was posted by the platform."
          : `Marked ${to}.`,
      );
      return view(row);
    });
  }
}
