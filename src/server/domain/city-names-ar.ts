/**
 * Arabic names for catalogue cities, by city slug.
 *
 * Why this exists: the catalogue file carries `nameAr: null` for every city,
 * and Production holds an Arabic name for only ten of the 29 cities in use.
 * On the Arabic site the other 19 therefore showed in Latin letters in the
 * destination menu, the filters and the school cards (checked on the live
 * site, 2026-12-14). A database value always wins; this map only fills a gap,
 * so nothing is overwritten and no data load is needed.
 *
 * Awaiting native Arabic review (docs/catalogue/ARABIC_REVIEW.md). Place names
 * only; no claim is made about any city.
 */
export const CITY_NAME_AR_FALLBACK: Readonly<Record<string, string>> = {
  adelaide: "أديلايد",
  austin: "أوستن",
  boulder: "بولدر",
  calgary: "كالغاري",
  canterbury: "كانتربري",
  christchurch: "كرايستشيرش",
  "gold-coast": "غولد كوست",
  halifax: "هاليفاكس",
  hamilton: "هاميلتون",
  lancaster: "لانكستر",
  liverpool: "ليفربول",
  "mount-maunganui": "ماونت ماونغانوي",
  ottawa: "أوتاوا",
  perth: "بيرث",
  philadelphia: "فيلادلفيا",
  rotorua: "روتوروا",
  southampton: "ساوثهامبتون",
  victoria: "فيكتوريا",
};

/** The stored Arabic name when there is one, else the reviewed fallback, else null. */
export function cityNameAr(
  slug: string,
  stored: string | null | undefined,
): string | null {
  const trimmed = stored?.trim();
  if (trimmed) return trimmed;
  return CITY_NAME_AR_FALLBACK[slug] ?? null;
}
