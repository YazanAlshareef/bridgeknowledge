/**
 * The two locales the product ships in. Arabic is a first-class locale, not a
 * translation layer bolted on later — components take it as a prop rather than
 * reading an ambient context, so the same component can be rendered in either
 * direction from a server component, a job or a future native bridge.
 */
export type Locale = "en" | "ar";

/**
 * BCP 47 tag to hand to `Intl.*` for a given product locale.
 *
 * Arabic asks for the Gregorian calendar (`ca-gregory`) and Western digits
 * (`nu-latn`). Chromium formats plain ar-SA dates on the Hijri calendar, so
 * a message time read "18 ربيع الآخر" beside Gregorian course dates. Plain `ar-SA` formats prices
 * in Arabic-Indic digits (٢٤٠٫٠٠) while counts, years and every number the
 * copy writes by hand stay Western, so one card mixed two digit systems. Saudi
 * digital products overwhelmingly use Western digits; see D-0019.
 */
export function intlLocale(locale: Locale): string {
  return locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-US";
}

/** Text direction for the locale. Used for the `dir` attribute. */
export function direction(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}

/**
 * The `lang` of text a school wrote (names, summaries, descriptions): they are
 * written in English, so inside an Arabic page they carry `lang="en"` (with a
 * `<bdi>`, which keeps the punctuation with its own sentence) and a screen
 * reader switches voice. On an English page the attribute is left off: the
 * page's own `lang` already says it.
 */
export function schoolTextLang(locale: Locale | undefined): "en" | undefined {
  return locale === "ar" ? "en" : undefined;
}
