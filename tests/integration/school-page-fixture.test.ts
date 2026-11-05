import { randomUUID } from "node:crypto";

import { eq, like } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import { applications, courses, schools, users } from "@/server/db/schema";
import { ApplicationService } from "@/server/services/application.service";
import { AuthService } from "@/server/services/auth.service";

import {
  addFixture,
  removeFixture,
  RICH_SLUG,
} from "../e2e/fixtures/school-page-fixture-lib";

/**
 * The e2e fixture schools must be removable even after someone has applied to
 * one (exactly what a developer does when exploring the page): the
 * `applications` foreign keys to courses and schools are `restrict`, so a
 * `remove` that only deleted courses failed, and `add` (which removes first)
 * wedged the whole school-page spec until the row was deleted by hand.
 */

const auth = new AuthService();
const applicationService = new ApplicationService();
const createdUsers: string[] = [];

afterAll(async () => {
  await removeFixture();
  for (const id of createdUsers) {
    await db().delete(users).where(eq(users.id, id));
  }
});

describe("school page fixture", () => {
  it("removes the fixture schools even when an application exists for one", async () => {
    await addFixture();

    const session = await auth.register({
      email: `fixture-${randomUUID()}@example.test`,
      password: "a long enough password",
      role: "student",
      firstName: "Fixture",
      lastName: "Applicant",
    });
    createdUsers.push(session.userId);
    const [school] = await db()
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.slug, RICH_SLUG));
    const [course] = await db()
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.schoolId, school!.id))
      .limit(1);
    const actor = await auth.actorFromToken(session.token, "cookie");
    const application = await applicationService.create(actor, {
      courseId: course!.id,
      durationWeeks: 4,
    });
    expect(application.id).toBeTruthy();

    await removeFixture();

    expect(
      await db().select().from(schools).where(like(schools.slug, "zz-page-%")),
    ).toEqual([]);
    expect(
      await db()
        .select()
        .from(applications)
        .where(eq(applications.id, application.id)),
    ).toEqual([]);
  });

  it("add starts from a clean slate even over such a school (three schools)", async () => {
    await addFixture();
    await addFixture();
    expect(
      (
        await db()
          .select({ slug: schools.slug })
          .from(schools)
          .where(like(schools.slug, "zz-page-%"))
      ).length,
    ).toBe(3);
  });
});
