import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { anonymousActor, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { schools, shortlistItems, users } from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { SchoolSearchService } from "@/server/services/school-search.service";
import { ShortlistService } from "@/server/services/shortlist.service";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

/**
 * The comparison page's data: one column per saved school, in the order the
 * user saved them, built by the same query as a search result.
 */

const shortlist = new ShortlistService();
const search = new SchoolSearchService();

const ownerId = randomUUID();
const otherId = randomUUID();
const draftSchoolId = randomUUID();

const actor = (
  userId: string,
  role: "student" | "parent" | "agent" | "school" | "admin" = "student",
): Actor => ({
  kind: "user",
  userId,
  role,
  schoolIds: [],
  guardedStudentIds: [],
});

let listed: SchoolSearchResult[];

beforeAll(async () => {
  await db()
    .insert(users)
    .values([
      {
        id: ownerId,
        email: `compare-${ownerId}@example.test`,
        role: "student",
        status: "active",
      },
      {
        id: otherId,
        email: `compare-${otherId}@example.test`,
        role: "student",
        status: "active",
      },
    ]);

  listed = (await search.search(anonymousActor, { pageSize: 3 })).data;
  expect(listed.length).toBe(3);

  // A school that exists but is not published. `add` refuses to save one, so
  // the row goes in directly: it stands for a school that was published when
  // it was saved and has been taken down since.
  await db()
    .insert(schools)
    .values({
      id: draftSchoolId,
      slug: `compare-draft-${draftSchoolId}`,
      name: "Draft Compare School",
      cityId: listed[0].city.id,
      status: "draft",
    });
});

afterAll(async () => {
  await db()
    .delete(shortlistItems)
    .where(inArray(shortlistItems.userId, [ownerId, otherId]));
  await db()
    .delete(users)
    .where(inArray(users.id, [ownerId, otherId]));
  await db().delete(schools).where(eq(schools.id, draftSchoolId));
});

describe("ShortlistService.compare", () => {
  it("requires a signed-in user", async () => {
    await expect(shortlist.compare(anonymousActor)).rejects.toThrow(AppError);
  });

  it("returns one column per saved school, in the order saved", async () => {
    const [a, b] = [listed[1], listed[0]];
    await shortlist.add(actor(ownerId), { schoolId: a.id });
    await shortlist.add(actor(ownerId), { schoolId: b.id });

    const compared = await shortlist.compare(actor(ownerId));
    expect(compared.map((s) => s.id)).toEqual([a.id, b.id]);

    // Same object the search returns: a column says what the card said.
    expect(compared[1]).toEqual(b);
  });

  it("shows a school saved for two courses once", async () => {
    const school = listed[2];
    const courses = (await search.getBySlug(anonymousActor, school.slug))
      .courses;
    expect(courses.length).toBeGreaterThan(1);

    await shortlist.add(actor(otherId), {
      schoolId: school.id,
      courseId: courses[0].id,
    });
    await shortlist.add(actor(otherId), {
      schoolId: school.id,
      courseId: courses[1].id,
    });

    expect((await shortlist.list(actor(otherId))).length).toBe(2);
    expect((await shortlist.compare(actor(otherId))).map((s) => s.id)).toEqual([
      school.id,
    ]);
  });

  it("never includes another user's saved schools", async () => {
    const ownerIds = (await shortlist.compare(actor(ownerId))).map((s) => s.id);
    expect(ownerIds).not.toContain(listed[2].id);
  });

  it("drops a saved school that is no longer published", async () => {
    await db()
      .insert(shortlistItems)
      .values({ userId: ownerId, schoolId: draftSchoolId });

    // Still on the list (the user saved it), but not compared as though its
    // facts were current.
    const savedIds = (await shortlist.list(actor(ownerId))).map(
      (e) => e.school.id,
    );
    expect(savedIds).toContain(draftSchoolId);
    const comparedIds = (await shortlist.compare(actor(ownerId))).map(
      (s) => s.id,
    );
    expect(comparedIds).not.toContain(draftSchoolId);
    expect(comparedIds.length).toBe(2);
  });
});

describe("ShortlistService.countSavedSchools", () => {
  it("agrees with the comparison page: distinct, published schools", async () => {
    // Owner: two published schools saved, plus one since unpublished (the
    // previous suite's row). Other: one school saved for two courses.
    const owner = actor(ownerId);
    expect(await shortlist.countSavedSchools(owner)).toBe(
      (await shortlist.compare(owner)).length,
    );
    expect(await shortlist.countSavedSchools(owner)).toBe(2);
    // Two entries, one school.
    expect(await shortlist.countSavedSchools(actor(otherId))).toBe(1);
  });

  it("counts nothing for a user who has saved nothing", async () => {
    expect(await shortlist.countSavedSchools(actor(randomUUID()))).toBe(0);
  });

  it("is zero for visitors and for accounts that keep no shortlist", async () => {
    expect(await shortlist.countSavedSchools(anonymousActor)).toBe(0);
    // Even holding a row (put there directly), a school or admin account
    // has no shortlist to count.
    await db()
      .insert(shortlistItems)
      .values({ userId: otherId, schoolId: listed[0].id })
      .onConflictDoNothing();
    for (const role of ["school", "admin"] as const) {
      expect(await shortlist.countSavedSchools(actor(otherId, role))).toBe(0);
    }
    for (const role of ["parent", "agent"] as const) {
      expect(await shortlist.countSavedSchools(actor(otherId, role))).toBe(2);
    }
  });
});

describe("SchoolSearchService.byIds", () => {
  it("keeps the caller's order and skips unknown ids", async () => {
    const ids = [listed[2].id, randomUUID(), listed[0].id];
    const result = await search.byIds(anonymousActor, ids);
    expect(result.map((s) => s.id)).toEqual([listed[2].id, listed[0].id]);
  });

  it("returns nothing for no ids, without querying", async () => {
    await expect(search.byIds(anonymousActor, [])).resolves.toEqual([]);
  });
});
