import type {
  AccommodationType,
  CourseType,
  PriceUnit,
} from "@/server/domain/enums";

/**
 * Human-readable labels for the catalogue enums.
 *
 * Keyed by the real union type (`Record<CourseType, ...>`, not
 * `Record<string, ...>`), so adding a value to `COURSE_TYPES` without adding
 * it here fails `pnpm typecheck` instead of quietly rendering nothing on a
 * school page. The lookup functions below still take a plain `string`,
 * because `SchoolSearchResult`/`SchoolDetailResult` type these fields loosely
 * at the API boundary — but the table itself stays exhaustive against the
 * domain type.
 *
 * The alternative — printing the raw enum value, e.g.
 * `english_for_academic_purposes` — is what the first pass of these
 * components did, and it is not a label so much as a database column
 * leaking into the UI.
 */
const COURSE_TYPE_LABELS: Record<CourseType, { en: string; ar: string }> = {
  general_english: { en: "General English", ar: "لغة إنجليزية عامة" },
  intensive_english: { en: "Intensive English", ar: "لغة إنجليزية مكثفة" },
  business_english: { en: "Business English", ar: "لغة إنجليزية للأعمال" },
  english_for_academic_purposes: {
    en: "English for Academic Purposes",
    ar: "لغة إنجليزية لأغراض أكاديمية",
  },
  ielts_preparation: { en: "IELTS Preparation", ar: "تحضير آيلتس" },
  toefl_preparation: { en: "TOEFL Preparation", ar: "تحضير توفل" },
  junior_programme: { en: "Junior Programme", ar: "برنامج للناشئين" },
  private_tuition: { en: "Private Tuition", ar: "دروس خصوصية" },
};

const ACCOMMODATION_TYPE_LABELS: Record<
  AccommodationType,
  { en: string; ar: string }
> = {
  homestay: { en: "Homestay", ar: "إقامة مع عائلة" },
  student_residence: { en: "Student Residence", ar: "سكن طلابي" },
  shared_apartment: { en: "Shared Apartment", ar: "شقة مشتركة" },
  private_apartment: { en: "Private Apartment", ar: "شقة خاصة" },
  hotel: { en: "Hotel", ar: "فندق" },
};

/**
 * `PRICE_UNITS` is `per_week | per_course | per_night` — there is no
 * `per_month`. An earlier draft of these components checked for one anyway,
 * which is a harmless no-op today only because nothing produces that value;
 * it would have silently fallen through to the raw enum string the moment
 * anything did.
 */
const PRICE_UNIT_LABELS: Record<PriceUnit, { en: string; ar: string }> = {
  per_week: { en: "per week", ar: "لكل أسبوع" },
  per_course: { en: "per course", ar: "لكل دورة" },
  per_night: { en: "per night", ar: "لكل ليلة" },
};

/**
 * Labels a catalogue enum value for display, falling back to the raw value
 * for anything unrecognised (a stale row from before an enum change, say)
 * rather than throwing — a school page should degrade, not 500, on that.
 */
function label(
  table: Record<string, { en: string; ar: string }>,
  value: string,
  isAr: boolean,
): string {
  const entry = table[value];
  if (!entry) return value;
  return isAr ? entry.ar : entry.en;
}

export function courseTypeLabel(value: string, isAr: boolean): string {
  return label(COURSE_TYPE_LABELS, value, isAr);
}

export function accommodationTypeLabel(value: string, isAr: boolean): string {
  return label(ACCOMMODATION_TYPE_LABELS, value, isAr);
}

export function priceUnitLabel(value: string, isAr: boolean): string {
  return label(PRICE_UNIT_LABELS, value, isAr);
}
