import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PRICE_UNITS } from "@/server/domain/enums";
import { anonymousActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  cities,
  countries,
  courses,
  schoolImages,
  schools,
} from "@/server/db/schema";
import { SchoolSearchService } from "@/server/services/school-search.service";
import type {
  CourseDetailResult,
  SchoolDetailResult,
  SchoolSearchResult,
} from "@/server/services/school-search.types";

/**
 * Guards the contract between what the service RETURNS and what the UI READS.
 *
 * This file exists because of a bug that shipped past every other check. The
 * service returned `prices: SchoolPriceEntry[]`; `SchoolCard` read
 * `school.lowestPriceMinor`. Both were correct against their own copy of
 * `SchoolSearchResult` — there were two copies, in two files — so `tsc`,
 * ESLint, 58 unit tests and 46 integration tests all passed while every price
 * on every card rendered blank.
 *
 * A single shared type now makes the *shape* a compile error. That is not
 * enough on its own: a query that forgets to select a column still type-checks,
 * because the mapping object is built by hand. So this suite asserts the
 * opposite direction too — that a real response from a real database actually
 * carries every key the type promises.
 *
 * `Record<keyof T, true>` is the load-bearing part. Add a field to
 * `SchoolSearchResult` and this file stops compiling until the field is listed
 * here, at which point the runtime assertion starts demanding the service
 * really returns it.
 */

const REQUIRED_SEARCH_KEYS: Record<keyof SchoolSearchResult, true> = {
  id: true,
  slug: true,
  name: true,
  city: true,
  country: true,
  summary: true,
  summaryAr: true,
  accreditations: true,
  yearFounded: true,
  partnerStatus: true,
  checkedOn: true,
  prices: true,
  activeCourseCount: true,
  coverImageUrl: true,
  coverImageAlt: true,
  courseTypes: true,
  lessonsPerWeek: true,
  minEntryLevel: true,
  ageRange: true,
  weeks: true,
};

const REQUIRED_COURSE_DETAIL_KEYS: Record<keyof CourseDetailResult, true> = {
  course: true,
  school: true,
  accommodations: true,
  otherCourses: true,
};

const REQUIRED_DETAIL_KEYS: Record<keyof SchoolDetailResult, true> = {
  id: true,
  slug: true,
  name: true,
  description: true,
  websiteUrl: true,
  city: true,
  country: true,
  summary: true,
  accreditations: true,
  yearFounded: true,
  coverImageUrl: true,
  coverImageAlt: true,
  summaryAr: true,
  descriptionAr: true,
  partnerStatus: true,
  sourceUrl: true,
  checkedOn: true,
  confidence: true,
  address: true,
  contact: true,
  accreditationRecords: true,
  faqs: true,
  sources: true,
  prices: true,
  courseTypes: true,
  lessonsPerWeek: true,
  minEntryLevel: true,
  ageRange: true,
  weeks: true,
  images: true,
  courses: true,
  accommodations: true,
};

const service = new SchoolSearchService();

/*
 * This suite builds its own fixture rather than leaning on `pnpm db:seed`.
 *
 * It must hold on an empty database and on a seeded one, because CI seeds and
 * a developer running it locally may not have. It also must not collide with
 * the seed: `xa` is in ISO 3166-1's user-assigned range, so no real catalogue
 * country can take it, and every slug is prefixed.
 *
 * The fixture deliberately includes a cover image and courses in two
 * currencies — the two things the response shape got wrong before.
 */
const fixture = {
  countryCode: "xa",
  cityId: randomUUID(),
  schoolId: randomUUID(),
  courseGbp: randomUUID(),
  courseSar: randomUUID(),
  imageId: randomUUID(),
  schoolSlug: "bk-contract-school",
};

beforeAll(async () => {
  await db().insert(countries).values({
    code: fixture.countryCode,
    nameEn: "Contract Test Country",
    nameAr: "بلد اختبار العقد",
    slug: "bk-contract-country",
    isStudyDestination: true,
  });
  await db().insert(cities).values({
    id: fixture.cityId,
    countryCode: fixture.countryCode,
    nameEn: "Contract Test City",
    nameAr: "مدينة اختبار العقد",
    slug: "bk-contract-city",
  });
  await db().insert(schools).values({
    id: fixture.schoolId,
    slug: fixture.schoolSlug,
    name: "BK Contract Test School",
    cityId: fixture.cityId,
    summary: "Fixture school for the response-shape contract suite.",
    accreditations: [],
    status: "published",
    coverImageUrl: "https://example.invalid/bk-contract-cover.jpg",
    coverImageAlt: "Placeholder cover image for a fixture school.",
  });
  await db()
    .insert(courses)
    .values([
      {
        id: fixture.courseGbp,
        schoolId: fixture.schoolId,
        slug: "bk-contract-course-gbp",
        name: "Contract Course (GBP)",
        courseType: "general_english",
        minWeeks: 2,
        priceAmountMinor: 24000,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        enrolmentFeeMinor: 0,
        status: "published",
      },
      {
        // A second currency on the same school: the case that used to return
        // the school twice, and that makes a single "lowest price" meaningless.
        id: fixture.courseSar,
        schoolId: fixture.schoolId,
        slug: "bk-contract-course-sar",
        name: "Contract Course (SAR)",
        courseType: "general_english",
        minWeeks: 2,
        priceAmountMinor: 11111,
        priceCurrency: "SAR",
        priceUnit: "per_week",
        enrolmentFeeMinor: 0,
        status: "published",
      },
    ]);
  await db().insert(schoolImages).values({
    id: fixture.imageId,
    schoolId: fixture.schoolId,
    url: "https://example.invalid/bk-contract-gallery-1.jpg",
    alt: "Placeholder gallery image for a fixture school.",
    position: 0,
  });
});

afterAll(async () => {
  // Only rows this suite created, by the ids it generated.
  await db().delete(schoolImages).where(eq(schoolImages.id, fixture.imageId));
  await db().delete(courses).where(eq(courses.schoolId, fixture.schoolId));
  await db().delete(schools).where(eq(schools.id, fixture.schoolId));
  await db().delete(cities).where(eq(cities.id, fixture.cityId));
  await db().delete(countries).where(eq(countries.code, fixture.countryCode));
});

describe("school search response contract", () => {
  it("returns every key the search result type promises", async () => {
    const result = await service.search(anonymousActor, { pageSize: "50" });

    // The seed guarantees published schools with published courses. An empty
    // page would make every assertion below vacuously true, so fail loudly
    // rather than pass on nothing.
    expect(result.data.length).toBeGreaterThan(0);

    for (const school of result.data) {
      expect(Object.keys(school).sort()).toEqual(
        Object.keys(REQUIRED_SEARCH_KEYS).sort(),
      );
    }
  });

  it("returns every key the detail result type promises", async () => {
    const detail = await service.getBySlug(anonymousActor, fixture.schoolSlug);

    // The fixture school has one gallery image and a cover, so neither the
    // gallery nor the cover assertion can pass vacuously.
    expect(detail.images).toHaveLength(1);
    expect(detail.coverImageUrl).toBeTruthy();

    expect(Object.keys(detail).sort()).toEqual(
      Object.keys(REQUIRED_DETAIL_KEYS).sort(),
    );
  });

  it("returns every key the course detail result type promises", async () => {
    const detail = await service.getCourse(
      anonymousActor,
      fixture.schoolSlug,
      "bk-contract-course-gbp",
    );

    expect(Object.keys(detail).sort()).toEqual(
      Object.keys(REQUIRED_COURSE_DETAIL_KEYS).sort(),
    );
    // The sibling list, not this course: the SAR course is the other one.
    expect(detail.otherCourses.map((c) => c.slug)).toEqual([
      "bk-contract-course-sar",
    ]);
  });

  it("never exposes a single cross-currency price field", async () => {
    const result = await service.search(anonymousActor, { pageSize: "50" });

    // The old shape. If either name comes back, someone has reintroduced a
    // "lowest price" that silently picks a winner across currencies.
    for (const school of result.data) {
      expect(school).not.toHaveProperty("lowestPriceMinor");
      expect(school).not.toHaveProperty("priceCurrency");
      expect(Array.isArray(school.prices)).toBe(true);
    }
  });

  it("gives every price entry a currency and an integer minor amount", async () => {
    const result = await service.search(anonymousActor, { pageSize: "50" });

    const entries = result.data.flatMap((school) => school.prices);
    expect(entries.length).toBeGreaterThan(0);

    for (const entry of entries) {
      // A three-letter ISO 4217 code, because formatMoney derives the decimal
      // exponent from it — KWD has three decimals, SAR two. A missing or
      // malformed code is a ten-fold rendering error, not a cosmetic one.
      expect(entry.currency).toMatch(/^[A-Z]{3}$/);
      expect(Number.isInteger(entry.lowestPriceMinor)).toBe(true);
      // And the unit it is per: a price with no unit cannot be labelled.
      expect(PRICE_UNITS).toContain(entry.unit);
    }
  });

  it("pairs a cover image with alt text, or has neither", async () => {
    const result = await service.search(anonymousActor, { pageSize: "50" });

    // The database enforces this with a check constraint. Asserting it here
    // catches a mapping that drops one of the two on the way out.
    for (const school of result.data) {
      expect(school.coverImageUrl === null).toBe(school.coverImageAlt === null);
    }
  });
});
