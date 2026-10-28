import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";

import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  courses,
  priceChangeEvents,
  priceChangeProposals,
  schools,
} from "@/server/db/schema";
import {
  PRICE_LIMITS,
  PRICE_PROPOSAL_STATUSES,
  assessPriceChange,
  canTransitionPriceProposal,
  describePriceRefusal,
  type PriceProposalStatus,
} from "@/server/domain/pricing";
import { conflict, notFound, validationFailed } from "@/server/errors";
import { redactSummary } from "@/server/security/redact";

import { assertUuid, escapeLike, parseOrFail } from "./ai-agent-shared";

/**
 * Price changes by proposal (D-0047). A person proposes a new price for ONE
 * course; an administrator approves or rejects it; applying an approved
 * proposal changes exactly one column of exactly one course, and only if the
 * price is still what it was when proposed.
 *
 * No agent, job or import calls this: it needs an administrator at every step,
 * and there is no path from a model's output to a price. The only SQL that
 * writes a price is the single guarded UPDATE in `apply`.
 */

export type PriceProposalRow = typeof priceChangeProposals.$inferSelect;

export interface PriceProposalView extends PriceProposalRow {
  courseName: string;
  schoolName: string;
  schoolSlug: string;
  /** Signed basis points against the price when proposed. */
  basisPoints: number;
  large: boolean;
}

export interface CourseChoice {
  id: string;
  name: string;
  schoolName: string;
  currency: string;
  priceMinor: number;
}

const proposeSchema = z
  .object({
    courseId: z.string().max(64),
    proposedPriceMinor: z.number(),
    reason: z
      .string()
      .trim()
      .min(PRICE_LIMITS.reasonMin)
      .max(PRICE_LIMITS.reason),
  })
  .strict();

const decideSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    note: z.string().trim().max(PRICE_LIMITS.note).nullish(),
  })
  .strict();

async function addEvent(
  tx: Pick<ReturnType<typeof db>, "insert">,
  proposalId: string,
  kind: PriceProposalStatus,
  actorUserId: string,
  summary: string,
): Promise<void> {
  await tx.insert(priceChangeEvents).values({
    proposalId,
    kind,
    actorUserId,
    summary: redactSummary(summary, 300) ?? kind,
  });
}

export class PriceProposalService {
  /** Courses an administrator can propose a change for. Bounded and searchable. */
  async listCourses(actor: Actor, q?: string): Promise<CourseChoice[]> {
    requireAgentAdmin(actor);
    const term = q?.trim();
    const like = term ? `%${escapeLike(term.slice(0, 100))}%` : null;
    const rows = await db()
      .select({
        id: courses.id,
        name: courses.name,
        schoolName: schools.name,
        currency: courses.priceCurrency,
        priceMinor: courses.priceAmountMinor,
      })
      .from(courses)
      .innerJoin(schools, eq(schools.id, courses.schoolId))
      .where(
        like
          ? or(ilike(courses.name, like), ilike(schools.name, like))
          : undefined,
      )
      .orderBy(asc(schools.name), asc(courses.name))
      .limit(300);
    return rows;
  }

  async list(
    actor: Actor,
    filters: { status?: PriceProposalStatus; limit?: number } = {},
  ): Promise<PriceProposalView[]> {
    requireAgentAdmin(actor);
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
    const rows = await db()
      .select({
        proposal: priceChangeProposals,
        courseName: courses.name,
        schoolName: schools.name,
        schoolSlug: schools.slug,
      })
      .from(priceChangeProposals)
      .innerJoin(courses, eq(courses.id, priceChangeProposals.courseId))
      .innerJoin(schools, eq(schools.id, courses.schoolId))
      .where(
        filters.status
          ? eq(priceChangeProposals.status, filters.status)
          : undefined,
      )
      .orderBy(desc(priceChangeProposals.createdAt))
      .limit(limit);
    return rows.map((row) => {
      const verdict = assessPriceChange({
        currentMinor: row.proposal.currentPriceMinor,
        proposedMinor: row.proposal.proposedPriceMinor,
      });
      return {
        ...row.proposal,
        courseName: row.courseName,
        schoolName: row.schoolName,
        schoolSlug: row.schoolSlug,
        basisPoints: verdict.ok ? verdict.basisPoints : 0,
        large: verdict.ok ? verdict.large : true,
      };
    });
  }

  /** Propose a new price. Nothing changes on the course. */
  async propose(actor: Actor, params: unknown): Promise<PriceProposalRow> {
    const admin = requireAgentAdmin(actor);
    const input = parseOrFail(proposeSchema, params, "Invalid proposal.");
    assertUuid(input.courseId, "Course");

    return db().transaction(async (tx) => {
      const [course] = await tx
        .select({
          id: courses.id,
          priceMinor: courses.priceAmountMinor,
          currency: courses.priceCurrency,
        })
        .from(courses)
        .where(eq(courses.id, input.courseId))
        .for("share")
        .limit(1);
      if (!course) throw notFound("Course not found.");

      const verdict = assessPriceChange({
        currentMinor: course.priceMinor,
        proposedMinor: input.proposedPriceMinor,
      });
      if (!verdict.ok) {
        throw validationFailed(describePriceRefusal(verdict.reason), {
          reason: verdict.reason,
        });
      }

      const rows = await tx
        .insert(priceChangeProposals)
        .values({
          courseId: course.id,
          currency: course.currency,
          currentPriceMinor: course.priceMinor,
          proposedPriceMinor: input.proposedPriceMinor,
          reason:
            redactSummary(input.reason, PRICE_LIMITS.reason) ?? input.reason,
          proposedByUserId: admin.userId,
        })
        .onConflictDoNothing()
        .returning();
      if (!rows[0]) {
        throw conflict("This course already has an open price proposal.");
      }
      await addEvent(
        tx,
        rows[0].id,
        "proposed",
        admin.userId,
        `Proposed ${course.priceMinor} to ${input.proposedPriceMinor} (${course.currency}, minor units).`,
      );
      return rows[0];
    });
  }

  /** Approve or reject a proposal. A large change needs a written note. */
  async decide(
    actor: Actor,
    id: string,
    params: unknown,
  ): Promise<PriceProposalRow> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Proposal");
    const input = parseOrFail(decideSchema, params, "Invalid decision.");
    const to: PriceProposalStatus =
      input.decision === "approve" ? "approved" : "rejected";

    return db().transaction(async (tx) => {
      const proposal = await this.lock(tx, id);
      if (
        !canTransitionPriceProposal(proposal.status as PriceProposalStatus, to)
      ) {
        throw conflict("This proposal can no longer be decided.", {
          status: proposal.status,
        });
      }
      const verdict = assessPriceChange({
        currentMinor: proposal.currentPriceMinor,
        proposedMinor: proposal.proposedPriceMinor,
      });
      if (
        to === "approved" &&
        verdict.ok &&
        verdict.large &&
        (input.note?.trim().length ?? 0) < PRICE_LIMITS.reasonMin
      ) {
        throw validationFailed(
          "A large price change needs a written note of at least 10 characters.",
          { reason: "note_required" },
        );
      }
      const [row] = await tx
        .update(priceChangeProposals)
        .set({
          status: to,
          decidedByUserId: admin.userId,
          decidedAt: sql`now()`,
          decisionNote: input.note?.trim() || null,
          updatedAt: sql`now()`,
        })
        .where(eq(priceChangeProposals.id, id))
        .returning();
      await addEvent(
        tx,
        id,
        to,
        admin.userId,
        to === "approved" ? "Approved." : "Rejected.",
      );
      return row;
    });
  }

  /**
   * Make an approved price real. One guarded UPDATE of one column: it matches
   * only if the course still has the price and currency it had when proposed.
   * If not, the proposal becomes `stale` (and says so in its history) and
   * nothing is overwritten.
   */
  async apply(actor: Actor, id: string): Promise<PriceProposalRow> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Proposal");

    const outcome = await db().transaction(async (tx) => {
      const proposal = await this.lock(tx, id);
      if (
        !canTransitionPriceProposal(
          proposal.status as PriceProposalStatus,
          "applied",
        )
      ) {
        return { kind: "refused" as const, status: proposal.status };
      }

      const changed = await tx
        .update(courses)
        .set({
          priceAmountMinor: proposal.proposedPriceMinor,
          updatedAt: sql`now()`,
        })
        .where(
          and(
            eq(courses.id, proposal.courseId),
            eq(courses.priceAmountMinor, proposal.currentPriceMinor),
            eq(courses.priceCurrency, proposal.currency),
          ),
        )
        .returning({ id: courses.id });

      if (changed.length === 0) {
        await tx
          .update(priceChangeProposals)
          .set({ status: "stale", updatedAt: sql`now()` })
          .where(eq(priceChangeProposals.id, id));
        await addEvent(
          tx,
          id,
          "stale",
          admin.userId,
          "Not applied: the course's price changed after this was proposed.",
        );
        return { kind: "stale" as const };
      }

      const [row] = await tx
        .update(priceChangeProposals)
        .set({
          status: "applied",
          appliedByUserId: admin.userId,
          appliedAt: sql`now()`,
          updatedAt: sql`now()`,
        })
        .where(eq(priceChangeProposals.id, id))
        .returning();
      await addEvent(tx, id, "applied", admin.userId, "Applied to the course.");
      return { kind: "applied" as const, row };
    });

    // Thrown after the transaction has committed the `stale` mark.
    if (outcome.kind === "refused") {
      throw conflict("Only an approved proposal can be applied.", {
        status: outcome.status,
      });
    }
    if (outcome.kind === "stale") {
      throw conflict(
        "The course's price changed after this was proposed. Nothing was changed; propose again.",
        { status: "stale" },
      );
    }
    return outcome.row;
  }

  /** Take back a proposal that has not been applied. */
  async withdraw(actor: Actor, id: string): Promise<PriceProposalRow> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Proposal");
    return db().transaction(async (tx) => {
      const proposal = await this.lock(tx, id);
      if (
        !canTransitionPriceProposal(
          proposal.status as PriceProposalStatus,
          "withdrawn",
        )
      ) {
        throw conflict("This proposal can no longer be withdrawn.", {
          status: proposal.status,
        });
      }
      const [row] = await tx
        .update(priceChangeProposals)
        .set({ status: "withdrawn", updatedAt: sql`now()` })
        .where(eq(priceChangeProposals.id, id))
        .returning();
      await addEvent(tx, id, "withdrawn", admin.userId, "Withdrawn.");
      return row;
    });
  }

  /**
   * `{ action: "approve" | "reject" | "apply" | "withdraw", note? }`. One door
   * for the route; every branch is authorised and checked by the method it calls.
   */
  async act(
    actor: Actor,
    id: string,
    params: unknown,
  ): Promise<PriceProposalRow> {
    // Before the body is read: an anonymous caller is told who they are, not
    // what shape their request should have (found by the route-guard test).
    requireAgentAdmin(actor);
    const input = parseOrFail(
      z
        .object({
          action: z.enum(["approve", "reject", "apply", "withdraw"]),
          note: z.string().trim().max(PRICE_LIMITS.note).nullish(),
        })
        .strict(),
      params,
      "Unknown or invalid action.",
    );
    switch (input.action) {
      case "approve":
      case "reject":
        return this.decide(actor, id, {
          decision: input.action,
          note: input.note ?? null,
        });
      case "apply":
        return this.apply(actor, id);
      case "withdraw":
        return this.withdraw(actor, id);
    }
  }

  /** The history of one proposal, oldest first. */
  async history(actor: Actor, id: string) {
    requireAgentAdmin(actor);
    assertUuid(id, "Proposal");
    return db()
      .select()
      .from(priceChangeEvents)
      .where(eq(priceChangeEvents.proposalId, id))
      .orderBy(asc(priceChangeEvents.createdAt));
  }

  private async lock(
    tx: Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0],
    id: string,
  ): Promise<PriceProposalRow> {
    const [row] = await tx
      .select()
      .from(priceChangeProposals)
      .where(eq(priceChangeProposals.id, id))
      .for("update")
      .limit(1);
    if (!row) throw notFound("Proposal not found.");
    return row;
  }
}

export { PRICE_PROPOSAL_STATUSES };
