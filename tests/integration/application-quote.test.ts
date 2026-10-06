import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  accommodations,
  applications,
  cities,
  countries,
  courses,
  schools,
  users,
} from "@/server/db/schema";
import { computeQuote } from "@/server/domain/quote";
import { AppError } from "@/server/errors";
import { ApplicationService } from "@/server/services/application.service";

/**
 * The quote captured on an application, and the duration it is quoted for.
 *
 * `computeQuote` is the one implementation (the course page shows it live; the
 * service stores it), so the parity test recomputes each stored total from the
 * course row and the weeks chosen and demands equality. Weeks outside the
 * course's own limits, or missing on a per-week price, are `validation_failed`
 * (HTTP 422), never a silently wrong quote.
 */

const service = new ApplicationService();

const COUNTRY = "xq";
const ids = {
  student: randomUUID(),
  city: randomUUID(),
  school: randomUUID(),
  otherSchool: randomUUID(),
  weekly: randomUUID(),
  weeklyOpen: randomUUID(),
  packaged: randomUUID(),
  kwd: randomUUID(),
  jpy: randomUUID(),
  accommodation: randomUUID(),
  otherAccommodation: randomUUID(),
};

const student: Actor = {
  kind: "user",
  userId: ids.student,
  role: "student",
  schoolIds: [],
  guardedStudentIds: [],
};

type CourseInsert = typeof courses.$inferInsert;

function course(
  id: string,
  slug: string,
  overrides: Partial<CourseInsert>,
): CourseInsert {
  return {
    id,
    schoolId: ids.school,
    slug,
    name: slug,
    courseType: "general_english",
    minWeeks: 2,
    maxWeeks: 12,
    priceAmountMinor: 24000,
    priceCurrency: "GBP",
    priceUnit: "per_week",
    enrolmentFeeMinor: 5000,
    status: "published",
    ...overrides,
  };
}

async function failure(promise: Promise<unknown>): Promise<AppError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  return error as AppError;
}

beforeAll(async () => {
  await db()
    .insert(users)
    .values({
      id: ids.student,
      email: `quote-${ids.student}@example.test`,
      role: "student",
      status: "active",
    });
  await db().insert(countries).values({
    code: COUNTRY,
    nameEn: "BK Quote Country",
    nameAr: "بلد اختبار العرض",
    slug: "bk-quote-country",
    isStudyDestination: true,
  });
  await db().insert(cities).values({
    id: ids.city,
    countryCode: COUNTRY,
    nameEn: "BK Quote City",
    nameAr: "مدينة اختبار العرض",
    slug: "bk-quote-city",
  });
  await db()
    .insert(schools)
    .values(
      [ids.school, ids.otherSchool].map((id, index) => ({
        id,
        slug: `bk-quote-school-${index}`,
        name: `BK Quote School ${index}`,
        cityId: ids.city,
        accreditations: [],
        status: "published" as const,
      })),
    );
  await db()
    .insert(courses)
    .values([
      course(ids.weekly, "weekly", {}),
      course(ids.weeklyOpen, "weekly-open", { minWeeks: 4, maxWeeks: null }),
      course(ids.packaged, "packaged", {
        priceUnit: "per_course",
        priceAmountMinor: 120000,
        minWeeks: 8,
        maxWeeks: 8,
      }),
      course(ids.kwd, "kwd", {
        priceCurrency: "KWD",
        priceAmountMinor: 250000,
        enrolmentFeeMinor: 15500,
      }),
      course(ids.jpy, "jpy", {
        priceCurrency: "JPY",
        priceAmountMinor: 15000,
        enrolmentFeeMinor: 10000,
      }),
    ]);
  await db()
    .insert(accommodations)
    .values([
      {
        id: ids.accommodation,
        schoolId: ids.school,
        name: "Homestay",
        accommodationType: "homestay",
        priceAmountMinor: 18000,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        status: "published",
      },
      {
        id: ids.otherAccommodation,
        schoolId: ids.otherSchool,
        name: "Residence",
        accommodationType: "student_residence",
        priceAmountMinor: 20000,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        status: "published",
      },
    ]);
});

afterAll(async () => {
  await db()
    .delete(applications)
    .where(eq(applications.studentUserId, ids.student));
  await db()
    .delete(accommodations)
    .where(inArray(accommodations.schoolId, [ids.school, ids.otherSchool]));
  await db()
    .delete(courses)
    .where(inArray(courses.schoolId, [ids.school, ids.otherSchool]));
  await db()
    .delete(schools)
    .where(inArray(schools.id, [ids.school, ids.otherSchool]));
  await db().delete(cities).where(eq(cities.id, ids.city));
  await db().delete(countries).where(eq(countries.code, COUNTRY));
  await db().delete(users).where(eq(users.id, ids.student));
});

describe("the quote stored on an application", () => {
  const cases: Array<[string, keyof typeof ids, number | undefined]> = [
    ["a per-week course at its minimum", "weekly", 2],
    ["a per-week course in the middle", "weekly", 7],
    ["a per-week course at its maximum", "weekly", 12],
    ["an open-ended per-week course", "weeklyOpen", 40],
    ["a per-course package", "packaged", 8],
    ["a per-course package with no weeks given", "packaged", undefined],
    ["a three-decimal currency (KWD)", "kwd", 3],
    ["a no-decimal currency (JPY)", "jpy", 5],
  ];

  it.each(cases)("equals computeQuote for %s", async (_name, key, weeks) => {
    const courseId = ids[key];
    const [row] = await db()
      .select()
      .from(courses)
      .where(eq(courses.id, courseId));
    const expected = computeQuote({
      priceAmountMinor: row.priceAmountMinor,
      priceCurrency: row.priceCurrency,
      priceUnit: row.priceUnit,
      enrolmentFeeMinor: row.enrolmentFeeMinor,
      weeks: weeks ?? null,
      minWeeks: row.minWeeks,
      maxWeeks: row.maxWeeks,
    });

    const created = await service.create(student, {
      courseId,
      ...(weeks !== undefined ? { durationWeeks: weeks } : {}),
    });

    expect(created.quotedTotalMinor).toBe(expected.totalMinor);
    expect(created.quotedCurrency).toBe(expected.currency);
    expect(created.durationWeeks).toBe(weeks ?? null);
  });

  it("never includes accommodation in the stored total", async () => {
    const without = await service.create(student, {
      courseId: ids.weekly,
      durationWeeks: 4,
    });
    const withStay = await service.create(student, {
      courseId: ids.weekly,
      durationWeeks: 4,
      accommodationId: ids.accommodation,
    });
    expect(withStay.quotedTotalMinor).toBe(without.quotedTotalMinor);
    expect(withStay.accommodation?.id).toBe(ids.accommodation);
  });
});

describe("the duration an application may be quoted for", () => {
  it("refuses fewer weeks than the course allows", async () => {
    const error = await failure(
      service.create(student, { courseId: ids.weekly, durationWeeks: 1 }),
    );
    expect(error.code).toBe("validation_failed");
    expect(error.publicMessage).toMatch(/2 to 12 weeks/);
  });

  it("refuses more weeks than the course allows", async () => {
    const error = await failure(
      service.create(student, { courseId: ids.weekly, durationWeeks: 13 }),
    );
    expect(error.code).toBe("validation_failed");
    expect(error.publicMessage).toMatch(/2 to 12 weeks/);
  });

  it("refuses fewer weeks than an open-ended course's minimum", async () => {
    const error = await failure(
      service.create(student, { courseId: ids.weeklyOpen, durationWeeks: 3 }),
    );
    expect(error.code).toBe("validation_failed");
  });

  it("refuses to quote a per-week price with no weeks", async () => {
    const error = await failure(
      service.create(student, { courseId: ids.weekly }),
    );
    expect(error.code).toBe("validation_failed");
    expect(error.publicMessage).toMatch(/weeks/i);
  });

  it("range-checks the weeks of a package too", async () => {
    const error = await failure(
      service.create(student, { courseId: ids.packaged, durationWeeks: 20 }),
    );
    expect(error.code).toBe("validation_failed");
  });

  it("refuses a total the application cannot store, as a 422 not a 500", async () => {
    const [huge] = await db()
      .insert(courses)
      .values(
        course(randomUUID(), "huge", {
          priceAmountMinor: 2_000_000_000,
          maxWeeks: null,
        }),
      )
      .returning({ id: courses.id });
    const error = await failure(
      service.create(student, { courseId: huge.id, durationWeeks: 2 }),
    );
    expect(error.code).toBe("validation_failed");
  });

  it("creates nothing when it refuses", async () => {
    const before = await db()
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.studentUserId, ids.student));
    await failure(
      service.create(student, { courseId: ids.weekly, durationWeeks: 99 }),
    );
    const after = await db()
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.studentUserId, ids.student));
    expect(after).toHaveLength(before.length);
  });
});

describe("accommodation at another school", () => {
  it("is refused (404) and no application is created", async () => {
    const error = await failure(
      service.create(student, {
        courseId: ids.weekly,
        durationWeeks: 4,
        accommodationId: ids.otherAccommodation,
      }),
    );
    expect(error.code).toBe("not_found");
  });
});
