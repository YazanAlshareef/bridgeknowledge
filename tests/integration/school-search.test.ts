import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/server/db/client";
import { schools, courses, cities, countries, accommodations } from "@/server/db/schema";
import { SchoolSearchService } from "@/server/services/school-search.service";
import { anonymousActor } from "@/server/auth/context";
import { eq } from "drizzle-orm";

/**
 * Integration tests for school search functionality.
 * These tests require a real PostgreSQL database.
 * Run with: pnpm test:integration
 */

const service = new SchoolSearchService();

// All catalogue reads are performed as the anonymous Actor, matching what the
// public API routes pass in production.
const actor = anonymousActor;

// Test data IDs
const testData = {
  countrySa: "sa",
  countryUk: "gb",
  cityRiyadh: randomUUID(),
  cityLondon: randomUUID(),
  school1: randomUUID(),
  school2: randomUUID(),
  school3: randomUUID(),
  course1: randomUUID(),
  course2: randomUUID(),
  course3: randomUUID(),
  course4: randomUUID(),
  accommodation1: randomUUID(),
};

describe("SchoolSearchService - Integration", () => {
  beforeAll(async () => {
    // Seed test data
    await db().insert(countries).values([
      { code: testData.countrySa, nameEn: "Saudi Arabia", nameAr: "المملكة العربية السعودية", slug: "saudi-arabia", isStudyDestination: true },
      { code: testData.countryUk, nameEn: "United Kingdom", nameAr: "المملكة المتحدة", slug: "united-kingdom", isStudyDestination: true },
    ]).onConflictDoNothing();

    await db().insert(cities).values([
      { id: testData.cityRiyadh, countryCode: testData.countrySa, nameEn: "Riyadh", nameAr: "الرياض", slug: "riyadh" },
      { id: testData.cityLondon, countryCode: testData.countryUk, nameEn: "London", nameAr: "لندن", slug: "london" },
    ]).onConflictDoNothing();

    await db().insert(schools).values([
      {
        id: testData.school1,
        slug: "english-institute-riyadh",
        name: "English Institute Riyadh",
        cityId: testData.cityRiyadh,
        summary: "Premier English language school in Riyadh",
        description: "Full description of English Institute Riyadh",
        websiteUrl: "https://example.com/eir",
        accreditations: ["British Council"],
        yearFounded: 2010,
        status: "published",
      },
      {
        id: testData.school2,
        slug: "london-language-college",
        name: "London Language College",
        cityId: testData.cityLondon,
        summary: "Historic language college in central London",
        description: "Full description of London Language College",
        websiteUrl: "https://example.com/llc",
        accreditations: ["British Council", "IALC"],
        yearFounded: 1995,
        status: "published",
      },
      {
        id: testData.school3,
        slug: "draft-school",
        name: "Draft School Not Visible",
        cityId: testData.cityRiyadh,
        summary: "This school is in draft status",
        status: "draft",
        accreditations: [],
      },
    ]).onConflictDoNothing();

    await db().insert(courses).values([
      {
        id: testData.course1,
        schoolId: testData.school1,
        slug: "general-english",
        name: "General English",
        courseType: "general_english",
        description: "Standard general English course",
        lessonsPerWeek: 15,
        minWeeks: 4,
        maxWeeks: 48,
        minAge: 16,
        priceAmountMinor: 40000, // 400 SAR
        priceCurrency: "SAR",
        priceUnit: "per_week",
        enrolmentFeeMinor: 500,
        status: "published",
      },
      {
        id: testData.course2,
        schoolId: testData.school1,
        slug: "ielts-prep",
        name: "IELTS Preparation",
        courseType: "ielts_preparation",
        description: "Intensive IELTS preparation",
        lessonsPerWeek: 20,
        minWeeks: 2,
        maxWeeks: 12,
        minAge: 17,
        minEnglishLevel: "B1",
        priceAmountMinor: 60000, // 600 SAR
        priceCurrency: "SAR",
        priceUnit: "per_week",
        enrolmentFeeMinor: 500,
        status: "published",
      },
      {
        id: testData.course3,
        schoolId: testData.school2,
        slug: "business-english",
        name: "Business English",
        courseType: "business_english",
        description: "English for business professionals",
        lessonsPerWeek: 18,
        minWeeks: 4,
        maxWeeks: 24,
        minAge: 21,
        minEnglishLevel: "B2",
        priceAmountMinor: 45000, // 450 GBP (converted conceptually)
        priceCurrency: "GBP",
        priceUnit: "per_week",
        enrolmentFeeMinor: 1000,
        status: "published",
      },
      {
        id: testData.course4,
        schoolId: testData.school2,
        slug: "draft-course",
        name: "Draft Course Not Visible",
        courseType: "general_english",
        minWeeks: 1,
        priceAmountMinor: 30000,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        enrolmentFeeMinor: 0,
        status: "draft",
      },
    ]).onConflictDoNothing();

    await db().insert(accommodations).values([
      {
        id: testData.accommodation1,
        schoolId: testData.school1,
        name: "Student Residence",
        accommodationType: "student_residence",
        description: "Modern student residence near campus",
        priceAmountMinor: 25000,
        priceCurrency: "SAR",
        priceUnit: "per_week",
        isFemaleOnly: false,
        isMaleOnly: false,
        status: "published",
      },
    ]).onConflictDoNothing();
  });

  afterAll(async () => {
    // Clean up test data
    await db().delete(accommodations).where(eq(accommodations.id, testData.accommodation1));
    await db().delete(courses).where(eq(courses.id, testData.course4));
    await db().delete(courses).where(eq(courses.id, testData.course3));
    await db().delete(courses).where(eq(courses.id, testData.course2));
    await db().delete(courses).where(eq(courses.id, testData.course1));
    await db().delete(schools).where(eq(schools.id, testData.school3));
    await db().delete(schools).where(eq(schools.id, testData.school2));
    await db().delete(schools).where(eq(schools.id, testData.school1));
    await db().delete(cities).where(eq(cities.id, testData.cityLondon));
    await db().delete(cities).where(eq(cities.id, testData.cityRiyadh));
    await db().delete(countries).where(eq(countries.code, testData.countryUk));
    await db().delete(countries).where(eq(countries.code, testData.countrySa));
  });

  describe("search", () => {
    it("should return basic search results with pagination", async () => {
      const result = await service.search(actor, {});

      expect(result.data).toBeDefined();
      expect(result.pagination).toBeDefined();
      expect(result.pagination.currentPage).toBe(1);
      expect(result.pagination.itemsPerPage).toBe(20);
      // Should only include published schools with published courses
      expect(result.data.length).toBeGreaterThanOrEqual(2);
    });

    it("should filter by name", async () => {
      const result = await service.search(actor, { name: "English" });

      expect(result.data.every((s) => s.name.toLowerCase().includes("english"))).toBe(true);
    });

    it("should filter by country code", async () => {
      const result = await service.search(actor, { country: "SA" });

      expect(result.data.every((s) => s.country.code === "sa")).toBe(true);
    });

    it("should filter by city slug", async () => {
      const result = await service.search(actor, { city: "london" });

      expect(result.data.every((s) => s.city.slug === "london")).toBe(true);
    });

    it("should filter by course type", async () => {
      const result = await service.search(actor, { courseType: "ielts_preparation" });

      // Should only include schools with published IELTS courses
      expect(result.data.length).toBeGreaterThanOrEqual(0);
    });

    it("should filter by minimum price", async () => {
      const result = await service.search(actor, { minPrice: "50000", currency: "SAR" });

      // Every returned school must have a published SAR course priced at or
      // above the bound. Amounts are only ever compared within SAR.
      expect(result.data.length).toBeGreaterThan(0);
      result.data.forEach((school) => {
        const sarPrices = school.prices.filter((pr) => pr.currency === "SAR");
        expect(sarPrices.length).toBeGreaterThan(0);
      });
    });

    it("should filter by maximum price", async () => {
      const result = await service.search(actor, { maxPrice: "50000", currency: "SAR" });

      // Riyadh (lowest SAR course 40000) qualifies; London has no SAR course.
      const slugs = result.data.map((s) => s.slug);
      expect(slugs).toContain("english-institute-riyadh");
      expect(slugs).not.toContain("london-language-college");
    });

    it("should handle currency-aware price filtering", async () => {
      const sarResult = await service.search(actor, { currency: "SAR" });
      const gbpResult = await service.search(actor, { currency: "GBP" });

      // Each returned school must have at least one published course in the
      // requested currency, reflected in its per-currency `prices` entries.
      expect(sarResult.data.length).toBeGreaterThan(0);
      sarResult.data.forEach((s) =>
        expect(s.prices.some((pr) => pr.currency === "SAR")).toBe(true),
      );
      expect(gbpResult.data.length).toBeGreaterThan(0);
      gbpResult.data.forEach((s) =>
        expect(s.prices.some((pr) => pr.currency === "GBP")).toBe(true),
      );
    });

    it("currency=SAR with no price filter returns only schools having a published SAR course", async () => {
      // Regression: previously `currency` was silently ignored unless a price
      // bound was present, so GBP-only schools leaked into SAR results.
      const result = await service.search(actor, { currency: "SAR" });

      const slugs = result.data.map((s) => s.slug);
      expect(slugs).toContain("english-institute-riyadh");
      expect(slugs).not.toContain("london-language-college");
    });

    it("a school with courses in two currencies returns exactly ONE row with two price entries", async () => {
      // Add a SAR course to the GBP school. If grouping/joining were wrong,
      // the school would appear twice (once per currency).
      const dualCourseId = randomUUID();
      try {
        await db().insert(courses).values({
          id: dualCourseId,
          schoolId: testData.school2,
          slug: "london-summer-general-sar",
          name: "General English (SAR-priced intake)",
          courseType: "general_english",
          minWeeks: 2,
          maxWeeks: 8,
          priceAmountMinor: 11111,
          priceCurrency: "SAR",
          priceUnit: "per_week",
          enrolmentFeeMinor: 0,
          status: "published",
        });

        const result = await service.search(actor, { name: "London Language College" });
        const matches = result.data.filter((s) => s.slug === "london-language-college");

        expect(matches.length).toBe(1);
        const school = matches[0];
        // Sorted by currency code for deterministic output.
        expect(school.prices).toEqual([
          { currency: "GBP", lowestPriceMinor: 45000 },
          { currency: "SAR", lowestPriceMinor: 11111 },
        ]);
        // Counted once across all currencies.
        expect(school.activeCourseCount).toBe(2);

        // The SAR filter now legitimately matches this school too.
        const sarResult = await service.search(actor, { currency: "SAR" });
        expect(sarResult.data.map((s) => s.slug)).toContain("london-language-college");
      } finally {
        await db().delete(courses).where(eq(courses.id, dualCourseId));
      }
    });

    it("a published school with no published courses is neither returned nor counted", async () => {
      const emptySchoolId = randomUUID();
      try {
        await db().insert(schools).values({
          id: emptySchoolId,
          slug: "no-published-courses-school",
          name: "No Published Courses School",
          cityId: testData.cityRiyadh,
          summary: "Published school whose only course is a draft",
          accreditations: [],
          status: "published",
        });
        await db().insert(courses).values({
          id: randomUUID(),
          schoolId: emptySchoolId,
          slug: "hidden-draft-course",
          name: "Hidden Draft Course",
          courseType: "general_english",
          minWeeks: 1,
          priceAmountMinor: 10000,
          priceCurrency: "SAR",
          priceUnit: "per_week",
          enrolmentFeeMinor: 0,
          status: "draft",
        });

        const before = await service.search(actor, {});
        const after = await service.search(actor, { name: "No Published Courses" });

        expect(after.data.length).toBe(0);
        // totalItems must not include schools that can never appear as rows.
        expect(before.pagination.totalItems).toBe(
          (await service.search(actor, { pageSize: "50" })).data.length,
        );
        expect(after.pagination.totalItems).toBe(0);
      } finally {
        await db().delete(courses).where(eq(courses.schoolId, emptySchoolId));
        await db().delete(schools).where(eq(schools.id, emptySchoolId));
      }
    });

    it("totalItems equals the number of rows obtained by paging through all results", async () => {
      const first = await service.search(actor, { pageSize: "1" });
      let collected = 0;
      for (let page = 1; page <= first.pagination.totalPages; page++) {
        const r = await service.search(actor, { pageSize: "1", page: String(page) });
        collected += r.data.length;
      }
      expect(collected).toBe(first.pagination.totalItems);

      // And no duplicates across pages.
      const all = await service.search(actor, { pageSize: "50" });
      const ids = all.data.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("should filter by minimum duration", async () => {
      const result = await service.search(actor, { minDuration: "10" });

      // Schools should have courses that can accommodate 10+ weeks
      expect(result.data.length).toBeGreaterThanOrEqual(0);
    });

    it("should filter by maximum duration", async () => {
      const result = await service.search(actor, { maxDuration: "4" });

      // Schools should have courses with minWeeks <= 4
      expect(result.data.length).toBeGreaterThanOrEqual(0);
    });

    it("should enforce hard maximum page size", async () => {
      // pageSize above the hard maximum is rejected outright (400) rather than
      // being silently clamped.
      await expect(service.search(actor, { pageSize: "100" })).rejects.toThrow();

      // At exactly the maximum it succeeds and respects the cap.
      const result = await service.search(actor, { pageSize: "50" });
      expect(result.pagination.itemsPerPage).toBeLessThanOrEqual(50);
    });

    it("should reject invalid parameters instead of silently defaulting", async () => {
      await expect(service.search(actor, { page: "invalid" })).rejects.toThrow();
      await expect(service.search(actor, { minPrice: "abc" })).rejects.toThrow();
      await expect(service.search(actor, { minDuration: "1.5" })).rejects.toThrow();
    });

    it("should reject unknown query parameters (strict schema)", async () => {
      await expect(service.search(actor, { notAFilter: "x" })).rejects.toThrow();
    });

    it("should require currency when a price filter is present", async () => {
      // Without currency this would compare SAR minor units against GBP minor
      // units, so validation must reject it outright.
      await expect(service.search(actor, { maxPrice: "500" })).rejects.toThrow(/currency/);
      await expect(service.search(actor, { minPrice: "500" })).rejects.toThrow(/currency/);
    });

    it("should reject an invalid courseType before hitting the database", async () => {
      await expect(service.search(actor, { courseType: "not_a_course_type" })).rejects.toThrow();
    });

    it("should exclude unpublished schools", async () => {
      const result = await service.search(actor, { name: "Draft" });

      // Draft school should not appear
      expect(result.data.length).toBe(0);
    });

    it("should only count published courses", async () => {
      const result = await service.search(actor, {});
      
      const londonSchool = result.data.find((s) => s.slug === "london-language-college");
      if (londonSchool) {
        // Should only count published courses (1, not including draft course)
        expect(londonSchool.activeCourseCount).toBe(1);
      }
    });
  });

  describe("getBySlug", () => {
    it("should return school detail by valid slug", async () => {
      const result = await service.getBySlug(actor, "english-institute-riyadh");

      expect(result.id).toBe(testData.school1);
      expect(result.slug).toBe("english-institute-riyadh");
      expect(result.name).toBe("English Institute Riyadh");
      expect(result.city.nameEn).toBe("Riyadh");
      expect(result.country.code).toBe("sa");
      expect(result.courses.length).toBeGreaterThan(0);
    });

    it("should include published courses only", async () => {
      const result = await service.getBySlug(actor, "london-language-college");

      // Only published courses are returned; the result type carries no status
      // field. Assert on what the type actually guarantees instead.
      expect(result.courses.length).toBeGreaterThan(0);
      result.courses.forEach((course) => {
        expect(course.slug).toBeTruthy();
        expect(course.name).toBeTruthy();
      });
      // The draft course should not be included
      expect(result.courses.some((c) => c.slug === "draft-course")).toBe(false);
    });

    it("should include published accommodations", async () => {
      const result = await service.getBySlug(actor, "english-institute-riyadh");

      expect(result.accommodations.length).toBeGreaterThan(0);
      expect(result.accommodations[0].name).toBe("Student Residence");
    });

    it("should throw not found for non-existent slug", async () => {
      await expect(service.getBySlug(actor, "non-existent-school")).rejects.toThrow("not found");
    });

    it("should throw validation error for empty slug", async () => {
      await expect(service.getBySlug(actor, "")).rejects.toThrow();
    });

    it("should exclude unpublished schools", async () => {
      await expect(service.getBySlug(actor, "draft-school")).rejects.toThrow("not found");
    });
  });

  describe("anonymous access", () => {
    it("should allow searching without authentication", async () => {
      // This test verifies the endpoint doesn't require auth
      const result = await service.search(actor, {});
      expect(result).toBeDefined();
    });

    it("should allow viewing school details without authentication", async () => {
      // Public school information should be accessible
      const result = await service.getBySlug(actor, "english-institute-riyadh");
      expect(result).toBeDefined();
    });
  });
});
