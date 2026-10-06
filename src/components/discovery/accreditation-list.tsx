import { intlLocale, type Locale } from "@/lib/locale";

/**
 * "A, B and C" in the page's language, with each name its own `<bdi>`: the
 * school writes its accreditations in English, and an isolate keeps their
 * punctuation put inside an Arabic line.
 */
export function accreditationList(accreditations: string[], locale: Locale) {
  const formatter = new Intl.ListFormat(intlLocale(locale), {
    style: "short",
    type: "unit",
  });
  let index = 0;
  return formatter.formatToParts(accreditations).map((part, position) =>
    part.type === "element" ? (
      // Each name stays whole when the line wraps: a phone broke "English UK"
      // into "English" over "UK".
      <bdi key={position} className="inline-block">
        {accreditations[index++]}
      </bdi>
    ) : (
      <span key={position}>{part.value}</span>
    ),
  );
}
