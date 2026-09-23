/**
 * Seeds catalogue reference data for local development.
 *
 * Scope is deliberately limited to countries, cities, schools, courses,
 * accommodation and promotions. It does NOT create user accounts, because the
 * authentication provider is still an open decision (docs/DECISIONS.md D-0006)
 * and a seeded account with no real auth record would be misleading.
 *
 * Schools and prices below are INVENTED for development. They are not real
 * businesses and the figures are not real quotes.
 *
 * Idempotent: safe to run repeatedly.
 */
import { sql } from "drizzle-orm";

import {
  accommodations,
  cities,
  countries,
  courses,
  promotionCodes,
  schools,
} from "@/server/db/schema";
import { db } from "@/server/db/client";

const database = db();

const COUNTRIES = [
  {
    code: "gb",
    nameEn: "United Kingdom",
    nameAr: "المملكة المتحدة",
    slug: "united-kingdom",
  },
  { code: "ie", nameEn: "Ireland", nameAr: "أيرلندا", slug: "ireland" },
  { code: "ca", nameEn: "Canada", nameAr: "كندا", slug: "canada" },
  { code: "au", nameEn: "Australia", nameAr: "أستراليا", slug: "australia" },
  { code: "mt", nameEn: "Malta", nameAr: "مالطا", slug: "malta" },
  {
    code: "sa",
    nameEn: "Saudi Arabia",
    nameAr: "المملكة العربية السعودية",
    slug: "saudi-arabia",
  },
] as const;

const CITIES = [
  { countryCode: "gb", nameEn: "London", nameAr: "لندن", slug: "london" },
  {
    countryCode: "gb",
    nameEn: "Manchester",
    nameAr: "مانشستر",
    slug: "manchester",
  },
  {
    countryCode: "gb",
    nameEn: "Brighton",
    nameAr: "برايتون",
    slug: "brighton",
  },
  { countryCode: "ie", nameEn: "Dublin", nameAr: "دبلن", slug: "dublin" },
  { countryCode: "ca", nameEn: "Toronto", nameAr: "تورونتو", slug: "toronto" },
  { countryCode: "au", nameEn: "Sydney", nameAr: "سيدني", slug: "sydney" },
  { countryCode: "mt", nameEn: "Sliema", nameAr: "سليمة", slug: "sliema" },
  { countryCode: "sa", nameEn: "Riyadh", nameAr: "الرياض", slug: "riyadh" },
] as const;

/** Invented schools for development. Any resemblance to a real school is coincidental. */
const SCHOOLS = [
  {
    slug: "thames-language-institute",
    name: "Thames Language Institute",
    citySlug: "london",
    summary:
      "General and exam-focused English a short walk from the South Bank.",
    accreditations: ["British Council", "English UK"],
    yearFounded: 1998,
  },
  {
    slug: "northgate-english-academy",
    name: "Northgate English Academy",
    citySlug: "manchester",
    summary: "Small classes and a strong junior summer programme.",
    accreditations: ["British Council"],
    yearFounded: 2006,
  },
  {
    slug: "seacliff-school-of-english",
    name: "Seacliff School of English",
    citySlug: "brighton",
    summary: "Seaside campus with homestay placements across the city.",
    accreditations: ["English UK"],
    yearFounded: 2011,
  },
  {
    slug: "liffey-college-of-english",
    name: "Liffey College of English",
    citySlug: "dublin",
    summary: "Academic English pathways into Irish universities.",
    accreditations: ["ACELS"],
    yearFounded: 2003,
  },
  {
    slug: "maple-ridge-language-centre",
    name: "Maple Ridge Language Centre",
    citySlug: "toronto",
    summary: "Year-round general English with a co-op pathway option.",
    accreditations: ["Languages Canada"],
    yearFounded: 2009,
  },
  {
    slug: "harbourline-english-college",
    name: "Harbourline English College",
    citySlug: "sydney",
    summary: "IELTS preparation and university foundation support.",
    accreditations: ["NEAS"],
    yearFounded: 2014,
  },
] as const;

async function main() {
  console.warn("Seeding catalogue data...");

  await database
    .insert(countries)
    .values(COUNTRIES.map((c) => ({ ...c })))
    .onConflictDoNothing();

  const countryRows = await database.select().from(countries);
  const countryByCode = new Map(countryRows.map((c) => [c.code, c]));

  for (const city of CITIES) {
    if (!countryByCode.has(city.countryCode)) {
      throw new Error(`Seed error: unknown country ${city.countryCode}`);
    }
    await database
      .insert(cities)
      .values({ ...city })
      .onConflictDoNothing();
  }

  const cityRows = await database.select().from(cities);
  const cityBySlug = new Map(cityRows.map((c) => [c.slug, c]));

  for (const school of SCHOOLS) {
    const city = cityBySlug.get(school.citySlug);
    if (!city) throw new Error(`Seed error: unknown city ${school.citySlug}`);

    await database
      .insert(schools)
      .values({
        slug: school.slug,
        name: school.name,
        cityId: city.id,
        summary: school.summary,
        accreditations: [...school.accreditations],
        yearFounded: school.yearFounded,
        status: "published",
      })
      .onConflictDoNothing();
  }

  const schoolRows = await database.select().from(schools);
  const schoolBySlug = new Map(schoolRows.map((s) => [s.slug, s]));

  /** Currency follows the destination country. Amounts are in minor units. */
  const CURRENCY_BY_SCHOOL: Record<string, string> = {
    "thames-language-institute": "GBP",
    "northgate-english-academy": "GBP",
    "seacliff-school-of-english": "GBP",
    "liffey-college-of-english": "EUR",
    "maple-ridge-language-centre": "CAD",
    "harbourline-english-college": "AUD",
  };

  for (const [slug, school] of schoolBySlug) {
    const currency = CURRENCY_BY_SCHOOL[slug];
    if (!currency) continue;

    const catalogue = [
      {
        slug: "general-english",
        name: "General English",
        courseType: "general_english" as const,
        lessonsPerWeek: 20,
        minWeeks: 2,
        maxWeeks: 48,
        priceAmountMinor: 24_000,
      },
      {
        slug: "intensive-english",
        name: "Intensive English",
        courseType: "intensive_english" as const,
        lessonsPerWeek: 30,
        minWeeks: 2,
        maxWeeks: 36,
        priceAmountMinor: 33_500,
      },
      {
        slug: "ielts-preparation",
        name: "IELTS Preparation",
        courseType: "ielts_preparation" as const,
        lessonsPerWeek: 25,
        minWeeks: 4,
        maxWeeks: 12,
        priceAmountMinor: 31_000,
        minEnglishLevel: "B1" as const,
      },
    ];

    for (const course of catalogue) {
      await database
        .insert(courses)
        .values({
          ...course,
          schoolId: school.id,
          priceCurrency: currency,
          priceUnit: "per_week",
          enrolmentFeeMinor: 7_500,
          status: "published",
        })
        .onConflictDoNothing();
    }

    await database
      .insert(accommodations)
      .values([
        {
          schoolId: school.id,
          name: "Homestay, half board",
          accommodationType: "homestay",
          description: "A private room with a vetted local host family.",
          priceAmountMinor: 19_000,
          priceCurrency: currency,
          priceUnit: "per_week",
          status: "published",
        },
        {
          schoolId: school.id,
          name: "Student residence, single room",
          accommodationType: "student_residence",
          description: "Single room with a shared kitchen and study space.",
          priceAmountMinor: 26_000,
          priceCurrency: currency,
          priceUnit: "per_week",
          status: "published",
        },
      ])
      .onConflictDoNothing();
  }

  await database
    .insert(promotionCodes)
    .values([
      {
        code: "WELCOME10",
        description: "10% off the course fee for a first application.",
        discountType: "percentage",
        // Basis points: 1000 = 10%.
        discountValue: 1000,
        scope: "platform",
        maxRedemptions: 500,
      },
      {
        code: "FAMILY15",
        description: "15% off when two or more siblings enrol together.",
        discountType: "percentage",
        discountValue: 1500,
        scope: "platform",
        isFamilyDiscount: true,
        minSiblings: 2,
      },
      {
        code: "LONGSTAY12",
        description: "12% off courses of 12 weeks or longer.",
        discountType: "percentage",
        discountValue: 1200,
        scope: "platform",
        minDurationWeeks: 12,
      },
    ])
    .onConflictDoNothing();

  const [{ count: schoolCount }] = await database
    .select({ count: sql<number>`count(*)::int` })
    .from(schools);
  const [{ count: courseCount }] = await database
    .select({ count: sql<number>`count(*)::int` })
    .from(courses);

  console.warn(
    `Seed complete: ${schoolCount} schools, ${courseCount} courses.`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  });
