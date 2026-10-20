import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { requireRole, requireUser, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { dataRequests, users } from "@/server/db/schema";
import {
  DATA_REQUEST_TYPES,
  type DataRequestStatus,
  type DataRequestType,
} from "@/server/domain/enums";
import { conflict, notFound, validationFailed } from "@/server/errors";
import { consumeAttempt, type RateLimit } from "@/server/security/rate-limit";
import { logSecurityEvent } from "@/server/security/security-log";

/**
 * A person's requests about their own data: a copy of it, or its deletion
 * (PDPL; `docs/SECURITY.md`).
 *
 * This service records and tracks the request. It does not erase anything: an
 * administrator decides what can be removed (an application a school already
 * holds may have to stay) and tells the person what was done, in the
 * resolution note. Until a fulfilment tool exists, that work is done by hand
 * and is listed in `docs/TASKS.md`.
 */

export interface DataRequest {
  id: string;
  type: DataRequestType;
  status: DataRequestStatus;
  note: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
  resolutionNote: string | null;
}

/** An administrator's view also names who asked. */
export interface DataRequestForAdmin extends DataRequest {
  userId: string | null;
  email: string | null;
}

/** A handful a day is a person; more is a script. */
const REQUEST_LIMIT: RateLimit = {
  limit: 10,
  windowMs: 24 * 60 * 60 * 1000,
  message: "Too many requests. Try again tomorrow.",
};

const createSchema = z
  .object({
    type: z.enum(DATA_REQUEST_TYPES),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

const resolveSchema = z
  .object({
    status: z.enum(["completed", "declined"]),
    resolutionNote: z.string().trim().min(1).max(1000),
  })
  .strict();

const COLUMNS = {
  id: dataRequests.id,
  type: dataRequests.type,
  status: dataRequests.status,
  note: dataRequests.note,
  createdAt: dataRequests.createdAt,
  resolvedAt: dataRequests.resolvedAt,
  resolutionNote: dataRequests.resolutionNote,
};

export class DataRequestsService {
  /** Ask for a copy of your data, or for it to be deleted. */
  async create(actor: Actor, params: unknown): Promise<DataRequest> {
    const user = requireUser(actor);
    const parsed = createSchema.safeParse(params);
    if (!parsed.success) {
      throw validationFailed(
        'Send { "type": "export" | "deletion", "note"?: string }.',
        parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      );
    }

    await consumeAttempt(`data-request:${user.userId}`, REQUEST_LIMIT);

    try {
      const [created] = await db()
        .insert(dataRequests)
        .values({
          userId: user.userId,
          type: parsed.data.type,
          note: parsed.data.note || null,
        })
        .returning(COLUMNS);
      logSecurityEvent("data_request_created", {
        userId: user.userId,
        reason: parsed.data.type,
      });
      return created;
    } catch (caught) {
      if (isOpenRequestConflict(caught)) {
        throw conflict(
          parsed.data.type === "deletion"
            ? "You already have an open deletion request."
            : "You already have an open request for a copy of your data.",
        );
      }
      throw caught;
    }
  }

  /** The caller's own requests, newest first. */
  async listMine(actor: Actor): Promise<DataRequest[]> {
    const user = requireUser(actor);
    return db()
      .select(COLUMNS)
      .from(dataRequests)
      .where(eq(dataRequests.userId, user.userId))
      .orderBy(desc(dataRequests.createdAt));
  }

  /** Requests still waiting, oldest first. Administrators only. */
  async listOpen(actor: Actor): Promise<DataRequestForAdmin[]> {
    requireRole(actor, "admin");
    return db()
      .select({
        ...COLUMNS,
        userId: dataRequests.userId,
        email: users.email,
      })
      .from(dataRequests)
      .leftJoin(users, eq(users.id, dataRequests.userId))
      .where(eq(dataRequests.status, "open"))
      .orderBy(asc(dataRequests.createdAt));
  }

  /**
   * Record how a request ended. Administrators only. The note is shown to the
   * person, so it says what was done or why nothing was.
   */
  async resolve(
    actor: Actor,
    id: string,
    params: unknown,
  ): Promise<DataRequest> {
    const admin = requireRole(actor, "admin");
    if (!z.uuid().safeParse(id).success) {
      throw notFound("Request not found.");
    }
    const parsed = resolveSchema.safeParse(params);
    if (!parsed.success) {
      throw validationFailed(
        'Send { "status": "completed" | "declined", "resolutionNote": string }.',
      );
    }

    const [updated] = await db()
      .update(dataRequests)
      .set({
        status: parsed.data.status,
        resolvedAt: new Date(),
        resolvedByUserId: admin.userId,
        resolutionNote: parsed.data.resolutionNote,
      })
      // Only an open request can be resolved; a second click is a 404, not a
      // second resolution over the first.
      .where(and(eq(dataRequests.id, id), eq(dataRequests.status, "open")))
      .returning(COLUMNS);
    if (!updated) throw notFound("Request not found.");
    return updated;
  }
}

/** Postgres names the violated index on the error's cause chain. */
function isOpenRequestConflict(error: unknown): boolean {
  for (
    let current: unknown = error;
    current && typeof current === "object";
    current = (current as { cause?: unknown }).cause
  ) {
    const record = current as { constraint_name?: string; code?: string };
    if (
      record.code === "23505" &&
      record.constraint_name === "data_requests_one_open_per_type"
    ) {
      return true;
    }
  }
  return false;
}
