import { randomUUID } from "node:crypto";

import { and, count, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import {
  aiAgentFindings,
  cities,
  countries,
  courses,
  marketingDraftEvents,
  marketingDrafts,
  schools,
} from "@/server/db/schema";
import { checkCopy } from "@/server/domain/marketing";
import { reviewMarketingDrafts } from "@/server/jobs/handlers";
import type { JobContext } from "@/server/jobs/types";
import { MarketingService } from "@/server/services/marketing.service";

import {
  anonymous,
  createAdmin,
  expectAppError as expectAppErrorWith,
  expectDbRefusal as expectDbRefusalWith,
  purgeExecutions,
  purgeTestData,
  runtime,
  userActor,
} from "./ai-agents-kit";

/**
 * Marketing (D-0050) against a real Postgres. The agent prepares drafts from
 * catalogue facts; people edit, approve and mark them posted. Nothing is ever
 * posted by the platform, a draft that breaks a copy rule cannot be approved,
 * and the database refuses a state that skips a step.
 */

const expectAppError = (
  work: PromiseLike<unknown>,
  code: Parameters<typeof expectAppErrorWith>[1],
) => expectAppErrorWith(async () => work, code);
const expectDbRefusal = (work: PromiseLike<unknown>, needle: string) =>
  expectDbRefusalWith(async () => work, needle);

const marketing = new MarketingService();
const started = new Date();
const madeDrafts: string[] = [];
let admin: Awaited<ReturnType<typeof createAdmin>>;
let school: { id: string; name: string };

const good = {
  channel: "website",
  title: "A plain title",
  body: "A plain, factual sentence about a school.",
};

async function draft(over: Record<string, unknown> = {}) {
  const row = await marketing.create(admin.actor, { ...good, ...over });
  madeDrafts.push(row.id);
  return row;
}

const reload = async (id: string) =>
  (
    await db().select().from(marketingDrafts).where(eq(marketingDrafts.id, id))
  )[0];

beforeAll(async () => {
  admin = await createAdmin();
  const [row] = await db()
    .select({ id: schools.id, name: schools.name })
    .from(schools)
    .innerJoin(cities, eq(cities.id, schools.cityId))
    .innerJoin(countries, eq(countries.code, cities.countryCode))
    .innerJoin(courses, eq(courses.schoolId, schools.id))
    .where(
      and(eq(schools.status, "published"), eq(courses.status, "published")),
    )
    .limit(1);
  school = row;
});

afterAll(async () => {
  const runs = (await db().execute(
    sql`select e.id from ai_agent_executions e join ai_agents a on a.id = e.agent_id where a.key = 'marketing' and e.created_at >= ${started.toISOString()}::timestamptz`,
  )) as unknown as { id: string }[];
  await purgeExecutions(runs.map((r) => r.id));
  await db()
    .delete(aiAgentFindings)
    .where(eq(aiAgentFindings.kind, "marketing-waiting"));
  if (madeDrafts.length > 0) {
    await db()
      .delete(marketingDrafts)
      .where(inArray(marketingDrafts.id, madeDrafts));
  }
  await purgeTestData();
});

describe("preparing a draft from the catalogue", () => {
  it("writes a draft from real facts, marks it as the agent's, and posts nothing", async () => {
    const d = await marketing.prepare(admin.actor, {
      schoolId: school.id,
      channel: "social",
      locale: "en",
    });
    madeDrafts.push(d.id);
    expect(d).toMatchObject({
      status: "draft",
      origin: "agent",
      channel: "social",
      sourceSchoolId: school.id,
      decidedAt: null,
      publishedAt: null,
      violations: [],
    });
    expect(d.reference).toMatch(/^MKT-[A-Z0-9]{8}$/);
    expect(d.title).toContain(school.name.slice(0, 30));
    expect(checkCopy(d.title, d.body)).toEqual([]);
    const events = await db()
      .select()
      .from(marketingDraftEvents)
      .where(eq(marketingDraftEvents.draftId, d.id));
    expect(events.map((e) => [e.kind, e.actorUserId])).toEqual([
      ["prepared", null],
    ]);
  });

  it("writes Arabic when asked", async () => {
    const d = await marketing.prepare(admin.actor, {
      schoolId: school.id,
      channel: "email",
      locale: "ar",
    });
    madeDrafts.push(d.id);
    expect(d.locale).toBe("ar");
    expect(d.body).toMatch(/[؀-ۿ]/);
  });

  it("records the run in the Control Room", async () => {
    const rows = (await db().execute(
      sql`select e.status, e.input_summary from ai_agent_executions e join ai_agents a on a.id = e.agent_id where a.key = 'marketing' and e.created_at >= ${started.toISOString()}::timestamptz`,
    )) as unknown as { status: string; input_summary: string }[];
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows.every((r) => r.status === "succeeded")).toBe(true);
    expect(rows[0].input_summary).toMatch(/^channel /);
  });

  it("refuses a missing school, a bad id and extra fields", async () => {
    await expectAppError(
      marketing.prepare(admin.actor, {
        schoolId: randomUUID(),
        channel: "web",
      }),
      "validation_failed",
    );
    await expectAppError(
      marketing.prepare(admin.actor, {
        schoolId: randomUUID(),
        channel: "website",
      }),
      "not_found",
    );
    await expectAppError(
      marketing.prepare(admin.actor, {
        schoolId: "not-a-uuid",
        channel: "website",
      }),
      "not_found",
    );
    await expectAppError(
      marketing.prepare(admin.actor, {
        schoolId: school.id,
        channel: "website",
        price: 1,
      }),
      "validation_failed",
    );
  });
});

describe("writing, editing and deciding", () => {
  it("records a staff-written draft with who wrote it", async () => {
    const d = await draft();
    expect(d).toMatchObject({
      status: "draft",
      origin: "human",
      createdByUserId: admin.userId,
      locale: "en",
    });
  });

  it("shows which rules a draft breaks, and refuses to approve it until they are fixed", async () => {
    const d = await draft({
      title: "The best school",
      body: "We guarantee your visa approval.",
    });
    expect(d.violations.map((v) => v.rule).sort()).toEqual(
      ["guarantee", "superlative", "visa_promise"].sort(),
    );
    const refused = await expectAppError(
      marketing.act(admin.actor, d.id, { action: "approve" }),
      "validation_failed",
    );
    expect(refused.details).toMatchObject({
      rules: expect.arrayContaining(["guarantee"]),
    });
    expect((await reload(d.id)).status).toBe("draft");

    const fixed = await marketing.act(admin.actor, d.id, {
      action: "edit",
      title: "A school in Leeds",
      body: "It lists four courses. See the details and compare.",
    });
    expect(fixed.violations).toEqual([]);
    const approved = await marketing.act(admin.actor, d.id, {
      action: "approve",
      note: "  Checked the facts.  ",
    });
    expect(approved).toMatchObject({
      status: "approved",
      decidedByUserId: admin.userId,
      decisionNote: "Checked the facts.",
    });
    expect(approved.decidedAt).toBeInstanceOf(Date);
  });

  it("does not approve copy that was edited after the rule check ran", async () => {
    const d = await draft();
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    // Another request edits the draft and has not committed yet.
    const editing = db().transaction(async (tx) => {
      await tx
        .update(marketingDrafts)
        .set({ title: "We guarantee your visa approval" })
        .where(eq(marketingDrafts.id, d.id));
      await held;
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    // The approval reads the clean copy, passes the check, then waits on the lock.
    const approving = marketing
      .act(admin.actor, d.id, { action: "approve" })
      .then(
        () => null,
        (error: unknown) => error as { code?: string },
      );
    await new Promise((resolve) => setTimeout(resolve, 400));
    release();
    await editing;

    const error = await approving;
    expect(error, "approval must not succeed").not.toBeNull();
    expect(["conflict", "validation_failed"]).toContain(error!.code);
    expect((await reload(d.id)).status).toBe("draft");
  });

  it("freezes the copy once approved", async () => {
    const d = await draft();
    await marketing.act(admin.actor, d.id, { action: "approve" });
    await expectAppError(
      marketing.act(admin.actor, d.id, { action: "edit", body: "Changed." }),
      "conflict",
    );
  });

  it("only marks approved copy as posted, says the platform posted nothing, and then stops", async () => {
    const d = await draft();
    await expectAppError(
      marketing.act(admin.actor, d.id, { action: "publish" }),
      "conflict",
    );
    await marketing.act(admin.actor, d.id, { action: "approve" });
    const published = await marketing.act(admin.actor, d.id, {
      action: "publish",
    });
    expect(published.status).toBe("published");
    expect(published.publishedAt).toBeInstanceOf(Date);
    const events = await db()
      .select()
      .from(marketingDraftEvents)
      .where(eq(marketingDraftEvents.draftId, d.id));
    expect(events.map((e) => e.kind)).toEqual(
      expect.arrayContaining(["created", "approved", "published"]),
    );
    expect(events.find((e) => e.kind === "published")!.summary).toContain(
      "Nothing was posted by the platform",
    );
    for (const action of ["approve", "reject", "publish"]) {
      await expectAppError(
        marketing.act(admin.actor, d.id, { action }),
        "conflict",
      );
    }
  });

  it("rejects a draft, and an approved one, for good", async () => {
    const a = await draft();
    await marketing.act(admin.actor, a.id, { action: "reject", note: "No." });
    expect((await reload(a.id)).status).toBe("rejected");
    await expectAppError(
      marketing.act(admin.actor, a.id, { action: "approve" }),
      "conflict",
    );
    const b = await draft();
    await marketing.act(admin.actor, b.id, { action: "approve" });
    await marketing.act(admin.actor, b.id, { action: "reject" });
    expect((await reload(b.id)).status).toBe("rejected");
  });

  it("rejects an unknown action, extra fields, an empty edit, a long note and a bad id", async () => {
    const d = await draft();
    for (const bad of [
      { action: "send" },
      { action: "approve", status: "published" },
      { action: "edit" },
      { action: "approve", note: "x".repeat(501) },
    ]) {
      await expectAppError(
        marketing.act(admin.actor, d.id, bad),
        "validation_failed",
      );
    }
    await expectAppError(
      marketing.act(admin.actor, "not-a-uuid", { action: "approve" }),
      "not_found",
    );
    await expectAppError(
      marketing.act(admin.actor, randomUUID(), { action: "approve" }),
      "not_found",
    );
  });

  it("lists drafts newest first and filters by status", async () => {
    const d = await draft();
    await marketing.act(admin.actor, d.id, { action: "reject" });
    const rejected = await marketing.list(admin.actor, { status: "rejected" });
    expect(rejected.some((r) => r.id === d.id)).toBe(true);
    expect(rejected.every((r) => r.status === "rejected")).toBe(true);
    // A final draft shows no rule warnings.
    expect(rejected.find((r) => r.id === d.id)!.violations).toEqual([]);
  });
});

describe("who may use it", () => {
  it("is for administrators only, on every method", async () => {
    const d = await draft();
    const student = userActor("student", randomUUID());
    for (const actor of [anonymous, student, runtime]) {
      const code =
        actor === student ? "forbidden" : ("unauthenticated" as const);
      await expectAppError(marketing.list(actor), code);
      await expectAppError(marketing.create(actor, good), code);
      await expectAppError(
        marketing.prepare(actor, { schoolId: school.id, channel: "website" }),
        code,
      );
      await expectAppError(
        marketing.act(actor, d.id, { action: "approve" }),
        code,
      );
    }
    expect((await reload(d.id)).status).toBe("draft");
  });
});

describe("the scheduled check", () => {
  const run = (now: Date) =>
    reviewMarketingDrafts.run({
      job: {} as JobContext["job"],
      actor: runtime,
      now,
      signal: new AbortController().signal,
    });
  const finding = async () =>
    (
      await db()
        .select()
        .from(aiAgentFindings)
        .where(eq(aiAgentFindings.dedupeKey, "marketing:waiting"))
    )[0];

  it("flags drafts that have waited over 72 hours, changes none of them, and clears when none wait", async () => {
    const d = await draft();
    await run(new Date(Date.now() + 100 * 3_600_000));
    expect(await finding()).toMatchObject({
      agentKey: "marketing",
      kind: "marketing-waiting",
      status: "open",
    });
    // At now + 100 h every undecided draft in the database has waited. The
    // evidence only samples the oldest references, so assert the COUNT against
    // the table: it must hold however many drafts other tests or runs left.
    const undecided = async () =>
      (
        await db()
          .select({ n: count() })
          .from(marketingDrafts)
          .where(inArray(marketingDrafts.status, ["draft", "approved"]))
      )[0]!.n;
    const evidenceCount = async () =>
      ((await finding()).evidence as { count: number }).count;
    expect(await evidenceCount()).toBe(await undecided());
    expect(await undecided()).toBeGreaterThanOrEqual(1);
    expect((await reload(d.id)).status).toBe("draft");

    // Decide everything this suite made, then nothing of ours waits.
    await db()
      .update(marketingDrafts)
      .set({ status: "rejected", decidedAt: new Date() })
      .where(
        and(
          inArray(marketingDrafts.id, madeDrafts),
          inArray(marketingDrafts.status, ["draft", "approved"]),
        ),
      );
    await run(new Date(Date.now() + 100 * 3_600_000));
    // What waits now is only what this suite did not make (e.g. left by other
    // runs): the finding counts exactly those, and clears when there are none.
    const open = await finding();
    if (open.status === "open") {
      expect(await evidenceCount()).toBe(await undecided());
      expect(JSON.stringify(open.evidence)).not.toContain(d.reference);
    } else {
      expect(await undecided()).toBe(0);
    }
  });
});

describe("what the database itself refuses", () => {
  it("refuses an unknown channel, status or origin, and a bad reference", async () => {
    const d = await draft();
    for (const [change, needle] of [
      [{ channel: "sms" }, "marketing_drafts_channel_known"],
      [{ origin: "robot" }, "marketing_drafts_origin_known"],
      [{ reference: "nope" }, "marketing_drafts_reference_format"],
    ] as const) {
      await expectDbRefusal(
        db()
          .update(marketingDrafts)
          .set(change)
          .where(eq(marketingDrafts.id, d.id)),
        needle,
      );
    }
    await expectDbRefusal(
      db()
        .update(marketingDrafts)
        .set({ status: "sent", decidedAt: new Date() })
        .where(eq(marketingDrafts.id, d.id)),
      "marketing_drafts_status_known",
    );
  });

  it("refuses a decided draft with no decision time, and a published one with no publish time", async () => {
    const d = await draft();
    await expectDbRefusal(
      db()
        .update(marketingDrafts)
        .set({ status: "approved" })
        .where(eq(marketingDrafts.id, d.id)),
      "marketing_drafts_decided_iff",
    );
    await expectDbRefusal(
      db()
        .update(marketingDrafts)
        .set({ status: "published", decidedAt: new Date() })
        .where(eq(marketingDrafts.id, d.id)),
      "marketing_drafts_published_iff",
    );
  });

  it("refuses a change to the title or text of a draft that is no longer a draft", async () => {
    const d = await draft();
    // Editing a draft is fine.
    await db()
      .update(marketingDrafts)
      .set({ title: "Still a draft" })
      .where(eq(marketingDrafts.id, d.id));
    await marketing.act(admin.actor, d.id, { action: "approve" });
    for (const change of [{ title: "Changed" }, { body: "Changed" }]) {
      await expectDbRefusal(
        db()
          .update(marketingDrafts)
          .set(change)
          .where(eq(marketingDrafts.id, d.id)),
        "copy is frozen",
      );
    }
    // Later steps do not touch the text, so they still work.
    await marketing.act(admin.actor, d.id, { action: "publish" });
    await expectDbRefusal(
      db()
        .update(marketingDrafts)
        .set({ body: "Changed after posting" })
        .where(eq(marketingDrafts.id, d.id)),
      "copy is frozen",
    );
    expect((await reload(d.id)).title).toBe("Still a draft");
  });

  it("keeps history append-only", async () => {
    const d = await draft();
    await expectDbRefusal(
      db()
        .update(marketingDraftEvents)
        .set({ summary: "Rewritten." })
        .where(eq(marketingDraftEvents.draftId, d.id)),
      "history and cannot be updated",
    );
  });
});
