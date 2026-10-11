import { randomBytes } from "node:crypto";

import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import { requireUser, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { supportCases, users } from "@/server/db/schema";
import {
  SUPPORT_CASE_STATUSES,
  SUPPORT_LIMITS as L,
  canTransitionCase,
} from "@/server/domain/knowledge";
import { AppError, conflict, notFound } from "@/server/errors";
import { redactSummary } from "@/server/security/redact";
import { consumeAttempt, type RateLimit } from "@/server/security/rate-limit";

import { assertUuid, parseOrFail } from "./ai-agent-shared";
import { ApplicationService } from "./application.service";

/**
 * Support cases (D-0038): a question the site could not settle, handed to staff.
 * Only the person it is about creates one, and only they (and administrators)
 * can read it. An application can be attached only if the creator could open it
 * themselves, so a case can never be a way to reach someone else's application.
 */

const CASE_LIMIT: RateLimit = {
  limit: 5,
  windowMs: 10 * 60 * 1000,
  message: "Too many support requests. Wait a few minutes.",
};

const createSchema = z
  .object({
    message: z.string().trim().min(3).max(L.message),
    applicationId: z.uuid().optional(),
    locale: z.enum(["en", "ar"]).default("en"),
  })
  .strict();

const updateSchema = z
  .object({
    status: z.enum(SUPPORT_CASE_STATUSES).optional(),
    resolutionNote: z.string().trim().min(1).max(L.note).optional(),
    assignToMe: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field.");

export type SupportCase = typeof supportCases.$inferSelect;

/** What the person who wrote a request may see of it. No staff or user ids. */
export type MyCase = Pick<
  SupportCase,
  | "id"
  | "reference"
  | "subject"
  | "message"
  | "locale"
  | "status"
  | "resolutionNote"
  | "applicationId"
  | "createdAt"
  | "updatedAt"
  | "resolvedAt"
>;

const applications = new ApplicationService();

function newReference(): string {
  // Crockford-ish base32 without look-alikes; 8 chars is ~40 bits.
  const alphabet = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
  const bytes = randomBytes(8);
  return `SUP-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")}`;
}

export class SupportCaseService {
  async create(actor: Actor, params: unknown): Promise<MyCase> {
    const user = requireUser(actor);
    const input = parseOrFail(createSchema, params, "Invalid support request.");
    await consumeAttempt(`support-case:${user.userId}`, CASE_LIMIT);

    if (input.applicationId) {
      // The application service applies its own access rules; a missing one and
      // someone else's both come back as not found.
      await applications.getById(actor, input.applicationId);
    }
    // Card numbers, tokens and the like are masked before storage. A person's
    // ordinary words are kept: staff need them to help.
    const message = redactSummary(input.message, L.message)!;
    const subject = redactSummary(message.split("\n")[0], L.subject)!;

    for (let attempt = 0; attempt < 3; attempt++) {
      const [row] = await db()
        .insert(supportCases)
        .values({
          reference: newReference(),
          userId: user.userId,
          applicationId: input.applicationId ?? null,
          subject,
          message,
          locale: input.locale,
        })
        .onConflictDoNothing({ target: supportCases.reference })
        .returning();
      if (row) return this.forAuthor(actor, row);
    }
    throw conflict("Could not create the request. Try again.");
  }

  async listMine(actor: Actor): Promise<MyCase[]> {
    const user = requireUser(actor);
    const rows = await db()
      .select()
      .from(supportCases)
      .where(eq(supportCases.userId, user.userId))
      .orderBy(desc(supportCases.createdAt))
      .limit(50);
    return Promise.all(rows.map((row) => this.forAuthor(actor, row)));
  }

  async getMine(actor: Actor, id: string): Promise<MyCase> {
    const user = requireUser(actor);
    assertUuid(id, "Support request");
    const [row] = await db()
      .select()
      .from(supportCases)
      .where(
        and(eq(supportCases.id, id), eq(supportCases.userId, user.userId)),
      );
    // Someone else's case is "not found", never "forbidden".
    if (!row) throw notFound("Support request not found.");
    return this.forAuthor(actor, row);
  }

  /**
   * What the author may see NOW. Attaching an application was allowed because
   * they could open it then; if they can no longer (a guardianship ended, an
   * agent link was revoked) the staff reply, which may speak about that
   * application, and the link to it are withheld.
   */
  private async forAuthor(actor: Actor, row: SupportCase): Promise<MyCase> {
    const mine: MyCase = {
      id: row.id,
      reference: row.reference,
      subject: row.subject,
      message: row.message,
      locale: row.locale,
      status: row.status,
      resolutionNote: row.resolutionNote,
      applicationId: row.applicationId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      resolvedAt: row.resolvedAt,
    };
    if (!row.applicationId) return mine;
    try {
      await applications.getById(actor, row.applicationId);
      return mine;
    } catch (error) {
      if (
        error instanceof AppError &&
        (error.code === "not_found" || error.code === "forbidden")
      ) {
        return { ...mine, resolutionNote: null, applicationId: null };
      }
      throw error;
    }
  }

  async listAll(actor: Actor, status?: string) {
    requireAgentAdmin(actor);
    const filter = parseOrFail(
      z.enum(SUPPORT_CASE_STATUSES).optional(),
      status,
      "Invalid status filter.",
    );
    return db()
      .select({ case: supportCases, email: users.email })
      .from(supportCases)
      .innerJoin(users, eq(users.id, supportCases.userId))
      .where(filter ? eq(supportCases.status, filter) : undefined)
      .orderBy(desc(supportCases.createdAt))
      .limit(200);
  }

  async update(
    actor: Actor,
    id: string,
    params: unknown,
  ): Promise<SupportCase> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Support request");
    const input = parseOrFail(updateSchema, params, "Invalid update.");
    return db().transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(supportCases)
        .where(eq(supportCases.id, id))
        .for("update");
      if (!current) throw notFound("Support request not found.");
      if (input.status && !canTransitionCase(current.status, input.status)) {
        throw conflict(
          `A ${current.status} request cannot become ${input.status}.`,
        );
      }
      const next = input.status ?? current.status;
      const finished = next === "resolved" || next === "closed";
      const [row] = await tx
        .update(supportCases)
        .set({
          status: next,
          resolutionNote: input.resolutionNote ?? current.resolutionNote,
          assignedToUserId: input.assignToMe
            ? admin.userId
            : current.assignedToUserId,
          resolvedAt: finished ? (current.resolvedAt ?? sql`now()`) : null,
          updatedAt: sql`now()`,
        })
        .where(eq(supportCases.id, id))
        .returning();
      return row;
    });
  }
}
