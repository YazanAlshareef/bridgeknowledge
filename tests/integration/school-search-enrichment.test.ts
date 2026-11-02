import { randomUUID } from "node:crypto";

import { eq, inArray, sql } from "drizzle-orm";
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
import { CEFR_LEVELS, COURSE_TYPES } from "@/server/domain/enums";
import { AppError } from "@/server/errors";
import { SchoolSearchService } from "@/server/services/school-search.service";
import type {
  CourseDetailResult,
  SchoolSearchResult,
} from "@/server/services/school-search.types";

/**
 * Result enrichment, the `level` filter, duration overlap, and the course
 * detail read.
 *
 * Everything is scoped to one fixture country (`country=xe`) so the assertions
 * are about these schools and not about whatever else is in the database.
 */

const service = new SchoolSearchService();
const actor = anonymousActor;

const COUNTRY = "xe";
const ids = {
  city: randomUUID(),
  derived: randomUUID(),
  open: randomUUID(),
  levelA2: randomUUID(),
  levelNone: randomUUID(),
  levelC1: randomUUID(),
  levelMix: randomUUID(),
  duration: randomUUID(),
  detail: randomUUID(),
  detailEmpty: randomUUID(),
  partial: randomUUID(),
  onlyArchived: randomUUID(),
  accOnly: randomUUID(),
  archivedSchool: randomUUID(),
  accOnlyAcc: randomUUID(),
  other: randomUUID(),
  unpublished: randomUUID(),
  accPublished: randomUUID(),
  accDraft: randomUUID(),
};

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
    name: `BK Enrich ${slug}`,
    cityId: ids.city,
    accreditations: [],
    status,
  } as typeof schools.$inferInsert;
}

async function searchSlugs(params: Record<string, string>) {
  const result = await service.search(actor, { country: COUNTRY, ...params });
  return result.data.map((s) => s.slug);
}

async function expectValidationFailure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe("validation_failed");
}

async function expectNotFound(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe("not_found");
}

beforeAll(async () => {
  await db().insert(countries).values({
    code: COUNTRY,
    nameEn: "BK Enrich Country",
    nameAr: "بلد اختبار الإثراء",
    slug: "bk-enrich-country",
    isStudyDestination: true,
  });
  await db().insert(cities).values({
    id: ids.city,
    countryCode: COUNTRY,
    nameEn: "BK Enrich City",
    nameAr: "مدينة اختبار الإثراء",
    slug: "bk-enrich-city",
  });

  await db()
    .insert(schools)
    .values([
      school(ids.derived, "derived"),
      school(ids.open, "open"),
      school(ids.levelA2, "level-a2"),
      school(ids.levelNone, "level-none"),
      school(ids.levelC1, "level-c1"),
      school(ids.levelMix, "level-mix"),
      school(ids.duration, "duration"),
      school(ids.detail, "detail"),
      school(ids.detailEmpty, "detail-empty"),
      school(ids.partial, "partial"),
      school(ids.onlyArchived, "only-archived"),
      school(ids.accOnly, "acc-only"),
      school(ids.archivedSchool, "archived-school", "archived"),
      school(ids.other, "other"),
      school(ids.unpublished, "unpublished", "draft"),
    ]);

  await db()
    .insert(courses)
    .values([
      // --- derived: inserted in REVERSE enum order so a sorted result proves
      // the service sorts, rather than echoing insertion order.
      course(ids.derived, "ielts", {
        courseType: "ielts_preparation",
        lessonsPerWeek: 25,
        minWeeks: 4,
        maxWeeks: 24,
        minAge: 18,
        maxAge: 25,
        minEnglishLevel: "B2",
      }),
      course(ids.derived, "general", {
        courseType: "general_english",
        lessonsPerWeek: 15,
        minWeeks: 2,
        maxWeeks: 12,
        minAge: 16,
        maxAge: 30,
        minEnglishLevel: "A2",
      }),
      // A draft that would change every derived value if it were counted.
      course(ids.derived, "draft-business", {
        courseType: "business_english",
        lessonsPerWeek: 40,
        minWeeks: 1,
        maxWeeks: null,
        minAge: 10,
        maxAge: null,
        minEnglishLevel: null,
        status: "draft",
      }),

      // --- open: one course open to all levels/ages, one open-ended.
      course(ids.open, "levelled", {
        courseType: "general_english",
        minWeeks: 4,
        maxWeeks: 8,
        minAge: 16,
        maxAge: 40,
        minEnglishLevel: "B1",
      }),
      course(ids.open, "open-ended", {
        courseType: "private_tuition",
        minWeeks: 6,
        maxWeeks: null,
        minAge: null,
        maxAge: null,
        minEnglishLevel: null,
      }),

      // --- level filter fixtures.
      course(ids.levelA2, "a2", { minEnglishLevel: "A2" }),
      course(ids.levelNone, "none", { minEnglishLevel: null }),
      course(ids.levelC1, "c1", { minEnglishLevel: "C1" }),
      // A draft course that WOULD admit a B1 student must not rescue the school.
      course(ids.levelC1, "draft-a1", {
        minEnglishLevel: "A1",
        status: "draft",
      }),
      course(ids.levelMix, "general-c1", {
        courseType: "general_english",
        minEnglishLevel: "C1",
      }),
      course(ids.levelMix, "ielts-a1", {
        courseType: "ielts_preparation",
        minEnglishLevel: "A1",
      }),

      // --- duration: one bounded course, no open-ended one.
      course(ids.duration, "four-to-twelve", { minWeeks: 4, maxWeeks: 12 }),

      // --- detail school and a neighbour with a colliding slug.
      course(ids.detail, "alpha", {
        name: "Alpha Course",
        courseType: "general_english",
        description: "First course",
        lessonsPerWeek: 20,
        minWeeks: 2,
        maxWeeks: 10,
        minAge: 16,
        minEnglishLevel: "A2",
        priceAmountMinor: 25000,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        enrolmentFeeMinor: 5000,
      }),
      course(ids.detail, "beta", {
        name: "Beta Course",
        courseType: "ielts_preparation",
        priceAmountMinor: 90000,
        priceCurrency: "SAR",
        priceUnit: "per_course",
      }),
      course(ids.detail, "gamma-draft", {
        name: "Gamma Draft",
        status: "draft",
      }),
      // A school whose only course is a draft: a page can still be opened.
      course(ids.detailEmpty, "only-draft", {
        status: "draft",
        courseType: "business_english",
        lessonsPerWeek: 12,
        minAge: 10,
      }),
      // Some courses set a limit and one does not: lessons are summarised
      // over those that set it, and the age range is one-sided (min 14 from
      // the course that sets both, no max because one course sets none).
      course(ids.partial, "sets-all", {
        lessonsPerWeek: 10,
        minAge: 16,
        maxAge: 18,
      }),
      course(ids.partial, "sets-min-only", {
        lessonsPerWeek: null,
        minAge: 14,
        maxAge: null,
      }),
      // A school whose only course is archived has no published course.
      course(ids.onlyArchived, "gone", {
        status: "archived",
        courseType: "toefl_preparation",
      }),
      // A published course at a school that is itself archived.
      course(ids.archivedSchool, "hidden-too", {}),
      course(ids.other, "elsewhere", { name: "Elsewhere Course" }),
      course(ids.unpublished, "hidden", { name: "Hidden Course" }),
    ]);

  await db()
    .insert(accommodations)
    .values([
      // A school with accommodation and no course at all.
      {
        id: ids.accOnlyAcc,
        schoolId: ids.accOnly,
        name: "Lone Residence",
        accommodationType: "homestay",
        priceAmountMinor: 15000,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        status: "published",
      },
      {
        id: ids.accPublished,
        schoolId: ids.detail,
        name: "Published Residence",
        accommodationType: "student_residence",
        priceAmountMinor: 30000,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        status: "published",
      },
      {
        id: ids.accDraft,
        schoolId: ids.detail,
        name: "Draft Residence",
        accommodationType: "homestay",
        priceAmountMinor: 20000,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        status: "draft",
      },
    ]);
});

afterAll(async () => {
  const schoolIds = Object.values(ids).filter(
    (id) =>
      id !== ids.city &&
      id !== ids.accPublished &&
      id !== ids.accDraft &&
      id !== ids.accOnlyAcc,
  );
  await db()
    .delete(accommodations)
    .where(
      inArray(accommodations.id, [
        ids.accPublished,
        ids.accDraft,
        ids.accOnlyAcc,
      ]),
    );
  await db().delete(courses).where(inArray(courses.schoolId, schoolIds));
  await db().delete(schools).where(inArray(schools.id, schoolIds));
  await db().delete(cities).where(eq(cities.id, ids.city));
  await db().delete(countries).where(eq(countries.code, COUNTRY));
});

describe("result enrichment", () => {
  it("derives every field from PUBLISHED courses only, in canonical order", async () => {
    const result = await service.search(actor, { country: COUNTRY });
    const derived = result.data.find((s) => s.slug === "derived");
    expect(derived).toBeDefined();

    // Sorted in COURSE_TYPES order, not insertion order (ielts was inserted
    // first), and without the draft's business_english.
    expect(derived!.courseTypes).toEqual([
      "general_english",
      "ielts_preparation",
    ]);
    expect(derived!.courseTypes.map((t) => COURSE_TYPES.indexOf(t))).toEqual(
      [...derived!.courseTypes.map((t) => COURSE_TYPES.indexOf(t))].sort(
        (a, b) => a - b,
      ),
    );

    // The draft's 40 lessons a week is ignored.
    expect(derived!.lessonsPerWeek).toEqual({ min: 15, max: 25 });
    // Lowest of A2 and B2; the draft's "no minimum" is ignored.
    expect(derived!.minEntryLevel).toBe("A2");
    // The draft's open-ended 10+ is ignored.
    expect(derived!.ageRange).toEqual({ min: 16, max: 30 });
    expect(derived!.weeks).toEqual({ min: 2, max: 24 });
  });

  it("returns null / open-ended values when any published course is unrestricted", async () => {
    const result = await service.search(actor, { country: COUNTRY });
    const open = result.data.find((s) => s.slug === "open");
    expect(open).toBeDefined();

    expect(open!.courseTypes).toEqual(["general_english", "private_tuition"]);
    // No published course sets lessons per week.
    expect(open!.lessonsPerWeek).toBeNull();
    // One course is open to all levels, so the school has no entry level.
    expect(open!.minEntryLevel).toBeNull();
    // One course sets no age limits at all, so there is no age range to show.
    expect(open!.ageRange).toBeNull();
    // Shortest minimum; one course is open-ended.
    expect(open!.weeks).toEqual({ min: 4, max: null });
  });

  it("gives byIds the same enriched shape as search", async () => {
    const [viaSearch] = (
      await service.search(actor, { country: COUNTRY, name: "derived" })
    ).data;
    const [viaIds] = await service.byIds(actor, [ids.derived]);

    expect(viaIds).toEqual(viaSearch);
    expect(viaIds.courseTypes.length).toBe(2);
  });

  it("carries the new keys on every result", async () => {
    const result = await service.search(actor, { country: COUNTRY });
    const keys: (keyof SchoolSearchResult)[] = [
      "courseTypes",
      "lessonsPerWeek",
      "minEntryLevel",
      "ageRange",
      "weeks",
    ];
    for (const school of result.data) {
      for (const key of keys) expect(school).toHaveProperty(key);
    }
  });
});

describe("getBySlug enrichment", () => {
  it("carries the derived fields, with the values the rules give, and the same ones a search result does", async () => {
    // Explicit expectations, so a bug shared by both paths still fails here.
    const expected = {
      derived: {
        courseTypes: ["general_english", "ielts_preparation"],
        lessonsPerWeek: { min: 15, max: 25 },
        minEntryLevel: "A2",
        ageRange: { min: 16, max: 30 },
        weeks: { min: 2, max: 24 },
      },
      open: {
        courseTypes: ["general_english", "private_tuition"],
        lessonsPerWeek: null,
        minEntryLevel: null,
        ageRange: null,
        weeks: { min: 4, max: null },
      },
      detail: {
        courseTypes: ["general_english", "ielts_preparation"],
        // Only alpha sets lessons; beta sets none, but that does not open them.
        lessonsPerWeek: { min: 20, max: 20 },
        minEntryLevel: null,
        ageRange: null,
        weeks: { min: 1, max: null },
      },
    } as const;

    for (const [slug, values] of Object.entries(expected)) {
      const page = await service.getBySlug(actor, slug);
      expect(page).toMatchObject(values);
      const card = (
        await service.search(actor, { country: COUNTRY, name: slug })
      ).data.find((s) => s.slug === slug);
      expect(page).toMatchObject({
        courseTypes: card!.courseTypes,
        lessonsPerWeek: card!.lessonsPerWeek,
        minEntryLevel: card!.minEntryLevel,
        ageRange: card!.ageRange,
        weeks: card!.weeks,
      });
    }
  });

  it("summarises lessons over the courses that set them, and keeps a one-sided age range", async () => {
    const page = await service.getBySlug(actor, "partial");
    // One course sets 10 lessons, the other none: still a range, from those set.
    expect(page.lessonsPerWeek).toEqual({ min: 10, max: 10 });
    // Both set a minimum (the lowest is 14); one sets no maximum, so it is open.
    expect(page.ageRange).toEqual({ min: 14, max: null });
    expect(page.weeks).not.toBeNull();
  });

  it("describes a school whose only course is archived as empty", async () => {
    const page = await service.getBySlug(actor, "only-archived");
    expect(page.courses).toEqual([]);
    expect(page.prices).toEqual([]);
    expect(page.courseTypes).toEqual([]);
    expect(page.lessonsPerWeek).toBeNull();
    expect(page.minEntryLevel).toBeNull();
    expect(page.ageRange).toBeNull();
    expect(page.weeks).toBeNull();
  });

  it("returns a school with accommodation and no course, with its accommodation", async () => {
    const page = await service.getBySlug(actor, "acc-only");
    expect(page.courses).toEqual([]);
    expect(page.weeks).toBeNull();
    expect(page.prices).toEqual([]);
    expect(page.accommodations.map((a) => a.name)).toEqual(["Lone Residence"]);
  });

  it("is 404 for an archived school, even with a published course", async () => {
    await expectNotFound(service.getBySlug(actor, "archived-school"));
  });

  it("derives from PUBLISHED courses only, in canonical order", async () => {
    const page = await service.getBySlug(actor, "derived");
    // The draft business course and its 40 lessons, age 10+ and open-ended
    // length change nothing.
    expect(page.courseTypes).toEqual(["general_english", "ielts_preparation"]);
    expect(page.lessonsPerWeek).toEqual({ min: 15, max: 25 });
    expect(page.minEntryLevel).toBe("A2");
    expect(page.ageRange).toEqual({ min: 16, max: 30 });
    expect(page.weeks).toEqual({ min: 2, max: 24 });
    expect(page.courses.map((c) => c.slug).sort()).toEqual([
      "general",
      "ielts",
    ]);
  });

  it("is null / open when any published course is unrestricted", async () => {
    const page = await service.getBySlug(actor, "open");
    expect(page.lessonsPerWeek).toBeNull();
    expect(page.minEntryLevel).toBeNull();
    expect(page.ageRange).toBeNull();
    expect(page.weeks).toEqual({ min: 4, max: null });
  });

  it("keeps the unit-carrying price lines beside the derived fields", async () => {
    const page = await service.getBySlug(actor, "detail");
    expect(page.prices).toEqual([
      {
        currency: "GBP",
        unit: "per_week",
        lowestPriceMinor: 25000,
        basis: null,
        tierRange: null,
      },
      {
        currency: "SAR",
        unit: "per_course",
        lowestPriceMinor: 90000,
        basis: null,
        tierRange: null,
      },
    ]);
    // Alpha leaves the maximum age open, beta sets nothing at all.
    expect(page.ageRange).toBeNull();
    expect(page.minEntryLevel).toBeNull();
    expect(page.courseTypes).toEqual(["general_english", "ielts_preparation"]);
  });

  it("describes a school with no published course as empty, not as open", async () => {
    const page = await service.getBySlug(actor, "detail-empty");
    expect(page.courses).toEqual([]);
    expect(page.prices).toEqual([]);
    expect(page.courseTypes).toEqual([]);
    expect(page.lessonsPerWeek).toBeNull();
    expect(page.minEntryLevel).toBeNull();
    expect(page.ageRange).toBeNull();
    expect(page.weeks).toBeNull();
  });

  it("is still 404 for a draft school", async () => {
    await expectNotFound(service.getBySlug(actor, "unpublished"));
  });
});

describe("level filter", () => {
  it("relies on Postgres enum order matching CEFR_LEVELS", async () => {
    // The filter compares enum values with `<=`, which is declaration order.
    // Verify the database's order rather than trusting the migration.
    const rows = await db().execute<{ levels: string }>(
      sql`select array_to_string(enum_range(null::cefr_level), ',') as levels`,
    );
    expect(rows[0].levels.split(",")).toEqual([...CEFR_LEVELS]);

    // And prove the comparison itself, level by level.
    for (let i = 0; i < CEFR_LEVELS.length; i++) {
      for (let j = 0; j < CEFR_LEVELS.length; j++) {
        const check = await db().execute<{ ok: boolean }>(
          sql`select (${CEFR_LEVELS[i]}::cefr_level <= ${CEFR_LEVELS[j]}::cefr_level) as ok`,
        );
        expect(check[0].ok, `${CEFR_LEVELS[i]} <= ${CEFR_LEVELS[j]}`).toBe(
          i <= j,
        );
      }
    }
  });

  it("shows a B1 student schools whose course needs A2, or needs nothing, but not C1", async () => {
    const slugs = await searchSlugs({ level: "B1" });

    expect(slugs).toContain("level-a2");
    expect(slugs).toContain("level-none");
    expect(slugs).not.toContain("level-c1");
  });

  it("includes a course whose minimum equals the student's level", async () => {
    // `open` has a B1 course; `derived` has A2 and B2.
    const slugs = await searchSlugs({ level: "B1" });
    expect(slugs).toContain("open");
    expect(slugs).toContain("derived");
    expect(await searchSlugs({ level: "A1" })).not.toContain("derived");
    // A1 still sees a school with an open-to-all course.
    expect(await searchSlugs({ level: "A1" })).toContain("open");
  });

  it("does not let a draft course admit a student", async () => {
    // level-c1 has a draft course with minimum A1.
    expect(await searchSlugs({ level: "A1" })).not.toContain("level-c1");
    expect(await searchSlugs({ level: "C1" })).toContain("level-c1");
  });

  it("requires ONE course to satisfy level and courseType together", async () => {
    // level-mix: general_english needs C1, ielts_preparation needs A1.
    // A B1 student can do ielts there, but not general English.
    expect(
      await searchSlugs({ level: "B1", courseType: "ielts_preparation" }),
    ).toContain("level-mix");
    expect(
      await searchSlugs({ level: "B1", courseType: "general_english" }),
    ).not.toContain("level-mix");
    // Each criterion alone is satisfied by SOME course, which is exactly the
    // trap: both must hold for the same course.
    expect(await searchSlugs({ courseType: "general_english" })).toContain(
      "level-mix",
    );
    expect(await searchSlugs({ level: "B1" })).toContain("level-mix");
  });

  it("rejects an unknown level with a validation error", async () => {
    await expectValidationFailure(service.search(actor, { level: "Z9" }));
    await expectValidationFailure(service.search(actor, { level: "b1" }));
    await expectValidationFailure(service.search(actor, { level: "" }));
  });

  it("keeps totalItems equal to the rows paged through", async () => {
    const params = { country: COUNTRY, level: "B1" };
    const first = await service.search(actor, { ...params, pageSize: "2" });
    const total = first.pagination.totalItems;
    expect(total).toBeGreaterThan(2);

    const seen: string[] = [];
    for (let page = 1; page <= first.pagination.totalPages; page++) {
      const result = await service.search(actor, {
        ...params,
        pageSize: "2",
        page: String(page),
      });
      seen.push(...result.data.map((s) => s.id));
    }
    expect(seen.length).toBe(total);
    expect(new Set(seen).size).toBe(total);
  });
});

describe("price and duration filters", () => {
  it("rejects price bounds without a currency", async () => {
    await expectValidationFailure(service.search(actor, { minPrice: "100" }));
    await expectValidationFailure(service.search(actor, { maxPrice: "100" }));
  });

  it("minDuration keeps courses that can run at least that long", async () => {
    // duration school: a single 4-12 week course.
    expect(await searchSlugs({ minDuration: "12" })).toContain("duration");
    expect(await searchSlugs({ minDuration: "13" })).not.toContain("duration");
    // An open-ended course can run any length.
    expect(await searchSlugs({ minDuration: "200" })).toContain("open");
  });

  it("maxDuration keeps courses that can run within that long", async () => {
    expect(await searchSlugs({ maxDuration: "4" })).toContain("duration");
    expect(await searchSlugs({ maxDuration: "3" })).not.toContain("duration");
  });

  it("applies both bounds to the SAME course as an overlap", async () => {
    // The 4-12 week course overlaps a 6-8 week window and a 12-20 week one,
    // but not 13-20 or 1-3.
    expect(await searchSlugs({ minDuration: "6", maxDuration: "8" })).toContain(
      "duration",
    );
    expect(
      await searchSlugs({ minDuration: "12", maxDuration: "20" }),
    ).toContain("duration");
    expect(
      await searchSlugs({ minDuration: "13", maxDuration: "20" }),
    ).not.toContain("duration");
    expect(
      await searchSlugs({ minDuration: "1", maxDuration: "3" }),
    ).not.toContain("duration");
  });
});

describe("getCourse", () => {
  it("returns the course, its school, accommodation and sibling courses", async () => {
    const result: CourseDetailResult = await service.getCourse(
      actor,
      "detail",
      "alpha",
    );

    expect(result.course).toMatchObject({
      slug: "alpha",
      name: "Alpha Course",
      courseType: "general_english",
      description: "First course",
      lessonsPerWeek: 20,
      minWeeks: 2,
      maxWeeks: 10,
      minAge: 16,
      maxAge: null,
      minEnglishLevel: "A2",
      priceAmountMinor: 25000,
      priceCurrency: "GBP",
      priceUnit: "per_week",
      enrolmentFeeMinor: 5000,
    });
    expect(Number.isInteger(result.course.priceAmountMinor)).toBe(true);
    expect(Number.isInteger(result.course.enrolmentFeeMinor)).toBe(true);

    expect(result.school).toMatchObject({
      id: ids.detail,
      slug: "detail",
      name: "BK Enrich detail",
      city: { id: ids.city, slug: "bk-enrich-city" },
      country: { code: COUNTRY, slug: "bk-enrich-country" },
      accreditations: [],
      coverImageUrl: null,
      coverImageAlt: null,
    });

    // Only the published residence.
    expect(result.accommodations.map((a) => a.name)).toEqual([
      "Published Residence",
    ]);
    expect(result.accommodations[0].priceAmountMinor).toBe(30000);

    // Sibling published courses, by name, excluding this course and the draft.
    expect(result.otherCourses).toHaveLength(1);
    const [sibling] = result.otherCourses;
    expect(sibling).toMatchObject({
      slug: "beta",
      name: "Beta Course",
      courseType: "ielts_preparation",
      priceAmountMinor: 90000,
      priceCurrency: "SAR",
      priceUnit: "per_course",
    });
    // A sibling is a whole CourseSummary (the course page draws it as a card,
    // with its facts), not a stub: the same fields as `course`.
    expect(Object.keys(sibling).sort()).toEqual(
      Object.keys(result.course).sort(),
    );
    expect(Object.keys(result).sort()).toEqual([
      "accommodations",
      "course",
      "otherCourses",
      "school",
    ]);
  });

  it("is 404 for an unpublished school", async () => {
    await expectNotFound(service.getCourse(actor, "unpublished", "hidden"));
  });

  it("is 404 for a draft course", async () => {
    await expectNotFound(service.getCourse(actor, "detail", "gamma-draft"));
  });

  it("is 404 for a course that belongs to a different school", async () => {
    await expectNotFound(service.getCourse(actor, "detail", "elsewhere"));
    await expectNotFound(service.getCourse(actor, "other", "alpha"));
  });

  it("is 404 for an unknown school or course", async () => {
    await expectNotFound(service.getCourse(actor, "no-such-school", "alpha"));
    await expectNotFound(service.getCourse(actor, "detail", "no-such-course"));
  });

  it("rejects empty and over-long slugs", async () => {
    await expectValidationFailure(service.getCourse(actor, "", "alpha"));
    await expectValidationFailure(service.getCourse(actor, "detail", ""));
    await expectValidationFailure(service.getCourse(actor, "   ", "alpha"));
    await expectValidationFailure(
      service.getCourse(actor, "x".repeat(201), "alpha"),
    );
    await expectValidationFailure(
      service.getCourse(actor, "detail", "x".repeat(201)),
    );
  });
});
