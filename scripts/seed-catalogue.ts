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
 * The same rule governs the images. Every seeded photograph is a generated
 * placeholder from `public/seed/`, and each one says "PLACEHOLDER — not a real
 * photograph of a real school" inside the artwork itself, so a screenshot that
 * escapes into a deck or a demo cannot be mistaken for a real campus. Do not
 * replace them with stock photography of real buildings: an invented school
 * illustrated with a real school's building is exactly the misrepresentation
 * docs/AI_HANDOFF.md forbids.
 *
 * Idempotent: safe to run repeatedly. Run it with `pnpm db:seed`.
 */
import { sql } from "drizzle-orm";

import {
  accommodations,
  cities,
  countries,
  courses,
  promotionCodes,
  schoolImages,
  schools,
} from "@/server/db/schema";
import type { Database } from "@/server/db/client";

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
    code: "us",
    nameEn: "United States",
    nameAr: "الولايات المتحدة",
    slug: "united-states",
  },
  {
    code: "nz",
    nameEn: "New Zealand",
    nameAr: "نيوزيلندا",
    slug: "new-zealand",
  },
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
  {
    countryCode: "gb",
    nameEn: "Edinburgh",
    nameAr: "إدنبرة",
    slug: "edinburgh",
  },
  { countryCode: "gb", nameEn: "Oxford", nameAr: "أكسفورد", slug: "oxford" },
  { countryCode: "ie", nameEn: "Dublin", nameAr: "دبلن", slug: "dublin" },
  { countryCode: "ie", nameEn: "Cork", nameAr: "كورك", slug: "cork" },
  { countryCode: "ie", nameEn: "Galway", nameAr: "غالواي", slug: "galway" },
  { countryCode: "ca", nameEn: "Toronto", nameAr: "تورونتو", slug: "toronto" },
  {
    countryCode: "ca",
    nameEn: "Vancouver",
    nameAr: "فانكوفر",
    slug: "vancouver",
  },
  {
    countryCode: "ca",
    nameEn: "Montreal",
    nameAr: "مونتريال",
    slug: "montreal",
  },
  { countryCode: "au", nameEn: "Sydney", nameAr: "سيدني", slug: "sydney" },
  {
    countryCode: "au",
    nameEn: "Melbourne",
    nameAr: "ملبورن",
    slug: "melbourne",
  },
  {
    countryCode: "au",
    nameEn: "Brisbane",
    nameAr: "بريزبن",
    slug: "brisbane",
  },
  { countryCode: "mt", nameEn: "Sliema", nameAr: "سليمة", slug: "sliema" },
  {
    countryCode: "mt",
    nameEn: "St Julian's",
    nameAr: "سان جوليان",
    slug: "st-julians",
  },
  { countryCode: "us", nameEn: "Boston", nameAr: "بوسطن", slug: "boston" },
  {
    countryCode: "us",
    nameEn: "San Diego",
    nameAr: "سان دييغو",
    slug: "san-diego",
  },
  {
    countryCode: "us",
    nameEn: "New York",
    nameAr: "نيويورك",
    slug: "new-york",
  },
  {
    countryCode: "nz",
    nameEn: "Auckland",
    nameAr: "أوكلاند",
    slug: "auckland",
  },
  { countryCode: "sa", nameEn: "Riyadh", nameAr: "الرياض", slug: "riyadh" },
] as const;

/**
 * Invented schools for development. None of these is a real business.
 *
 * The names are deliberately constructed from geography and ordinary English
 * words rather than adapted from real language-school brands: an invented
 * record under a real school's name is a statement about that school, which
 * docs/SECURITY.md forbids.
 *
 * `priceFactor` scales the shared course catalogue below. Without it every
 * school priced identically, which made "sort by price" a control that
 * visibly did nothing and hid the bugs a price sort can have.
 */
const SCHOOLS = [
  {
    slug: "thames-language-institute",
    name: "Thames Language Institute",
    citySlug: "london",
    summary:
      "General and exam-focused English a short walk from the South Bank.",
    accreditations: ["British Council", "English UK"],
    yearFounded: 1998,
    currency: "GBP",
    priceFactor: 1.35,
  },
  {
    slug: "northgate-english-academy",
    name: "Northgate English Academy",
    citySlug: "manchester",
    summary: "Small classes and a strong junior summer programme.",
    accreditations: ["British Council"],
    yearFounded: 2006,
    currency: "GBP",
    priceFactor: 0.92,
  },
  {
    slug: "seacliff-school-of-english",
    name: "Seacliff School of English",
    citySlug: "brighton",
    summary: "Seaside campus with homestay placements across the city.",
    accreditations: ["English UK"],
    yearFounded: 2011,
    currency: "GBP",
    priceFactor: 1.04,
  },
  {
    slug: "castlerock-english-school",
    name: "Castlerock English School",
    citySlug: "edinburgh",
    summary: "Year-round general English with weekend highland excursions.",
    accreditations: ["British Council"],
    yearFounded: 1994,
    currency: "GBP",
    priceFactor: 1.12,
  },
  {
    slug: "meadowbridge-study-centre",
    name: "Meadowbridge Study Centre",
    citySlug: "oxford",
    summary: "Academic English and university application support.",
    accreditations: ["British Council", "English UK"],
    yearFounded: 1987,
    currency: "GBP",
    priceFactor: 1.48,
  },
  {
    slug: "liffey-college-of-english",
    name: "Liffey College of English",
    citySlug: "dublin",
    summary: "Academic English pathways into Irish universities.",
    accreditations: ["ACELS"],
    yearFounded: 2003,
    currency: "EUR",
    priceFactor: 1.06,
  },
  {
    slug: "harbour-lane-language-school",
    name: "Harbour Lane Language School",
    citySlug: "cork",
    summary: "Small school with a conversation-led general English course.",
    accreditations: ["ACELS"],
    yearFounded: 2012,
    currency: "EUR",
    priceFactor: 0.88,
  },
  {
    slug: "westwater-english-institute",
    name: "Westwater English Institute",
    citySlug: "galway",
    summary: "General English with an optional Irish culture programme.",
    accreditations: ["ACELS"],
    yearFounded: 2008,
    currency: "EUR",
    priceFactor: 0.95,
  },
  {
    slug: "maple-ridge-language-centre",
    name: "Maple Ridge Language Centre",
    citySlug: "toronto",
    summary: "Year-round general English with a co-op pathway option.",
    accreditations: ["Languages Canada"],
    yearFounded: 2009,
    currency: "CAD",
    priceFactor: 1.0,
  },
  {
    slug: "pacific-gate-english-college",
    name: "Pacific Gate English College",
    citySlug: "vancouver",
    summary: "Exam preparation and university transfer pathways.",
    accreditations: ["Languages Canada"],
    yearFounded: 2001,
    currency: "CAD",
    priceFactor: 1.18,
  },
  {
    slug: "riverbend-language-academy",
    name: "Riverbend Language Academy",
    citySlug: "montreal",
    summary: "Bilingual city campus with English and French streams.",
    accreditations: ["Languages Canada"],
    yearFounded: 2015,
    currency: "CAD",
    priceFactor: 0.9,
  },
  {
    slug: "harbourline-english-college",
    name: "Harbourline English College",
    citySlug: "sydney",
    summary: "IELTS preparation and university foundation support.",
    accreditations: ["NEAS"],
    yearFounded: 2014,
    currency: "AUD",
    priceFactor: 1.0,
  },
  {
    slug: "southbank-english-institute",
    name: "Southbank English Institute",
    citySlug: "melbourne",
    summary: "Academic English with pathways into Victorian universities.",
    accreditations: ["NEAS"],
    yearFounded: 2005,
    currency: "AUD",
    priceFactor: 1.15,
  },
  {
    slug: "sunport-language-school",
    name: "Sunport Language School",
    citySlug: "brisbane",
    summary: "General English with a work-and-study information service.",
    accreditations: ["NEAS"],
    yearFounded: 2017,
    currency: "AUD",
    priceFactor: 0.86,
  },
  {
    slug: "bayfront-school-of-english",
    name: "Bayfront School of English",
    citySlug: "sliema",
    summary: "Mediterranean campus with year-round general English.",
    accreditations: ["ELT Council Malta"],
    yearFounded: 2010,
    currency: "EUR",
    priceFactor: 0.72,
  },
  {
    slug: "stonebay-english-centre",
    name: "Stonebay English Centre",
    citySlug: "st-julians",
    summary: "Intensive courses and junior summer camps by the sea.",
    accreditations: ["ELT Council Malta"],
    yearFounded: 2013,
    currency: "EUR",
    priceFactor: 0.68,
  },
  {
    slug: "charles-river-english-academy",
    name: "Charles River English Academy",
    citySlug: "boston",
    summary: "TOEFL preparation and undergraduate pathway advising.",
    accreditations: ["ACCET"],
    yearFounded: 1996,
    currency: "USD",
    priceFactor: 1.42,
  },
  {
    slug: "sunset-coast-language-institute",
    name: "Sunset Coast Language Institute",
    citySlug: "san-diego",
    summary: "General and conversational English with a surf programme.",
    accreditations: ["ACCET"],
    yearFounded: 2004,
    currency: "USD",
    priceFactor: 1.22,
  },
  {
    slug: "midtown-english-college",
    name: "Midtown English College",
    citySlug: "new-york",
    summary: "Business English and intensive courses in central Manhattan.",
    accreditations: ["ACCET"],
    yearFounded: 1999,
    currency: "USD",
    priceFactor: 1.55,
  },
  {
    slug: "kauri-park-english-school",
    name: "Kauri Park English School",
    citySlug: "auckland",
    summary: "General English with an outdoor activities programme.",
    accreditations: ["NZQA Category 1"],
    yearFounded: 2007,
    currency: "NZD",
    priceFactor: 0.98,
  },
] as const;

/**
 * Placeholder artwork, served from `public/seed/`. Local files rather than a
 * remote placeholder service: seeding must work with no network, and a seeded
 * row must never depend on a third party still being up.
 */
const PLACEHOLDER = {
  campus: "/seed/placeholder-campus.svg",
  classroom: "/seed/placeholder-classroom.svg",
  residence: "/seed/placeholder-residence.svg",
  city: "/seed/placeholder-city.svg",
} as const;

/**
 * Alt text for seeded images.
 *
 * It names the placeholder rather than describing a building, because there is
 * no building — describing scenery that does not exist would put a fiction in
 * the one place a screen reader user has to trust.
 */
function galleryFor(schoolName: string) {
  return [
    {
      url: PLACEHOLDER.campus,
      alt: `Placeholder image standing in for a photograph of ${schoolName}. No real photograph is on file.`,
      caption: "Campus",
      position: 0,
    },
    {
      url: PLACEHOLDER.classroom,
      alt: `Placeholder image standing in for a classroom photograph at ${schoolName}.`,
      caption: "Classroom",
      position: 1,
    },
    {
      url: PLACEHOLDER.residence,
      alt: `Placeholder image standing in for a student accommodation photograph at ${schoolName}.`,
      caption: "Student accommodation",
      position: 2,
    },
    {
      url: PLACEHOLDER.city,
      alt: `Placeholder image standing in for a photograph of the area around ${schoolName}.`,
      caption: "Around the school",
      position: 3,
    },
  ];
}

/**
 * Load the demo catalogue into `database`. Idempotent: every insert is
 * `onConflictDoNothing`, so running it twice changes nothing.
 *
 * Used by `pnpm db:seed` (scripts/seed.ts) and by the production build step
 * (scripts/prepare-database.ts), which calls it only on an empty catalogue.
 */
export async function seedCatalogue(database: Database): Promise<void> {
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
        coverImageUrl: PLACEHOLDER.campus,
        coverImageAlt: `Placeholder image standing in for a photograph of ${school.name}. No real photograph is on file.`,
        status: "published",
      })
      .onConflictDoNothing();
  }

  const schoolRows = await database.select().from(schools);
  const schoolBySlug = new Map(schoolRows.map((s) => [s.slug, s]));
  const schoolMetaBySlug = new Map<string, (typeof SCHOOLS)[number]>(
    SCHOOLS.map((s) => [s.slug, s]),
  );

  /**
   * Base prices for the shared course/accommodation catalogue, scaled per
   * school by `priceFactor`. Every currency here is 2-decimal (100 minor
   * units), so no per-currency exponent handling is needed — see
   * docs/DESIGN_SYSTEM.md for the 3-decimal currencies (KWD/BHD/OMR) this
   * seed does not use.
   */
  function scaled(baseMinor: number, factor: number): number {
    return Math.round((baseMinor * factor) / 100) * 100;
  }

  for (const [slug, school] of schoolBySlug) {
    const meta = schoolMetaBySlug.get(slug);
    if (!meta) continue;
    const { currency, priceFactor } = meta;

    const catalogue = [
      {
        slug: "general-english",
        name: "General English",
        courseType: "general_english" as const,
        lessonsPerWeek: 20,
        minWeeks: 2,
        maxWeeks: 48,
        priceAmountMinor: scaled(24_000, priceFactor),
      },
      {
        slug: "intensive-english",
        name: "Intensive English",
        courseType: "intensive_english" as const,
        lessonsPerWeek: 30,
        minWeeks: 2,
        maxWeeks: 36,
        priceAmountMinor: scaled(33_500, priceFactor),
      },
      {
        slug: "ielts-preparation",
        name: "IELTS Preparation",
        courseType: "ielts_preparation" as const,
        lessonsPerWeek: 25,
        minWeeks: 4,
        maxWeeks: 12,
        priceAmountMinor: scaled(31_000, priceFactor),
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
          enrolmentFeeMinor: scaled(7_500, priceFactor),
          status: "published",
        })
        .onConflictDoNothing();
    }

    await database
      .insert(schoolImages)
      .values(
        galleryFor(school.name).map((image) => ({
          ...image,
          schoolId: school.id,
        })),
      )
      // Unique on (school_id, url), so re-running adds nothing.
      .onConflictDoNothing();

    await database
      .insert(accommodations)
      .values([
        {
          schoolId: school.id,
          name: "Homestay, half board",
          accommodationType: "homestay",
          description: "A private room with a vetted local host family.",
          priceAmountMinor: scaled(19_000, priceFactor),
          priceCurrency: currency,
          priceUnit: "per_week",
          status: "published",
        },
        {
          schoolId: school.id,
          name: "Student residence, single room",
          accommodationType: "student_residence",
          description: "Single room with a shared kitchen and study space.",
          priceAmountMinor: scaled(26_000, priceFactor),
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
  const [{ count: imageCount }] = await database
    .select({ count: sql<number>`count(*)::int` })
    .from(schoolImages);

  console.warn(
    `Seed complete: ${schoolCount} schools, ${courseCount} courses, ${imageCount} placeholder images.`,
  );
}
