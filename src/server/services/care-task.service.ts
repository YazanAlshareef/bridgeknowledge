import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";

import {
  requireAgentAdmin,
  requireAgentRuntime,
} from "@/server/auth/ai-agent-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applicationJourneySteps,
  applications,
  careTaskEvents,
  careTasks,
  users,
} from "@/server/db/schema";
import {
  CARE_APPLICATION_STATUSES,
  CARE_LIMITS,
  assessStep,
  draftCheckIn,
  type CareTaskKind,
  type CareTaskStatus,
} from "@/server/domain/student-care";
import { conflict, notFound } from "@/server/errors";

import { assertUuid, parseOrFail } from "./ai-agent-shared";

/**
 * Student Care (D-0048). The scan opens a task when a journey step has stalled
 * or stayed blocked; staff close it. The scan reads journey steps and writes
 * care tasks and nothing else: it changes no application, contacts nobody, and
 * the suggested message is fixed wording with no personal detail.
 */

export type CareTaskRow = typeof careTasks.$inferSelect;

export interface CareTaskView extends CareTaskRow {
  applicationReference: string;
}

const closeSchema = z
  .object({
    action: z.enum(["done", "dismiss"]),
    note: z.string().trim().max(CARE_LIMITS.note).nullish(),
  })
  .strict();

export interface ScanResult {
  opened: number;
  movedOn: number;
  open: number;
}

export class CareTaskService {
  async list(
    actor: Actor,
    filters: { status?: CareTaskStatus; limit?: number } = {},
  ): Promise<CareTaskView[]> {
    requireAgentAdmin(actor);
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
    const rows = await db()
      .select({
        task: careTasks,
        applicationReference: applications.reference,
      })
      .from(careTasks)
      .innerJoin(applications, eq(applications.id, careTasks.applicationId))
      .where(filters.status ? eq(careTasks.status, filters.status) : undefined)
      .orderBy(desc(careTasks.createdAt))
      .limit(limit);
    return rows.map((r) => ({
      ...r.task,
      applicationReference: r.applicationReference,
    }));
  }

  /** A person closes a task: done (they checked in) or dismissed (not needed). */
  async close(actor: Actor, id: string, input: unknown): Promise<CareTaskRow> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Care task");
    const { action, note } = parseOrFail(
      closeSchema,
      input,
      "Invalid care task action.",
    );
    const status: CareTaskStatus = action === "done" ? "done" : "dismissed";
    return db().transaction(async (tx) => {
      const [task] = await tx
        .update(careTasks)
        .set({
          status,
          closedAt: sql`now()`,
          closedNote: note || null,
          closedByUserId: admin.userId,
        })
        .where(and(eq(careTasks.id, id), eq(careTasks.status, "open")))
        .returning();
      if (!task) {
        const [existing] = await tx
          .select({ id: careTasks.id })
          .from(careTasks)
          .where(eq(careTasks.id, id));
        if (!existing) throw notFound("Care task not found.");
        throw conflict("This care task is already closed.");
      }
      await tx.insert(careTaskEvents).values({
        taskId: id,
        kind: status,
        actorUserId: admin.userId,
        summary: `Closed as ${status}.`,
      });
      return task;
    });
  }

  /**
   * The scheduled scan. Opens a task for each step that needs one and closes
   * tasks whose step has since moved on. Safe to run every few minutes: an open
   * task already exists for a step, so it adds nothing twice.
   */
  async scan(
    actor: Actor,
    now: Date,
    rowCap: number = CARE_LIMITS.scanRows,
  ): Promise<ScanResult> {
    requireAgentRuntime(actor);
    const cutoff = new Date(
      now.getTime() - CARE_LIMITS.blockedDays * 24 * 60 * 60 * 1000,
    );
    const steps = await db()
      .select({
        applicationId: applicationJourneySteps.applicationId,
        stage: applicationJourneySteps.stage,
        status: applicationJourneySteps.status,
        updatedAt: applicationJourneySteps.updatedAt,
        locale: users.preferredLocale,
      })
      .from(applicationJourneySteps)
      .innerJoin(
        applications,
        eq(applications.id, applicationJourneySteps.applicationId),
      )
      .innerJoin(users, eq(users.id, applications.studentUserId))
      .where(
        and(
          inArray(applicationJourneySteps.status, ["in_progress", "blocked"]),
          lte(applicationJourneySteps.updatedAt, cutoff),
          inArray(applications.status, [...CARE_APPLICATION_STATUSES]),
        ),
      )
      .orderBy(asc(applicationJourneySteps.updatedAt))
      .limit(rowCap);
    // A full page means there may be more stalled steps than we looked at.
    const truncated = steps.length >= rowCap;

    const wanted = new Set<string>();
    let opened = 0;
    for (const step of steps) {
      const kind: CareTaskKind | null = assessStep({
        status: step.status,
        updatedAt: step.updatedAt,
        now,
      });
      if (!kind) continue;
      wanted.add(`${step.applicationId}:${step.stage}:${kind}`);
      if (opened >= CARE_LIMITS.perScan) continue;
      const inserted = await db().transaction(async (tx) => {
        const [task] = await tx
          .insert(careTasks)
          .values({
            applicationId: step.applicationId,
            stage: step.stage,
            kind,
            draft: draftCheckIn(
              step.stage,
              kind,
              step.locale === "ar" ? "ar" : "en",
            ),
          })
          .onConflictDoNothing()
          .returning({ id: careTasks.id });
        if (!task) return false;
        await tx.insert(careTaskEvents).values({
          taskId: task.id,
          kind: "opened",
          actorUserId: null,
          summary: `Opened: ${step.stage} ${kind === "blocked_stage" ? "blocked" : "stalled"}.`,
        });
        return true;
      });
      if (inserted) opened += 1;
    }

    // Close open tasks whose step no longer needs a person. Absence from the
    // list above only proves that when the list was not cut short, so a long
    // backlog delays closing; it never closes a step that is still stalled.
    const open = await db()
      .select({
        id: careTasks.id,
        applicationId: careTasks.applicationId,
        stage: careTasks.stage,
        kind: careTasks.kind,
      })
      .from(careTasks)
      .where(eq(careTasks.status, "open"))
      .limit(2000);
    let movedOn = 0;
    for (const task of truncated ? [] : open) {
      if (wanted.has(`${task.applicationId}:${task.stage}:${task.kind}`)) {
        continue;
      }
      const closed = await db().transaction(async (tx) => {
        const [row] = await tx
          .update(careTasks)
          .set({
            status: "done",
            closedAt: sql`now()`,
            closedNote: "The stage moved on.",
          })
          .where(and(eq(careTasks.id, task.id), eq(careTasks.status, "open")))
          .returning({ id: careTasks.id });
        if (!row) return false;
        await tx.insert(careTaskEvents).values({
          taskId: task.id,
          kind: "moved_on",
          actorUserId: null,
          summary: "Closed by the scan: the stage no longer needs a check-in.",
        });
        return true;
      });
      if (closed) movedOn += 1;
    }
    return { opened, movedOn, open: open.length - movedOn };
  }
}
