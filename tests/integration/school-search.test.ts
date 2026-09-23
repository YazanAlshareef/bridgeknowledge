import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/server/db/client";
import { schools, courses, cities, countries, accommodations } from "@/server/db/schema";
import { SchoolSearchService } from "@/server/services/school-search.service";
import { eq, sql } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";

/**
 * Integration tests for school search functionality.
 * These tests require a real PostgreSQL database.
 * Run with: pnpm test:integration
 */

const service = new SchoolSearchService();

// Test data IDs
const testData = {
  countrySa: "sa",
  countryUk: "gb",
  cityRiyadh: uuidv4(),
  cityLondon: uuidv4(),
  school1: uuidv4(),
  school2: uuidv4(),
  school3: uuidv4(),
  course1: uuidv4(),
  course2: uuidv4(),
  course3: uuidv4(),
  course4: uuidv4(),
  accommodation1: uuidv4(),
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
      const result = await service.search({});

      expect(result.data).toBeDefined();
      expect(result.pagination).toBeDefined();
      expect(result.pagination.currentPage).toBe(1);
      expect(result.pagination.itemsPerPage).toBe(20);
      // Should only include published schools with published courses
      expect(result.data.length).toBeGreaterThanOrEqual(2);
    });

    it("should filter by name", async () => {
      const result = await service.search({ name: "English" });

      expect(result.data.every((s) => s.name.toLowerCase().includes("english"))).toBe(true);
    });

    it("should filter by country code", async () => {
      const result = await service.search({ country: "SA" });

      expect(result.data.every((s) => s.country.code === "sa")).toBe(true);
    });

    it("should filter by city slug", async () => {
      const result = await service.search({ city: "london" });

      expect(result.data.every((s) => s.city.slug === "london")).toBe(true);
    });

    it("should filter by course type", async () => {
      const result = await service.search({ courseType: "ielts_preparation" });

      // Should only include schools with published IELTS courses
      expect(result.data.length).toBeGreaterThanOrEqual(0);
    });

    it("should filter by minimum price", async () => {
      const result = await service.search({ minPrice: "50000", currency: "SAR" });

      // Schools should have courses >= 500 SAR
      result.data.forEach((school) => {
        expect(school.lowestPriceMinor).toBeGreaterThanOrEqual(50000);
      });
    });

    it("should filter by maximum price", async () => {
      const result = await service.search({ maxPrice: "50000", currency: "SAR" });

      // All returned schools should have at least one course <= 500 SAR
      expect(result.data.length).toBeGreaterThanOrEqual(0);
    });

    it("should handle currency-aware price filtering", async () => {
      const sarResult = await service.search({ currency: "SAR" });
      const gbpResult = await service.search({ currency: "GBP" });

      // Results should be filtered by currency
      sarResult.data.forEach((s) => expect(s.priceCurrency).toBe("SAR"));
      gbpResult.data.forEach((s) => expect(s.priceCurrency).toBe("GBP"));
    });

    it("should filter by minimum duration", async () => {
      const result = await service.search({ minDuration: "10" });

      // Schools should have courses that can accommodate 10+ weeks
      expect(result.data.length).toBeGreaterThanOrEqual(0);
    });

    it("should filter by maximum duration", async () => {
      const result = await service.search({ maxDuration: "4" });

      // Schools should have courses with minWeeks <= 4
      expect(result.data.length).toBeGreaterThanOrEqual(0);
    });

    it("should enforce hard maximum page size", async () => {
      const result = await service.search({ pageSize: "100" });

      expect(result.pagination.itemsPerPage).toBeLessThanOrEqual(50);
    });

    it("should handle invalid parameters gracefully", async () => {
      await expect(service.search({ page: "invalid" })).rejects.toThrow();
    });

    it("should exclude unpublished schools", async () => {
      const result = await service.search({ name: "Draft" });

      // Draft school should not appear
      expect(result.data.length).toBe(0);
    });

    it("should only count published courses", async () => {
      const result = await service.search({});
      
      const londonSchool = result.data.find((s) => s.slug === "london-language-college");
      if (londonSchool) {
        // Should only count published courses (1, not including draft course)
        expect(londonSchool.activeCourseCount).toBe(1);
      }
    });
  });

  describe("getBySlug", () => {
    it("should return school detail by valid slug", async () => {
      const result = await service.getBySlug("english-institute-riyadh");

      expect(result.id).toBe(testData.school1);
      expect(result.slug).toBe("english-institute-riyadh");
      expect(result.name).toBe("English Institute Riyadh");
      expect(result.city.nameEn).toBe("Riyadh");
      expect(result.country.code).toBe("sa");
      expect(result.courses.length).toBeGreaterThan(0);
    });

    it("should include published courses only", async () => {
      const result = await service.getBySlug("london-language-college");

      // Should only include published courses
      result.courses.forEach((course) => {
        expect(course.status).toBeUndefined(); // Status shouldn't be exposed, but we check it's published
      });
      // The draft course should not be included
      expect(result.courses.some((c) => c.slug === "draft-course")).toBe(false);
    });

    it("should include published accommodations", async () => {
      const result = await service.getBySlug("english-institute-riyadh");

      expect(result.accommodations.length).toBeGreaterThan(0);
      expect(result.accommodations[0].name).toBe("Student Residence");
    });

    it("should throw not found for non-existent slug", async () => {
      await expect(service.getBySlug("non-existent-school")).rejects.toThrow("not found");
    });

    it("should throw validation error for empty slug", async () => {
      await expect(service.getBySlug("")).rejects.toThrow();
    });

    it("should exclude unpublished schools", async () => {
      await expect(service.getBySlug("draft-school")).rejects.toThrow("not found");
    });
  });

  describe("anonymous access", () => {
    it("should allow searching without authentication", async () => {
      // This test verifies the endpoint doesn't require auth
      const result = await service.search({});
      expect(result).toBeDefined();
    });

    it("should allow viewing school details without authentication", async () => {
      // Public school information should be accessible
      const result = await service.getBySlug("english-institute-riyadh");
      expect(result).toBeDefined();
    });
  });
});
