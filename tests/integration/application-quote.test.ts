import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { quoteForInput } from "@/components/discovery/course-page";
import { anonymousActor, type Actor } from "@/server/auth/context";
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
import { AppError } from "@/server/errors";
import { jsonError } from "@/server/http/responses";
import { ApplicationService } from "@/server/services/application.service";
import { SchoolSearchService } from "@/server/services/school-search.service";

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
const schoolSearch = new SchoolSearchService();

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
  nightly: randomUUID(),
  pricey: randomUUID(),
  openPackage: randomUUID(),
  lower: randomUUID(),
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
      // A course priced per night is a data fault: nothing can quote it.
      course(ids.nightly, "nightly", { priceUnit: "per_night" }),
      // Open-ended and dear: past 520 weeks is allowed, but not past the
      // largest total an application can hold.
      course(ids.pricey, "pricey", {
        priceAmountMinor: 5_000_000,
        minWeeks: 1,
        maxWeeks: null,
      }),
      // Open-ended and per course: the weeks never reach the total, so only
      // the column's own limit can stop a huge number of them.
      course(ids.openPackage, "open-package", {
        priceUnit: "per_course",
        minWeeks: 1,
        maxWeeks: null,
      }),
      // A currency stored in lower case (the column has no CHECK).
      course(ids.lower, "lower", { priceCurrency: "gbp" }),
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
  // [name, id key, course slug, weeks, the total worked out by hand]
  const cases: Array<
    [string, keyof typeof ids, string, number | undefined, number]
  > = [
    ["a per-week course at its minimum", "weekly", "weekly", 2, 53_000],
    ["a per-week course in the middle", "weekly", "weekly", 7, 173_000],
    ["a per-week course at its maximum", "weekly", "weekly", 12, 293_000],
    ["an open-ended per-week course", "weeklyOpen", "weekly-open", 40, 965_000],
    ["a per-course package", "packaged", "packaged", 8, 125_000],
    [
      "a per-course package with no weeks given",
      "packaged",
      "packaged",
      undefined,
      125_000,
    ],
    ["a three-decimal currency (KWD)", "kwd", "kwd", 3, 765_500],
    ["a no-decimal currency (JPY)", "jpy", "jpy", 5, 85_000],
  ];

  /*
   * The figure stored must be the figure the course page shows. The page's
   * quote is `quoteForInput` over what the public course read returns, so it
   * is computed here the way the page does it (the course as the API serves
   * it, the weeks as text), not by calling the service's own function again,
   * and one literal total per case pins the arithmetic itself.
   */
  it.each(cases)(
    "equals what the course page shows, and the hand-worked total, for %s",
    async (_name, key, slug, weeks, literal) => {
      const { course: published } = await schoolSearch.getCourse(
        anonymousActor,
        "bk-quote-school-0",
        slug,
      );
      const shown = quoteForInput(
        published,
        String(weeks ?? published.minWeeks),
      );
      expect(shown.ok).toBe(true);
      if (!shown.ok) return;

      const created = await service.create(student, {
        courseId: ids[key],
        ...(weeks !== undefined ? { durationWeeks: weeks } : {}),
      });

      expect(created.quotedTotalMinor).toBe(shown.quote.totalMinor);
      expect(created.quotedTotalMinor).toBe(literal);
      expect(created.quotedCurrency).toBe(shown.quote.currency);
      expect(created.durationWeeks).toBe(weeks ?? null);
    },
  );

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

describe("why a request was refused", () => {
  it("says which rule, and the course's limits, in details (422)", async () => {
    const tooMany = await failure(
      service.create(student, { courseId: ids.weekly, durationWeeks: 99 }),
    );
    expect(tooMany.code).toBe("validation_failed");
    expect(tooMany.details).toEqual({
      reason: "weeks_out_of_range",
      minWeeks: 2,
      maxWeeks: 12,
    });

    const missing = await failure(
      service.create(student, { courseId: ids.weekly }),
    );
    expect(missing.details).toMatchObject({ reason: "weeks_required" });
  });

  it("reports an over-large total as overflow, not as a weeks problem", async () => {
    const error = await failure(
      service.create(student, { courseId: ids.pricey, durationWeeks: 600 }),
    );
    expect(error.code).toBe("validation_failed");
    expect(error.details).toMatchObject({ reason: "overflow" });
    // The message is the quote's, never zod's "too big" about 520 weeks.
    expect(error.publicMessage).toMatch(/too large/i);
  });

  it("allows an open-ended course past 520 weeks while the total fits", async () => {
    const created = await service.create(student, {
      courseId: ids.weeklyOpen,
      durationWeeks: 600,
    });
    expect(created.durationWeeks).toBe(600);
    expect(created.quotedTotalMinor).toBe(24000 * 600 + 5000);
  });

  it("a stay past what the column holds is a 422 with a stable reason, never a 500", async () => {
    // 2147483647 is the largest the integer column stores; one more, or far
    // more, must be refused here and not by the database.
    const atLimit = await service.create(student, {
      courseId: ids.openPackage,
      durationWeeks: 2_147_483_647,
    });
    expect(atLimit.durationWeeks).toBe(2_147_483_647);
    for (const weeks of [2_147_483_648, 3_000_000_000, 9_007_199_254_740_991]) {
      const error = await failure(
        service.create(student, {
          courseId: ids.openPackage,
          durationWeeks: weeks,
        }),
      );
      expect(error.code, String(weeks)).toBe("validation_failed");
      expect(error.details, String(weeks)).toMatchObject({
        reason: "weeks_out_of_range",
      });
    }
    // A number that is not even a safe integer is refused by the schema.
    const unsafe = await failure(
      service.create(student, {
        courseId: ids.openPackage,
        durationWeeks: 1e21,
      }),
    );
    expect(unsafe.code).toBe("validation_failed");
    // A per-week course with a free price (the total cap does not bind) too.
    const free = await failure(
      service.create(student, {
        courseId: ids.weeklyOpen,
        durationWeeks: 3_000_000_000,
      }),
    );
    expect(free.code).toBe("validation_failed");
  });

  it("takes only a real number of weeks, never a coerced string, array or boolean", async () => {
    for (const bad of ["4", "0x4", "1e1", true, [4], null, 4.5]) {
      const error = await failure(
        service.create(student, {
          courseId: ids.weekly,
          durationWeeks: bad,
        }),
      );
      expect(error.code, JSON.stringify(bad)).toBe("validation_failed");
    }
  });

  it("treats a course priced per night as the server's fault (500), not the client's 422", async () => {
    const error = await failure(
      service.create(student, { courseId: ids.nightly, durationWeeks: 4 }),
    );
    expect(error.code).toBe("internal");
    // The client body is the generic sentence only: nothing about the row, the
    // unit or the cause (the fault is logged by the route wrapper).
    const body = await jsonError(error).json();
    expect(body).toEqual({
      error: {
        code: "internal",
        message: "Something went wrong on our side. Try again later.",
      },
    });
    expect(JSON.stringify(body)).not.toMatch(/per_night|nightly|unit/i);
    // And nothing was created.
    const rows = await db()
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.courseId, ids.nightly));
    expect(rows).toHaveLength(0);
  });
});

describe("confirming the quote the person saw", () => {
  const expected = { expectedTotalMinor: 53_000, expectedCurrency: "GBP" };

  it("creates the application when the expected total and currency match", async () => {
    const created = await service.create(student, {
      courseId: ids.weekly,
      durationWeeks: 2,
      ...expected,
    });
    expect(created.quotedTotalMinor).toBe(53_000);
  });

  it("still works with no expectation, for a mobile app or an older page", async () => {
    const created = await service.create(student, {
      courseId: ids.weekly,
      durationWeeks: 2,
    });
    expect(created.quotedTotalMinor).toBe(53_000);
  });

  it("refuses with 409 and the fresh quote when the price moved, creating nothing", async () => {
    const before = await db()
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.studentUserId, ids.student));
    await db()
      .update(courses)
      .set({ priceAmountMinor: 26_000 })
      .where(eq(courses.id, ids.weekly));
    try {
      const error = await failure(
        service.create(student, {
          courseId: ids.weekly,
          durationWeeks: 2,
          ...expected,
        }),
      );
      expect(error.code).toBe("conflict");
      expect(error.details).toMatchObject({
        reason: "quote_changed",
        quote: {
          totalMinor: 26_000 * 2 + 5_000,
          currency: "GBP",
          weeks: 2,
          priceUnit: "per_week",
        },
        course: {
          priceAmountMinor: 26_000,
          priceCurrency: "GBP",
          priceUnit: "per_week",
          enrolmentFeeMinor: 5_000,
          minWeeks: 2,
          maxWeeks: 12,
        },
      });
      const after = await db()
        .select({ id: applications.id })
        .from(applications)
        .where(eq(applications.studentUserId, ids.student));
      expect(after).toHaveLength(before.length);

      // Sending the fresh figure goes through.
      const created = await service.create(student, {
        courseId: ids.weekly,
        durationWeeks: 2,
        expectedTotalMinor: 57_000,
        expectedCurrency: "GBP",
      });
      expect(created.quotedTotalMinor).toBe(57_000);
    } finally {
      await db()
        .update(courses)
        .set({ priceAmountMinor: 24_000 })
        .where(eq(courses.id, ids.weekly));
    }
  });

  it("refuses when the currency moved, even at the same amount", async () => {
    const error = await failure(
      service.create(student, {
        courseId: ids.weekly,
        durationWeeks: 2,
        expectedTotalMinor: 53_000,
        expectedCurrency: "SAR",
      }),
    );
    expect(error.code).toBe("conflict");
  });

  it("wants both fields or neither", async () => {
    for (const half of [
      { expectedTotalMinor: 53_000 },
      { expectedCurrency: "GBP" },
    ]) {
      const error = await failure(
        service.create(student, {
          courseId: ids.weekly,
          durationWeeks: 2,
          ...half,
        }),
      );
      expect(error.code).toBe("validation_failed");
    }
    const bad = await failure(
      service.create(student, {
        courseId: ids.weekly,
        durationWeeks: 2,
        expectedTotalMinor: 5.5,
        expectedCurrency: "GBP",
      }),
    );
    expect(bad.code).toBe("validation_failed");
  });

  it("does not let a stale expectation hide a weeks error: the quote's own refusal comes first", async () => {
    const error = await failure(
      service.create(student, {
        courseId: ids.weekly,
        durationWeeks: 99,
        ...expected,
      }),
    );
    expect(error.code).toBe("validation_failed");
  });
});

describe("authorisation comes before the price comparison", () => {
  const mismatch = { expectedTotalMinor: 1, expectedCurrency: "GBP" };

  it("an agent with no link to the student is refused (403) even with a stale expectation", async () => {
    const agent: Actor = {
      kind: "user",
      userId: randomUUID(),
      role: "agent",
      schoolIds: [],
      guardedStudentIds: [],
    };
    for (const extra of [mismatch, { durationWeeks: 99 }, {}]) {
      const error = await failure(
        service.create(agent, {
          courseId: ids.weekly,
          durationWeeks: 4,
          studentUserId: randomUUID(),
          ...extra,
        }),
      );
      expect(error.code, JSON.stringify(extra)).toBe("forbidden");
    }
  });

  it("a parent whose guardianship is gone is refused (403), not told the price changed", async () => {
    const childId = randomUUID();
    const parent: Actor = {
      kind: "user",
      userId: randomUUID(),
      role: "parent",
      schoolIds: [],
      // The request began with a link in hand; no ACTIVE row exists now.
      guardedStudentIds: [childId],
    };
    for (const extra of [mismatch, { durationWeeks: 99 }]) {
      const error = await failure(
        service.create(parent, {
          courseId: ids.weekly,
          durationWeeks: 4,
          studentUserId: childId,
          ...extra,
        }),
      );
      expect(error.code, JSON.stringify(extra)).toBe("forbidden");
    }
  });
});

describe("the currency a page sends back", () => {
  it("a course stored as gbp works whether the page sends gbp or GBP", async () => {
    for (const expectedCurrency of ["gbp", "GBP"]) {
      const created = await service.create(student, {
        courseId: ids.lower,
        durationWeeks: 2,
        expectedTotalMinor: 53_000,
        expectedCurrency,
      });
      expect(created.quotedTotalMinor).toBe(53_000);
    }
  });

  it("still refuses a different currency", async () => {
    const error = await failure(
      service.create(student, {
        courseId: ids.lower,
        durationWeeks: 2,
        expectedTotalMinor: 53_000,
        expectedCurrency: "sar",
      }),
    );
    expect(error.code).toBe("conflict");
  });
});

describe("the course row is locked while an application is created from it", () => {
  it("an editor holding the row makes create wait, and the quote it stores is the edited one", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let editing: () => void = () => {};
    const editorHasRow = new Promise<void>((resolve) => {
      editing = resolve;
    });

    // An editor takes the row for update, then changes the price at its end.
    const editor = db().transaction(async (tx) => {
      await tx
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.id, ids.weekly))
        .for("update");
      editing();
      await gate;
      await tx
        .update(courses)
        .set({ priceAmountMinor: 30_000 })
        .where(eq(courses.id, ids.weekly));
    });
    await editorHasRow;

    let settled = false;
    const creating = service
      .create(student, {
        courseId: ids.weekly,
        durationWeeks: 2,
        expectedTotalMinor: 53_000,
        expectedCurrency: "GBP",
      })
      .then(
        (value) => ({ value }),
        (error: unknown) => ({ error }),
      )
      .finally(() => {
        settled = true;
      });

    try {
      // It is waiting on the row, not quoting a stale price.
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(settled).toBe(false);
      release();
      await editor;
      const outcome = await creating;
      // It saw the edited price: the confirmed 53,000 no longer matches.
      expect("error" in outcome).toBe(true);
      const error = (outcome as { error: AppError }).error;
      expect(error.code).toBe("conflict");
      expect(error.details).toMatchObject({
        quote: { totalMinor: 30_000 * 2 + 5_000 },
      });
    } finally {
      release();
      await editor.catch(() => {});
      await db()
        .update(courses)
        .set({ priceAmountMinor: 24_000 })
        .where(eq(courses.id, ids.weekly));
    }
  });
});
