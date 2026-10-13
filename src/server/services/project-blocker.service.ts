import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";

import type { Actor } from "@/server/auth/context";
import {
  requireAgentAdmin,
  requireAgentMonitoringReader,
} from "@/server/auth/ai-agent-access";
import { db } from "@/server/db/client";
import { projectBlockers } from "@/server/db/schema";
import {
  BLOCKER_BLOCKS,
  BLOCKER_CATEGORIES,
  BLOCKER_STATUSES,
  isOpenBlocker,
  type BlockerStatus,
} from "@/server/domain/agent-runtime";
import { KNOWN_BLOCKERS } from "@/server/domain/blockers";
import { notFound } from "@/server/errors";

import { assertUuid, escapeLike, parseOrFail } from "./ai-agent-shared";

/**
 * The blocker register (D-0046): what is missing, why, what keeps going, and
 * who must act. The known blockers are seeded once by key; after that the row
 * is the truth, and only an administrator changes it. Re-running the seed never
 * reopens a blocker someone resolved.
 */

export type BlockerRow = typeof projectBlockers.$inferSelect;

const OPEN_STATUSES = [
  "open",
  "workaround_available",
  "waiting_for_owner",
  "waiting_for_provider",
] as const;

function requireAdminOrSystem(actor: Actor): void {
  requireAgentMonitoringReader(actor);
}

const statusSchema = z
  .object({
    status: z.enum(BLOCKER_STATUSES),
    note: z.string().trim().max(500).nullish(),
  })
  .strict();

const createSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    category: z.enum(BLOCKER_CATEGORIES),
    description: z.string().trim().min(1).max(2000),
    affected: z.string().trim().min(1).max(500),
    missing: z.string().trim().min(1).max(1000),
    whyNeeded: z.string().trim().min(1).max(1000),
    canContinue: z.string().trim().min(1).max(1000),
    proposedResolution: z.string().trim().max(1000).nullish(),
    blocks: z.array(z.enum(BLOCKER_BLOCKS)).max(4).default([]),
    ownerAction: z.string().trim().min(1).max(1000),
  })
  .strict();

export interface BlockerFilters {
  status?: BlockerStatus;
  category?: string;
  /** Matches the key, title, description, affected area and missing item. */
  q?: string;
  openOnly?: boolean;
}

export class ProjectBlockerService {
  /** Insert any known blocker whose key is missing. Never edits an existing row. */
  async ensureKnown(actor: Actor): Promise<number> {
    requireAdminOrSystem(actor);
    const rows = await db()
      .insert(projectBlockers)
      .values(
        KNOWN_BLOCKERS.map((b) => ({
          key: b.key,
          title: b.title,
          category: b.category,
          description: b.description,
          affected: b.affected,
          missing: b.missing,
          whyNeeded: b.whyNeeded,
          canContinue: b.canContinue,
          proposedResolution: b.proposedResolution,
          blocks: [...b.blocks],
          ownerAction: b.ownerAction,
          status: b.status,
        })),
      )
      .onConflictDoNothing({ target: projectBlockers.key })
      .returning({ id: projectBlockers.id });
    return rows.length;
  }

  async list(
    actor: Actor,
    filters: BlockerFilters = {},
  ): Promise<BlockerRow[]> {
    requireAdminOrSystem(actor);
    const term = filters.q?.trim();
    const like = term ? `%${escapeLike(term.slice(0, 100))}%` : null;
    return db()
      .select()
      .from(projectBlockers)
      .where(
        and(
          filters.status
            ? eq(projectBlockers.status, filters.status)
            : undefined,
          filters.openOnly
            ? inArray(projectBlockers.status, [...OPEN_STATUSES])
            : undefined,
          filters.category
            ? eq(projectBlockers.category, filters.category)
            : undefined,
          like
            ? or(
                ilike(projectBlockers.title, like),
                ilike(projectBlockers.description, like),
                ilike(projectBlockers.affected, like),
                ilike(projectBlockers.missing, like),
                ilike(projectBlockers.key, like),
              )
            : undefined,
        ),
      )
      .orderBy(asc(projectBlockers.key));
  }

  async get(actor: Actor, id: string): Promise<BlockerRow> {
    requireAdminOrSystem(actor);
    assertUuid(id, "Blocker");
    const [row] = await db()
      .select()
      .from(projectBlockers)
      .where(eq(projectBlockers.id, id))
      .limit(1);
    if (!row) throw notFound("Blocker not found.");
    return row;
  }

  async openCount(actor: Actor): Promise<number> {
    requireAdminOrSystem(actor);
    const [row] = await db()
      .select({ n: count() })
      .from(projectBlockers)
      .where(inArray(projectBlockers.status, [...OPEN_STATUSES]));
    return row?.n ?? 0;
  }

  /** An administrator moves a blocker to a new status, with an optional note. */
  async setStatus(
    actor: Actor,
    id: string,
    params: unknown,
  ): Promise<BlockerRow> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Blocker");
    const input = parseOrFail(statusSchema, params, "Invalid status.");
    const finished = !isOpenBlocker(input.status);
    const [row] = await db()
      .update(projectBlockers)
      .set({
        status: input.status,
        statusNote: input.note?.trim() || null,
        resolvedAt: finished ? sql`now()` : null,
        updatedAt: sql`now()`,
        updatedByUserId: admin.userId,
      })
      .where(eq(projectBlockers.id, id))
      .returning();
    if (!row) throw notFound("Blocker not found.");
    return row;
  }

  /** Add a blocker found later. The next free BLK number is assigned. */
  async create(actor: Actor, params: unknown): Promise<BlockerRow> {
    const admin = requireAgentAdmin(actor);
    const input = parseOrFail(createSchema, params, "Invalid blocker.");
    return db().transaction(async (tx) => {
      // Serialise numbering so two additions cannot take the same key.
      await tx.execute(sql`select pg_advisory_xact_lock(71040462)`);
      const [last] = await tx
        .select({ key: projectBlockers.key })
        .from(projectBlockers)
        // Longest key first, so BLK-1000 sorts above BLK-999 (text order would not).
        .orderBy(
          sql`length(${projectBlockers.key}) desc`,
          desc(projectBlockers.key),
        )
        .limit(1);
      const next = (last ? Number(last.key.slice(4)) : 0) + 1;
      const [row] = await tx
        .insert(projectBlockers)
        .values({
          key: `BLK-${String(next).padStart(3, "0")}`,
          title: input.title,
          category: input.category,
          description: input.description,
          affected: input.affected,
          missing: input.missing,
          whyNeeded: input.whyNeeded,
          canContinue: input.canContinue,
          proposedResolution: input.proposedResolution?.trim() || null,
          blocks: input.blocks,
          ownerAction: input.ownerAction,
          status: "open",
          updatedByUserId: admin.userId,
        })
        .returning();
      return row;
    });
  }
}
