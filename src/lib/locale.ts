/**
 * The two locales the product ships in. Arabic is a first-class locale, not a
 * translation layer bolted on later — components take it as a prop rather than
 * reading an ambient context, so the same component can be rendered in either
 * direction from a server component, a job or a future native bridge.
 */
export type Locale = "en" | "ar";

/** BCP 47 tag to hand to `Intl.*` for a given product locale. */
export function intlLocale(locale: Locale): string {
  return locale === "ar" ? "ar-SA" : "en-US";
}

/** Text direction for the locale. Used for the `dir` attribute. */
export function direction(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}
