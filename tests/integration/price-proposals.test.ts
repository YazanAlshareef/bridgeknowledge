import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import {
  courses,
  priceChangeEvents,
  priceChangeProposals,
  schools,
} from "@/server/db/schema";
import { PriceProposalService } from "@/server/services/price-proposal.service";

import {
  anonymous,
  createAdmin,
  expectAppError as expectAppErrorWith,
  expectDbRefusal as expectDbRefusalWith,
  purgeTestData,
  userActor,
} from "./ai-agents-kit";

/**
 * Price changes by proposal (D-0047) against a real Postgres. Every course here
 * is made by the test and removed by it. The point of the suite: nothing but an
 * administrator's `apply` can change a price, it changes exactly one column,
 * and a price that moved since the proposal is never overwritten.
 */

const expectAppError = (
  work: PromiseLike<unknown>,
  code: Parameters<typeof expectAppErrorWith>[1],
) => expectAppErrorWith(async () => work, code);
const expectDbRefusal = (work: PromiseLike<unknown>, needle: string) =>
  expectDbRefusalWith(async () => work, needle);

const service = new PriceProposalService();
let admin: Awaited<ReturnType<typeof createAdmin>>;
let schoolId: string;
const madeCourses: string[] = [];

async function makeCourse(priceMinor = 10_000, currency = "EUR") {
  const [row] = await db()
    .insert(courses)
    .values({
      schoolId,
      slug: `it-price-${randomUUID().slice(0, 8)}`,
      name: "Price test course",
      courseType: "general_english",
      priceAmountMinor: priceMinor,
      priceCurrency: currency,
      status: "draft",
    })
    .returning();
  madeCourses.push(row.id);
  return row;
}

const priceOf = async (courseId: string) =>
  (
    await db()
      .select({ price: courses.priceAmountMinor, name: courses.name })
      .from(courses)
      .where(eq(courses.id, courseId))
  )[0];

const propose = (
  courseId: string,
  proposedPriceMinor: number,
  reason?: string,
) =>
  service.propose(admin.actor, {
    courseId,
    proposedPriceMinor,
    reason: reason ?? "Supplier raised the weekly rate for 2027.",
  });

beforeAll(async () => {
  admin = await createAdmin();
  const [school] = await db().select({ id: schools.id }).from(schools).limit(1);
  schoolId = school.id;
});

beforeEach(async () => {
  if (madeCourses.length === 0) return;
  await db()
    .delete(courses)
    .where(inArray(courses.id, madeCourses.splice(0)));
});

afterAll(async () => {
  if (madeCourses.length > 0) {
    await db().delete(courses).where(inArray(courses.id, madeCourses));
  }
  await purgeTestData();
});

describe("proposing", () => {
  it("records a proposal and changes no price", async () => {
    const course = await makeCourse(10_000);
    const proposal = await propose(course.id, 11_000);
    expect(proposal.status).toBe("proposed");
    expect(proposal.currentPriceMinor).toBe(10_000);
    expect(proposal.proposedPriceMinor).toBe(11_000);
    expect(proposal.currency).toBe("EUR");
    expect(proposal.proposedByUserId).toBe(admin.userId);
    expect((await priceOf(course.id)).price).toBe(10_000);
  });

  it("refuses prices that cannot be right", async () => {
    const course = await makeCourse(10_000);
    await expectAppError(propose(course.id, 0), "validation_failed");
    await expectAppError(propose(course.id, -5), "validation_failed");
    await expectAppError(propose(course.id, 1050.5), "validation_failed");
    await expectAppError(propose(course.id, 10_000), "validation_failed");
    await expectAppError(propose(course.id, 100_000_001), "validation_failed");
    await expectAppError(
      service.propose(admin.actor, {
        courseId: course.id,
        proposedPriceMinor: "12000",
        reason: "A long enough reason here.",
      }),
      "validation_failed",
    );
    await expectAppError(
      propose(course.id, 12_000, "too short"),
      "validation_failed",
    );
    await expectAppError(
      service.propose(admin.actor, {
        courseId: course.id,
        proposedPriceMinor: 12_000,
        reason: "A long enough reason here.",
        currency: "USD",
      }),
      "validation_failed",
    );
    expect((await priceOf(course.id)).price).toBe(10_000);
  });

  it("takes the currency from the course; a proposal can never change it", async () => {
    const course = await makeCourse(250_00, "SAR");
    const proposal = await propose(course.id, 270_00);
    expect(proposal.currency).toBe("SAR");
  });

  it("allows only one open proposal per course", async () => {
    const course = await makeCourse();
    await propose(course.id, 11_000);
    await expectAppError(propose(course.id, 12_000), "conflict");
    // Two at once: exactly one wins.
    const other = await makeCourse();
    const results = await Promise.allSettled([
      propose(other.id, 11_000),
      propose(other.id, 12_000),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("an unknown course is not found", async () => {
    await expectAppError(propose(randomUUID(), 5_000), "not_found");
    await expectAppError(propose("not-a-uuid", 5_000), "not_found");
  });

  it("a zero price can be fixed by proposal (it is how a missing price is repaired)", async () => {
    const course = await makeCourse(0);
    const proposal = await propose(course.id, 9_900);
    expect(proposal.currentPriceMinor).toBe(0);
  });
});

describe("deciding", () => {
  it("approve, then apply, changes exactly the price and records the history", async () => {
    const course = await makeCourse(10_000);
    const before = await priceOf(course.id);
    const proposal = await propose(course.id, 11_000);

    const approved = await service.act(admin.actor, proposal.id, {
      action: "approve",
    });
    expect(approved.status).toBe("approved");
    expect(approved.decidedByUserId).toBe(admin.userId);
    // Approving does not change the price.
    expect((await priceOf(course.id)).price).toBe(10_000);

    const applied = await service.act(admin.actor, proposal.id, {
      action: "apply",
    });
    expect(applied.status).toBe("applied");
    expect(applied.appliedAt).not.toBeNull();
    expect(applied.appliedByUserId).toBe(admin.userId);
    const after = await priceOf(course.id);
    expect(after.price).toBe(11_000);
    expect(after.name).toBe(before.name);

    const history = await service.history(admin.actor, proposal.id);
    expect(history.map((e) => e.kind)).toEqual([
      "proposed",
      "approved",
      "applied",
    ]);
  });

  it("a large change needs a written note to be approved", async () => {
    const course = await makeCourse(10_000);
    const proposal = await propose(course.id, 20_000);
    await expectAppError(
      service.act(admin.actor, proposal.id, { action: "approve" }),
      "validation_failed",
    );
    await expectAppError(
      service.act(admin.actor, proposal.id, {
        action: "approve",
        note: "too short",
      }),
      "validation_failed",
    );
    const approved = await service.act(admin.actor, proposal.id, {
      action: "approve",
      note: "New contract confirmed by email on file.",
    });
    expect(approved.status).toBe("approved");
    expect(approved.decisionNote).toContain("New contract");
  });

  it("a small change can be approved without a note", async () => {
    const course = await makeCourse(10_000);
    const proposal = await propose(course.id, 10_500);
    expect(
      (await service.act(admin.actor, proposal.id, { action: "approve" }))
        .status,
    ).toBe("approved");
  });

  it("a rejected proposal cannot be approved or applied afterwards", async () => {
    const course = await makeCourse(10_000);
    const proposal = await propose(course.id, 10_500);
    await service.act(admin.actor, proposal.id, { action: "reject" });
    await expectAppError(
      service.act(admin.actor, proposal.id, { action: "approve" }),
      "conflict",
    );
    await expectAppError(
      service.act(admin.actor, proposal.id, { action: "apply" }),
      "conflict",
    );
    expect((await priceOf(course.id)).price).toBe(10_000);
  });

  it("an unapproved proposal cannot be applied", async () => {
    const course = await makeCourse(10_000);
    const proposal = await propose(course.id, 10_500);
    await expectAppError(
      service.act(admin.actor, proposal.id, { action: "apply" }),
      "conflict",
    );
    expect((await priceOf(course.id)).price).toBe(10_000);
  });

  it("applying twice is refused and the price does not move again", async () => {
    const course = await makeCourse(10_000);
    const proposal = await propose(course.id, 10_500);
    await service.act(admin.actor, proposal.id, { action: "approve" });
    await service.act(admin.actor, proposal.id, { action: "apply" });
    await expectAppError(
      service.act(admin.actor, proposal.id, { action: "apply" }),
      "conflict",
    );
    expect((await priceOf(course.id)).price).toBe(10_500);
  });

  it("two simultaneous applies change the price once", async () => {
    const course = await makeCourse(10_000);
    const proposal = await propose(course.id, 10_500);
    await service.act(admin.actor, proposal.id, { action: "approve" });
    const results = await Promise.allSettled([
      service.act(admin.actor, proposal.id, { action: "apply" }),
      service.act(admin.actor, proposal.id, { action: "apply" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await priceOf(course.id)).price).toBe(10_500);
    const history = await service.history(admin.actor, proposal.id);
    expect(history.filter((e) => e.kind === "applied")).toHaveLength(1);
  });

  it("a withdrawn proposal frees the course for a new one", async () => {
    const course = await makeCourse(10_000);
    const first = await propose(course.id, 10_500);
    await service.act(admin.actor, first.id, { action: "withdraw" });
    await expectAppError(
      service.act(admin.actor, first.id, { action: "approve" }),
      "conflict",
    );
    const second = await propose(course.id, 10_700);
    expect(second.status).toBe("proposed");
  });
});

describe("a price that moved since the proposal", () => {
  it("makes the proposal stale and overwrites nothing", async () => {
    const course = await makeCourse(10_000);
    const proposal = await propose(course.id, 10_500);
    await service.act(admin.actor, proposal.id, { action: "approve" });

    // Someone else changes the price in between.
    await db()
      .update(courses)
      .set({ priceAmountMinor: 12_345 })
      .where(eq(courses.id, course.id));

    await expectAppError(
      service.act(admin.actor, proposal.id, { action: "apply" }),
      "conflict",
    );
    expect((await priceOf(course.id)).price).toBe(12_345);
    const [row] = await db()
      .select()
      .from(priceChangeProposals)
      .where(eq(priceChangeProposals.id, proposal.id));
    expect(row.status).toBe("stale");
    expect(row.appliedAt).toBeNull();
    const history = await service.history(admin.actor, proposal.id);
    expect(history.at(-1)?.kind).toBe("stale");
    // A stale proposal is closed: a fresh one can be made.
    expect((await propose(course.id, 12_800)).status).toBe("proposed");
  });

  it("also refuses when the currency changed", async () => {
    const course = await makeCourse(10_000, "EUR");
    const proposal = await propose(course.id, 10_500);
    await service.act(admin.actor, proposal.id, { action: "approve" });
    await db()
      .update(courses)
      .set({ priceCurrency: "USD" })
      .where(eq(courses.id, course.id));
    await expectAppError(
      service.act(admin.actor, proposal.id, { action: "apply" }),
      "conflict",
    );
    expect((await priceOf(course.id)).price).toBe(10_000);
  });
});

describe("who may do what", () => {
  it("only an administrator, and anonymous callers are told to sign in", async () => {
    const course = await makeCourse();
    const proposal = await propose(course.id, 10_500);
    for (const actor of [userActor("student"), userActor("school")]) {
      await expectAppError(
        service.propose(actor, {
          courseId: course.id,
          proposedPriceMinor: 10_600,
          reason: "A long enough reason here.",
        }),
        "forbidden",
      );
      await expectAppError(service.list(actor), "forbidden");
      await expectAppError(service.listCourses(actor), "forbidden");
      await expectAppError(
        service.act(actor, proposal.id, { action: "approve" }),
        "forbidden",
      );
      await expectAppError(
        service.act(actor, proposal.id, { action: "apply" }),
        "forbidden",
      );
    }
    await expectAppError(service.list(anonymous), "unauthenticated");
    await expectAppError(
      service.act(anonymous, proposal.id, { action: "apply" }),
      "unauthenticated",
    );
    // The runtime (a system actor) is not a signed-in administrator either, so
    // it is refused as "not signed in": no job or agent can reach a price.
    const { systemActor } = await import("@/server/auth/context");
    await expectAppError(
      service.act(systemActor("worker"), proposal.id, { action: "apply" }),
      "unauthenticated",
    );
    await expectAppError(
      service.propose(systemActor("worker"), {
        courseId: course.id,
        proposedPriceMinor: 10_600,
        reason: "A long enough reason here.",
      }),
      "unauthenticated",
    );
    expect((await priceOf(course.id)).price).toBe(10_000);
  });

  it("an unknown action is refused", async () => {
    const course = await makeCourse();
    const proposal = await propose(course.id, 10_500);
    await expectAppError(
      service.act(admin.actor, proposal.id, { action: "set_price" }),
      "validation_failed",
    );
    await expectAppError(
      service.act(admin.actor, proposal.id, { action: "apply", price: 1 }),
      "validation_failed",
    );
  });
});

describe("lists", () => {
  it("shows the course, the school and how large the change is", async () => {
    const course = await makeCourse(10_000);
    const proposal = await propose(course.id, 12_000);
    const listed = (await service.list(admin.actor)).find(
      (p) => p.id === proposal.id,
    )!;
    expect(listed.courseName).toBe("Price test course");
    expect(listed.schoolName.length).toBeGreaterThan(0);
    expect(listed.basisPoints).toBe(2000);
    expect(listed.large).toBe(false);
    const big = await propose((await makeCourse(10_000)).id, 20_000);
    expect(
      (await service.list(admin.actor, { status: "proposed" })).find(
        (p) => p.id === big.id,
      )?.large,
    ).toBe(true);
  });

  it("finds courses by course or school name, treating % as text", async () => {
    await makeCourse();
    const found = await service.listCourses(admin.actor, "Price test");
    expect(found.some((c) => c.name === "Price test course")).toBe(true);
    expect(await service.listCourses(admin.actor, "%")).toHaveLength(0);
  });
});

describe("the database refuses what the service should never send", () => {
  it("a zero or unchanged price, a bad currency and a missing decision", async () => {
    const course = await makeCourse(10_000);
    const base = {
      courseId: course.id,
      currency: "EUR",
      currentPriceMinor: 10_000,
      reason: "A long enough reason here.",
    };
    await expectDbRefusal(
      db()
        .insert(priceChangeProposals)
        .values({ ...base, proposedPriceMinor: 0 }),
      "price_change_proposals_amounts",
    );
    await expectDbRefusal(
      db()
        .insert(priceChangeProposals)
        .values({ ...base, proposedPriceMinor: 10_000 }),
      "price_change_proposals_amounts",
    );
    await expectDbRefusal(
      db()
        .insert(priceChangeProposals)
        .values({ ...base, proposedPriceMinor: 11_000, currency: "eur" }),
      "price_change_proposals_currency",
    );
    await expectDbRefusal(
      db()
        .insert(priceChangeProposals)
        .values({ ...base, proposedPriceMinor: 11_000, status: "approved" }),
      "price_change_proposals_decided",
    );
    await expectDbRefusal(
      db()
        .insert(priceChangeProposals)
        .values({
          ...base,
          proposedPriceMinor: 11_000,
          status: "applied",
          decidedAt: new Date(),
        }),
      "price_change_proposals_applied_iff",
    );
  });

  it("history cannot be edited", async () => {
    const course = await makeCourse();
    const proposal = await propose(course.id, 10_500);
    await expectDbRefusal(
      db()
        .update(priceChangeEvents)
        .set({ summary: "rewritten" })
        .where(eq(priceChangeEvents.proposalId, proposal.id)),
      "price_change_events is history",
    );
    await expectDbRefusal(
      db()
        .update(priceChangeEvents)
        .set({ kind: "applied" })
        .where(eq(priceChangeEvents.proposalId, proposal.id)),
      "price_change_events is history",
    );
  });

  it("deleting a course removes its proposals and history with it", async () => {
    const course = await makeCourse();
    const proposal = await propose(course.id, 10_500);
    await db().delete(courses).where(eq(courses.id, course.id));
    expect(
      await db()
        .select()
        .from(priceChangeProposals)
        .where(eq(priceChangeProposals.id, proposal.id)),
    ).toHaveLength(0);
  });
});
