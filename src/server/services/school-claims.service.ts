import { cityNameAr } from "@/server/domain/city-names-ar";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { requireRole, requireUser, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  cities,
  countries,
  schoolMemberships,
  schools,
  users,
} from "@/server/db/schema";
import { notFound, validationFailed } from "@/server/errors";
import { logSecurityEvent } from "@/server/security/security-log";

export type ClaimStatus = "pending" | "active" | "rejected";

export interface SchoolClaim {
  id: string;
  status: ClaimStatus;
  createdAt: Date;
  decidedAt: Date | null;
  school: {
    id: string;
    name: string;
    cityNameEn: string;
    cityNameAr: string | null;
    countryNameEn: string;
    countryNameAr: string | null;
  };
  /** Who made the claim. Only filled for an administrator's view. */
  claimant: { email: string } | null;
}

const decisionSchema = z
  .object({ decision: z.enum(["approve", "reject"]) })
  .strict();

/**
 * Claims by school accounts to act for a listed school, and the decisions
 * on them (D-0022).
 *
 * A claim is a `school_memberships` row. It grants nothing while `pending`:
 * `AuthService` builds an actor's `schoolIds` from `active` rows only, and
 * every school-side permission reads that list. An administrator approves or
 * rejects; approving is what lets the account see and answer applications.
 */
export class SchoolClaimsService {
  /** The actor's own claims, newest first, so a school account can see why
   * it has no applications yet. */
  async listForActor(actor: Actor): Promise<SchoolClaim[]> {
    const user = requireUser(actor);
    return this.select(eq(schoolMemberships.userId, user.userId), false);
  }

  /** Claims waiting for a decision, oldest first. Administrators only. */
  async listPending(actor: Actor): Promise<SchoolClaim[]> {
    requireRole(actor, "admin");
    return this.select(eq(schoolMemberships.status, "pending"), true);
  }

  /**
   * Approve or reject a claim. Administrators only.
   *
   * Any claim can be decided again: approving a rejected one corrects a
   * mistake, and rejecting an active one revokes access the moment the
   * account's next request builds its actor (sessions read memberships on
   * every request, not once at sign-in).
   */
  async decide(
    actor: Actor,
    claimId: string,
    params: unknown,
  ): Promise<SchoolClaim> {
    const admin = requireRole(actor, "admin");
    if (!z.uuid().safeParse(claimId).success) {
      throw notFound("Claim not found.");
    }
    const parsed = decisionSchema.safeParse(params);
    if (!parsed.success) {
      throw validationFailed('Send { "decision": "approve" | "reject" }.');
    }

    const [updated] = await db()
      .update(schoolMemberships)
      .set({
        status: parsed.data.decision === "approve" ? "active" : "rejected",
        decidedAt: new Date(),
        decidedByUserId: admin.userId,
      })
      .where(eq(schoolMemberships.id, claimId))
      .returning({ id: schoolMemberships.id });
    if (!updated) throw notFound("Claim not found.");
    logSecurityEvent("claim_decided", {
      userId: admin.userId,
      reason: parsed.data.decision,
    });

    const [claim] = await this.select(eq(schoolMemberships.id, claimId), true);
    return claim;
  }

  private async select(
    where: ReturnType<typeof eq>,
    withClaimant: boolean,
  ): Promise<SchoolClaim[]> {
    const rows = await db()
      .select({
        id: schoolMemberships.id,
        status: schoolMemberships.status,
        createdAt: schoolMemberships.createdAt,
        decidedAt: schoolMemberships.decidedAt,
        schoolId: schools.id,
        schoolName: schools.name,
        cityNameEn: cities.nameEn,
        citySlug: cities.slug,
        cityNameAr: cities.nameAr,
        countryNameEn: countries.nameEn,
        countryNameAr: countries.nameAr,
        email: users.email,
      })
      .from(schoolMemberships)
      .innerJoin(schools, eq(schools.id, schoolMemberships.schoolId))
      .innerJoin(cities, eq(cities.id, schools.cityId))
      .innerJoin(countries, eq(countries.code, cities.countryCode))
      .innerJoin(users, eq(users.id, schoolMemberships.userId))
      .where(where)
      .orderBy(
        withClaimant
          ? asc(schoolMemberships.createdAt)
          : desc(schoolMemberships.createdAt),
      );

    return rows.map((row) => ({
      id: row.id,
      status: row.status as ClaimStatus,
      createdAt: row.createdAt,
      decidedAt: row.decidedAt,
      school: {
        id: row.schoolId,
        name: row.schoolName,
        cityNameEn: row.cityNameEn,
        cityNameAr: cityNameAr(row.citySlug, row.cityNameAr),
        countryNameEn: row.countryNameEn,
        countryNameAr: row.countryNameAr,
      },
      claimant: withClaimant ? { email: row.email } : null,
    }));
  }
}
