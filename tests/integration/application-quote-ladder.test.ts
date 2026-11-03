import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applications,
  cities,
  countries,
  coursePriceTiers,
  courses,
  schools,
  users,
} from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { ApplicationService } from "@/server/services/application.service";

/**
 * The quote stored on an application follows the school's price ladder, and a
 * guide price ('from' / 'estimate' with no ladder) is never stored as a total.
 */

const service = new ApplicationService();
const COUNTRY = "xl";
const ids = {
  student: randomUUID(),
  city: randomUUID(),
  school: randomUUID(),
  ladder: randomUUID(),
  fromOnly: randomUUID(),
  estimate: randomUUID(),
  promoOn: randomUUID(),
  promoOff: randomUUID(),
  noFee: randomUUID(),
};
const student: Actor = {
  kind: "user",
  userId: ids.student,
  role: "student",
  schoolIds: [],
  guardedStudentIds: [],
};

const provenance = {
  priceSourceUrl: "https://ladder.example/fees",
  priceCheckedOn: "2026-11-01",
};
const base = {
  schoolId: ids.school,
  courseType: "general_english" as const,
  minWeeks: 1,
  maxWeeks: null,
  priceAmountMinor: 29500,
  priceCurrency: "EUR",
  priceUnit: "per_week" as const,
  enrolmentFeeMinor: 7500,
  status: "published" as const,
};

beforeAll(async () => {
  await db()
    .insert(users)
    .values({
      id: ids.student,
      email: `ladder-${ids.student}@example.test`,
      role: "student",
      status: "active",
    });
  await db().insert(countries).values({
    code: COUNTRY,
    nameEn: "BK Ladder Country",
    slug: "bk-ladder-country",
  });
  await db().insert(cities).values({
    id: ids.city,
    countryCode: COUNTRY,
    nameEn: "BK Ladder City",
    slug: "bk-ladder-city",
  });
  await db().insert(schools).values({
    id: ids.school,
    slug: "bk-ladder-school",
    name: "BK Ladder School",
    cityId: ids.city,
    status: "published",
  });
  await db()
    .insert(courses)
    .values([
      {
        ...base,
        id: ids.ladder,
        slug: "ladder",
        name: "Ladder",
        priceBasis: "from",
        ...provenance,
      },
      {
        ...base,
        id: ids.fromOnly,
        slug: "from-only",
        name: "From only",
        priceBasis: "from",
        ...provenance,
      },
      {
        ...base,
        id: ids.estimate,
        slug: "estimate",
        name: "Estimate",
        priceBasis: "estimate",
        ...provenance,
      },
      {
        ...base,
        id: ids.promoOn,
        slug: "promo-on",
        name: "Promo on",
        priceBasis: "exact",
        ...provenance,
        priceAmountMinor: 30000,
        promoPriceMinor: 27000,
        promoEndsOn: "2999-12-31",
      },
      {
        ...base,
        id: ids.noFee,
        slug: "no-fee",
        name: "Fee not published",
        priceBasis: "exact",
        ...provenance,
        enrolmentFeeMinor: 0,
        enrolmentFeePublished: false,
      },
      {
        ...base,
        id: ids.promoOff,
        slug: "promo-off",
        name: "Promo off",
        priceBasis: "exact",
        ...provenance,
        priceAmountMinor: 30000,
        promoPriceMinor: 27000,
        promoEndsOn: "2020-01-01",
      },
    ]);
  await db()
    .insert(coursePriceTiers)
    .values([
      { courseId: ids.ladder, fromWeeks: 1, priceMinor: 29500 },
      { courseId: ids.ladder, fromWeeks: 5, priceMinor: 26000 },
      { courseId: ids.ladder, fromWeeks: 12, priceMinor: 23000 },
    ]);
});

afterAll(async () => {
  await db()
    .delete(applications)
    .where(eq(applications.studentUserId, ids.student));
  await db()
    .delete(courses)
    .where(
      inArray(courses.id, [
        ids.ladder,
        ids.fromOnly,
        ids.estimate,
        ids.promoOn,
        ids.promoOff,
        ids.noFee,
      ]),
    );
  await db().delete(schools).where(eq(schools.id, ids.school));
  await db().delete(cities).where(eq(cities.id, ids.city));
  await db().delete(countries).where(eq(countries.code, COUNTRY));
  await db().delete(users).where(eq(users.id, ids.student));
});

async function stored(courseId: string, weeks: number) {
  const created = await service.create(student, {
    courseId,
    durationWeeks: weeks,
  });
  const [row] = await db()
    .select({
      total: applications.quotedTotalMinor,
      currency: applications.quotedCurrency,
    })
    .from(applications)
    .where(eq(applications.id, created.id));
  return row!;
}

describe("the stored quote", () => {
  it("12 weeks on a laddered course is the ladder (276000 + fee), not 12 x the list price", async () => {
    expect((await stored(ids.ladder, 12)).total).toBe(283500);
  });

  it("a 'from' price with no ladder is not stored as a total", async () => {
    const row = await stored(ids.fromOnly, 4);
    expect(row.total).toBeNull();
    expect(row.currency).toBeNull();
  });

  it("an 'estimate' is not stored as a total either", async () => {
    expect((await stored(ids.estimate, 4)).total).toBeNull();
  });

  it("a promotion, running or ended, does not change the stored total", async () => {
    expect((await stored(ids.promoOn, 2)).total).toBe(30000 * 2 + 7500);
    expect((await stored(ids.promoOff, 2)).total).toBe(30000 * 2 + 7500);
  });

  it("a course whose enrolment fee is not published is not stored as an exact total", async () => {
    const row = await stored(ids.noFee, 2);
    expect(row.total).toBeNull();
    expect(row.currency).toBeNull();
  });

  it("keeps the 409 quote_changed contract for an exact total", async () => {
    const error = await service
      .create(student, {
        courseId: ids.ladder,
        durationWeeks: 12,
        expectedTotalMinor: 361500, // the old, wrong figure: 12 x 29500 + 7500
        expectedCurrency: "EUR",
      })
      .then(
        () => null,
        (e: unknown) => e,
      );
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("conflict");
    expect(
      (error as AppError).details as {
        reason: string;
        quote: { totalMinor: number };
      },
    ).toMatchObject({ reason: "quote_changed", quote: { totalMinor: 283500 } });
  });
});
