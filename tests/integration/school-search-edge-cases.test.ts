import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { anonymousActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  accommodations,
  cities,
  countries,
  courses,
  schools,
} from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { SchoolSearchService } from "@/server/services/school-search.service";

/**
 * Edge cases for the derived result fields, publication states, slug handling
 * and the level filter. Own fixture country (`xg`) so nothing here leans on
 * school-search-enrichment.test.ts or on the seed.
 */

const service = new SchoolSearchService();
const actor = anonymousActor;

const COUNTRY = "xg";
const cityId = randomUUID();
const S = {
  ageMaxOnly: randomUUID(),
  ageMinOnly: randomUUID(),
  ageMixed: randomUUID(),
  ageOpenPlusAdult: randomUUID(),
  lessonsPartial: randomUUID(),
  single: randomUUID(),
  zeroPublished: randomUUID(),
  draftOnly: randomUUID(),
  draftSchool: randomUUID(),
  archivedSchool: randomUUID(),
  archivedCourse: randomUUID(),
  twinA: randomUUID(),
  twinB: randomUUID(),
  diverge: randomUUID(),
};
const accIds = { published: randomUUID(), archived: randomUUID() };

type CourseInsert = typeof courses.$inferInsert;

function course(
  schoolId: string,
  slug: string,
  overrides: Partial<CourseInsert> = {},
): CourseInsert {
  return {
    id: randomUUID(),
    schoolId,
    slug,
    name: slug,
    courseType: "general_english",
    minWeeks: 1,
    priceAmountMinor: 10000,
    priceCurrency: "GBP",
    priceUnit: "per_week",
    enrolmentFeeMinor: 0,
    status: "published",
    ...overrides,
  };
}

function school(id: string, slug: string, status = "published") {
  return {
    id,
    slug,
    name: `BK Edge ${slug}`,
    cityId,
    accreditations: [],
    status,
  } as typeof schools.$inferInsert;
}

async function searchAll(params: Record<string, string> = {}) {
  const result = await service.search(actor, {
    country: COUNTRY,
    pageSize: "50",
    ...params,
  });
  return result.data;
}

async function errorCode(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  return (error as AppError).code;
}

beforeAll(async () => {
  await db().insert(countries).values({
    code: COUNTRY,
    nameEn: "BK Edge Country",
    nameAr: "بلد اختبار الحالات",
    slug: "bk-edge-country",
    isStudyDestination: true,
  });
  await db().insert(cities).values({
    id: cityId,
    countryCode: COUNTRY,
    nameEn: "BK Edge City",
    nameAr: "مدينة اختبار الحالات",
    slug: "bk-edge-city",
  });

  await db()
    .insert(schools)
    .values([
      school(S.ageMaxOnly, "age-max-only"),
      school(S.ageMinOnly, "age-min-only"),
      school(S.ageMixed, "age-mixed"),
      school(S.ageOpenPlusAdult, "age-open-plus-adult"),
      school(S.lessonsPartial, "lessons-partial"),
      school(S.single, "single"),
      school(S.zeroPublished, "zero-published"),
      school(S.draftOnly, "draft-only"),
      school(S.draftSchool, "draft-school", "draft"),
      school(S.archivedSchool, "archived-school", "archived"),
      school(S.archivedCourse, "archived-course"),
      school(S.twinA, "twin-a"),
      school(S.twinB, "twin-b"),
      school(S.diverge, "diverge"),
    ]);

  await db()
    .insert(courses)
    .values([
      // One-sided max: every course sets a max, one has no min.
      // Expect { min: null, max: 17 }.
      course(S.ageMaxOnly, "a", { minAge: null, maxAge: 12 }),
      course(S.ageMaxOnly, "b", { minAge: 8, maxAge: 17 }),

      // One-sided min: every course sets a min, one has no max.
      // Expect { min: 16, max: null }.
      course(S.ageMinOnly, "a", { minAge: 16, maxAge: null }),
      course(S.ageMinOnly, "b", { minAge: 18, maxAge: 25 }),

      // Each side opened by a DIFFERENT course: (16, open) and (open, 25).
      // Expect null: the school takes any age.
      course(S.ageMixed, "a", { minAge: 16, maxAge: null }),
      course(S.ageMixed, "b", { minAge: null, maxAge: 25 }),

      // A 16+ course beside a fully open course: null, NOT { min: 16 }.
      course(S.ageOpenPlusAdult, "adult", { minAge: 16, maxAge: null }),
      course(S.ageOpenPlusAdult, "open", { minAge: null, maxAge: null }),

      // lessonsPerWeek set on some courses only: min/max over the set ones.
      course(S.lessonsPartial, "a", { lessonsPerWeek: 10 }),
      course(S.lessonsPartial, "b", { lessonsPerWeek: null }),
      course(S.lessonsPartial, "c", { lessonsPerWeek: 30 }),

      // Exactly one published course.
      course(S.single, "only", {
        courseType: "junior_programme",
        lessonsPerWeek: 12,
        minWeeks: 3,
        maxWeeks: 9,
        minAge: 8,
        maxAge: 14,
        minEnglishLevel: "A1",
      }),

      // Published school, zero published courses.
      course(S.zeroPublished, "draft", { status: "draft" }),
      course(S.zeroPublished, "archived", { status: "archived" }),
      course(S.draftOnly, "draft", { status: "draft" }),

      // Unpublished schools with a published course.
      course(S.draftSchool, "c"),
      course(S.archivedSchool, "c"),

      // Published school with one live course and one archived course. The
      // archived one would change every derived value if it were counted.
      course(S.archivedCourse, "live", {
        courseType: "general_english",
        minWeeks: 4,
        maxWeeks: 8,
        minEnglishLevel: "B1",
      }),
      course(S.archivedCourse, "gone", {
        courseType: "business_english",
        lessonsPerWeek: 40,
        minWeeks: 1,
        maxWeeks: null,
        minEnglishLevel: null,
        status: "archived",
      }),

      // The SAME course slug in two schools.
      course(S.twinA, "shared", { name: "Shared in A", priceAmountMinor: 111 }),
      course(S.twinB, "shared", { name: "Shared in B", priceAmountMinor: 222 }),

      // A course the student can join (A2) and one they cannot (C1).
      course(S.diverge, "easy", {
        courseType: "ielts_preparation",
        lessonsPerWeek: 10,
        minWeeks: 2,
        maxWeeks: 6,
        minEnglishLevel: "A2",
      }),
      course(S.diverge, "hard", {
        courseType: "general_english",
        lessonsPerWeek: 30,
        minWeeks: 8,
        maxWeeks: 52,
        minEnglishLevel: "C1",
      }),
    ]);

  await db()
    .insert(accommodations)
    .values([
      {
        id: accIds.published,
        schoolId: S.archivedCourse,
        name: "Live Residence",
        accommodationType: "student_residence",
        priceAmountMinor: 100,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        status: "published",
      },
      {
        id: accIds.archived,
        schoolId: S.archivedCourse,
        name: "Archived Residence",
        accommodationType: "homestay",
        priceAmountMinor: 100,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        status: "archived",
      },
    ]);
});

afterAll(async () => {
  const schoolIds = Object.values(S);
  await db()
    .delete(accommodations)
    .where(inArray(accommodations.id, Object.values(accIds)));
  await db().delete(courses).where(inArray(courses.schoolId, schoolIds));
  await db().delete(schools).where(inArray(schools.id, schoolIds));
  await db().delete(cities).where(eq(cities.id, cityId));
  await db().delete(countries).where(eq(countries.code, COUNTRY));
});

describe("ageRange, one side at a time", () => {
  it("is { min: null, max: N } when every course sets a max but one has no min", async () => {
    const found = (await searchAll()).find((s) => s.slug === "age-max-only");
    expect(found!.ageRange).toEqual({ min: null, max: 17 });
  });

  it("is { min: N, max: null } when every course sets a min but one has no max", async () => {
    const found = (await searchAll()).find((s) => s.slug === "age-min-only");
    expect(found!.ageRange).toEqual({ min: 16, max: null });
  });

  it("is null when the two sides are opened by different courses", async () => {
    const found = (await searchAll()).find((s) => s.slug === "age-mixed");
    expect(found!.ageRange).toBeNull();
  });

  it("is null for a 16+ course beside a fully open course", async () => {
    // The open course takes any age, so the school is not "16+".
    const found = (await searchAll()).find(
      (s) => s.slug === "age-open-plus-adult",
    );
    expect(found!.ageRange).toBeNull();
  });

  it("carries a single course's limits as they are", async () => {
    const found = (await searchAll()).find((s) => s.slug === "single");
    expect(found!.ageRange).toEqual({ min: 8, max: 14 });
  });
});

describe("other derived fields", () => {
  it("takes lessonsPerWeek min/max over the courses that set it", async () => {
    const found = (await searchAll()).find((s) => s.slug === "lessons-partial");
    expect(found!.lessonsPerWeek).toEqual({ min: 10, max: 30 });
  });

  it("describes a school with a single published course", async () => {
    const found = (await searchAll()).find((s) => s.slug === "single");
    expect(found).toMatchObject({
      courseTypes: ["junior_programme"],
      lessonsPerWeek: { min: 12, max: 12 },
      minEntryLevel: "A1",
      weeks: { min: 3, max: 9 },
      activeCourseCount: 1,
    });
  });

  it("ignores an archived course", async () => {
    const found = (await searchAll()).find((s) => s.slug === "archived-course");
    expect(found).toMatchObject({
      courseTypes: ["general_english"],
      lessonsPerWeek: null,
      minEntryLevel: "B1",
      weeks: { min: 4, max: 8 },
      activeCourseCount: 1,
    });
  });

  it("covers ALL published courses, not only those the filters matched", async () => {
    // A B1 student matches only the A2 (ielts) course, but the summary still
    // describes both published courses, exactly as `prices` does.
    const found = (await searchAll({ level: "B1" })).find(
      (s) => s.slug === "diverge",
    );
    expect(found).toBeDefined();
    expect(found!.courseTypes).toEqual([
      "general_english",
      "ielts_preparation",
    ]);
    expect(found!.lessonsPerWeek).toEqual({ min: 10, max: 30 });
    expect(found!.minEntryLevel).toBe("A2");
    expect(found!.weeks).toEqual({ min: 2, max: 52 });
    expect(found!.activeCourseCount).toBe(2);

    // The same school is filtered out when the matching course is required to
    // be general English (only the C1 course is), yet its summary above still
    // lists general English: filter and summary answer different questions.
    const slugs = (
      await searchAll({ level: "B1", courseType: "general_english" })
    ).map((s) => s.slug);
    expect(slugs).not.toContain("diverge");
  });
});

describe("publication states", () => {
  it("search omits draft and archived schools, and schools with no published course", async () => {
    const slugs = (await searchAll()).map((s) => s.slug);
    expect(slugs).not.toContain("draft-school");
    expect(slugs).not.toContain("archived-school");
    expect(slugs).not.toContain("zero-published");
    expect(slugs).not.toContain("draft-only");
    expect(slugs).toContain("archived-course");
  });

  it("byIds omits unpublished schools and schools with only draft courses", async () => {
    const result = await service.byIds(actor, [
      S.single,
      S.draftSchool,
      S.archivedSchool,
      S.draftOnly,
      S.zeroPublished,
    ]);
    expect(result.map((s) => s.slug)).toEqual(["single"]);
  });

  it("getCourse is 404 for an archived school, an archived course, and a course of a school with none published", async () => {
    expect(await errorCode(service.getCourse(actor, "draft-school", "c"))).toBe(
      "not_found",
    );
    expect(
      await errorCode(service.getCourse(actor, "archived-school", "c")),
    ).toBe("not_found");
    expect(
      await errorCode(service.getCourse(actor, "archived-course", "gone")),
    ).toBe("not_found");
    expect(
      await errorCode(service.getCourse(actor, "zero-published", "archived")),
    ).toBe("not_found");
  });

  it("getCourse excludes archived accommodation and archived sibling courses", async () => {
    const result = await service.getCourse(actor, "archived-course", "live");
    expect(result.accommodations.map((a) => a.name)).toEqual([
      "Live Residence",
    ]);
    expect(result.otherCourses).toEqual([]);
  });
});

describe("slugs", () => {
  it("resolves the same course slug per school", async () => {
    const a = await service.getCourse(actor, "twin-a", "shared");
    const b = await service.getCourse(actor, "twin-b", "shared");

    expect(a.course.name).toBe("Shared in A");
    expect(a.course.priceAmountMinor).toBe(111);
    expect(a.school.slug).toBe("twin-a");
    expect(b.course.name).toBe("Shared in B");
    expect(b.course.priceAmountMinor).toBe(222);
    expect(b.school.slug).toBe("twin-b");
    // Neither lists the other school's course as a sibling.
    expect(a.otherCourses).toEqual([]);
    expect(b.otherCourses).toEqual([]);
  });

  it("rejects a NUL byte as validation_failed, not a database error", async () => {
    // Postgres cannot store 0x00 in text; unguarded this is a 500.
    expect(await errorCode(service.getCourse(actor, "a\0b", "shared"))).toBe(
      "validation_failed",
    );
    expect(await errorCode(service.getCourse(actor, "twin-a", "a\0b"))).toBe(
      "validation_failed",
    );
    expect(await errorCode(service.getBySlug(actor, "a\0b"))).toBe(
      "validation_failed",
    );
  });

  it("treats a literal %00 as ordinary text", async () => {
    // An already-decoded "%00" is just characters, so it is simply not found.
    expect(await errorCode(service.getCourse(actor, "twin-a", "%00"))).toBe(
      "not_found",
    );
    expect(await errorCode(service.getBySlug(actor, "%00"))).toBe("not_found");
  });
});
