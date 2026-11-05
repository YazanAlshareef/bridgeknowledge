import type {
  AccommodationSummary,
  CourseSummary,
  SchoolDetailResult,
} from "@/server/services/school-search.types";

/** A published course; override only what a test is about. */
export function course(overrides: Partial<CourseSummary> = {}): CourseSummary {
  return {
    id: crypto.randomUUID(),
    slug: "course",
    name: "Course",
    courseType: "general_english",
    description: null,
    lessonsPerWeek: 15,
    minWeeks: 2,
    maxWeeks: 12,
    minAge: 16,
    maxAge: null,
    minEnglishLevel: null,
    priceAmountMinor: 20000,
    priceCurrency: "GBP",
    priceUnit: "per_week",
    enrolmentFeeMinor: 0,
    enrolmentFeePublished: true,
    priceBasis: null,
    priceNote: null,
    priceSourceUrl: null,
    priceCheckedOn: null,
    priceConfidence: null,
    hoursPerWeek: null,
    promo: null,
    priceTiers: [],
    intakes: [],
    intakeNote: null,
    requirements: {
      noteEn: null,
      noteAr: null,
      requiresPlacementTest: null,
      documents: [],
    },
    ...overrides,
  };
}

export function accommodation(
  overrides: Partial<AccommodationSummary> = {},
): AccommodationSummary {
  return {
    id: crypto.randomUUID(),
    name: "Homestay",
    accommodationType: "homestay",
    description: null,
    priceAmountMinor: 19000,
    priceCurrency: "GBP",
    priceUnit: "per_week",
    isFemaleOnly: false,
    isMaleOnly: false,
    priceBasis: null,
    priceNote: null,
    priceSourceUrl: null,
    priceCheckedOn: null,
    priceConfidence: null,
    ...overrides,
  };
}

/** A school with nothing in it: no courses, no photos, nothing derived. */
export const bareSchool: SchoolDetailResult = {
  id: "00000000-0000-0000-0000-000000000001",
  slug: "page-test-school",
  name: "Page Test School",
  description: null,
  websiteUrl: null,
  summaryAr: null,
  descriptionAr: null,
  sourceUrl: null,
  confidence: null,
  address: { text: null, mapUrl: null, latitude: null, longitude: null },
  contact: { email: null, phone: null, note: null },
  accreditationRecords: [],
  faqs: [],
  sources: [],
  city: {
    id: "00000000-0000-0000-0000-000000000002",
    nameEn: "Test City",
    nameAr: "مدينة الاختبار",
    slug: "test-city",
  },
  country: {
    code: "xa",
    nameEn: "Test Country",
    nameAr: "بلد الاختبار",
    slug: "test-country",
  },
  summary: null,
  partnerStatus: "public_information",
  checkedOn: null,
  accreditations: [],
  yearFounded: 2001,
  coverImageUrl: null,
  coverImageAlt: null,
  prices: [],
  courseTypes: [],
  lessonsPerWeek: null,
  minEntryLevel: null,
  ageRange: null,
  weeks: null,
  images: [],
  courses: [],
  accommodations: [],
};

/** A school with the given courses and the fields the service derives. */
export function schoolWith(
  courses: CourseSummary[],
  overrides: Partial<SchoolDetailResult> = {},
): SchoolDetailResult {
  return {
    ...bareSchool,
    courses,
    courseTypes: ["general_english"],
    lessonsPerWeek: { min: 15, max: 15 },
    minEntryLevel: null,
    ageRange: { min: 16, max: null },
    weeks: { min: 2, max: 12 },
    ...overrides,
  };
}
