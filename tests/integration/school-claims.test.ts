import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { applications, courses, schools, users } from "@/server/db/schema";
import { ApplicationService } from "@/server/services/application.service";
import { AuthService } from "@/server/services/auth.service";
import { SchoolClaimsService } from "@/server/services/school-claims.service";

/**
 * A school account claims a listing, and an administrator decides (D-0022).
 *
 * Tested through `actorFromToken`, the path every request takes, because
 * the point is what a signed-in account can actually DO before and after a
 * decision, not what a table row says.
 */

const auth = new AuthService();
const claims = new SchoolClaimsService();
const applicationsService = new ApplicationService();

const adminId = randomUUID();
const admin: Actor = {
  kind: "user",
  userId: adminId,
  role: "admin",
  schoolIds: [],
  guardedStudentIds: [],
};

const created: string[] = [adminId];
let schoolId: string;
let schoolToken: string;
let applicationId: string;

beforeAll(async () => {
  await db()
    .insert(users)
    .values({
      id: adminId,
      email: `claims-admin-${adminId}@example.test`,
      role: "admin",
      status: "active",
    });

  const [course] = await db()
    .select({ id: courses.id, schoolId: courses.schoolId })
    .from(courses)
    .innerJoin(schools, eq(schools.id, courses.schoolId))
    .where(eq(courses.status, "published"))
    .limit(1);
  schoolId = course.schoolId;

  // A submitted application at that school, for the claimant to try to see.
  const student = await auth.register({
    email: `claims-student-${randomUUID()}@example.test`,
    password: "a long enough password",
    role: "student",
    firstName: "Claim",
    lastName: "Student",
  });
  created.push(student.userId);
  const studentActor = await auth.actorFromToken(student.token, "cookie");
  applicationId = (
    await applicationsService.create(studentActor, {
      courseId: course.id,
      durationWeeks: 4,
    })
  ).id;
  await applicationsService.transition(
    studentActor,
    applicationId,
    "submitted",
  );

  const school = await auth.register({
    email: `claims-school-${randomUUID()}@example.test`,
    password: "a long enough password",
    role: "school",
    firstName: "Claim",
    lastName: "Staff",
    schoolId,
  });
  created.push(school.userId);
  schoolToken = school.token;
});

afterAll(async () => {
  await db().delete(applications).where(eq(applications.id, applicationId));
  await db().delete(users).where(inArray(users.id, created));
});

async function schoolActor(): Promise<Actor> {
  return auth.actorFromToken(schoolToken, "cookie");
}

describe("a school claim", () => {
  it("grants nothing while pending", async () => {
    const actor = await schoolActor();
    expect(actor.kind === "user" && actor.schoolIds).toEqual([]);
    await expect(
      applicationsService.getById(actor, applicationId),
    ).rejects.toMatchObject({ code: "not_found" });

    // The account can see its own claim and why it has nothing yet.
    const mine = await claims.listForActor(actor);
    expect(mine.map((c) => [c.school.id, c.status])).toEqual([
      [schoolId, "pending"],
    ]);
    expect(mine[0].claimant).toBeNull();
  });

  it("is listed for administrators, and only for them", async () => {
    const pending = await claims.listPending(admin);
    const mine = pending.find(
      (c) => c.school.id === schoolId && c.status === "pending",
    );
    expect(mine?.claimant?.email).toMatch(/^claims-school-/);

    await expect(claims.listPending(await schoolActor())).rejects.toMatchObject(
      {
        code: "forbidden",
      },
    );
  });

  it("gives access once approved, and takes it away when rejected", async () => {
    const [claim] = await claims.listForActor(await schoolActor());

    // Only an administrator decides; the claimant cannot approve itself.
    await expect(
      claims.decide(await schoolActor(), claim.id, { decision: "approve" }),
    ).rejects.toMatchObject({ code: "forbidden" });

    const approved = await claims.decide(admin, claim.id, {
      decision: "approve",
    });
    expect(approved.status).toBe("active");
    expect(approved.decidedAt).not.toBeNull();

    // The same session, next request: now it is the school's.
    const actor = await schoolActor();
    expect(actor.kind === "user" && actor.schoolIds).toEqual([schoolId]);
    await expect(
      applicationsService.getById(actor, applicationId),
    ).resolves.toBeDefined();

    // Revoked: gone on the very next request, no sign-out needed.
    await claims.decide(admin, claim.id, { decision: "reject" });
    await expect(
      applicationsService.getById(await schoolActor(), applicationId),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("refuses a malformed decision or an unknown claim", async () => {
    const [claim] = await claims.listForActor(await schoolActor());
    await expect(
      claims.decide(admin, claim.id, { decision: "maybe" }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    for (const id of ["not-a-uuid", randomUUID()]) {
      await expect(
        claims.decide(admin, id, { decision: "approve" }),
      ).rejects.toMatchObject({ code: "not_found" });
    }
  });
});
