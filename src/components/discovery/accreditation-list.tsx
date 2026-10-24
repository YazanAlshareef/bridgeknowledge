import { intlLocale, schoolTextLang, type Locale } from "@/lib/locale";

/**
 * "A, B and C" in the page's language, with each name its own `<bdi>`: the
 * school writes its accreditations in English, and an isolate keeps their
 * punctuation put inside an Arabic line.
 *
 * Each name travels with the punctuation that follows it ("English UK,") in an
 * `inline-block max-w-full` group (shrink-wrapped, so a name too long for the
 * line still wraps inside it rather than overflowing; `white-space: nowrap`
 * did overflow a phone), so a line can break after the comma but never before it: a
 * list that wrapped used to start its next line with ", Languages Canada" (or a
 * stray "،" in Arabic). Whatever spacing or word comes after the punctuation
 * ("and") stays breakable text between the groups.
 */
export function accreditationList(accreditations: string[], locale: Locale) {
  const formatter = new Intl.ListFormat(intlLocale(locale), {
    style: "short",
    type: "unit",
  });
  const parts = formatter.formatToParts(accreditations);
  let index = 0;
  return parts.map((part, position) => {
    if (part.type === "element") {
      // Each name stays whole when the line wraps: a phone broke "English UK"
      // into "English" over "UK".
      const name = (
        <bdi className="inline-block" lang={schoolTextLang(locale)}>
          {accreditations[index++]}
        </bdi>
      );
      const next = parts[position + 1];
      const punctuation =
        next?.type === "literal" ? (next.value.match(/^\S*/)?.[0] ?? "") : "";
      return punctuation ? (
        <span key={position} className="inline-block max-w-full">
          {name}
          {punctuation}
        </span>
      ) : (
        <span key={position}>{name}</span>
      );
    }
    // The literal after a name: its leading punctuation went with the name.
    const previous = parts[position - 1];
    const raw =
      previous?.type === "element"
        ? part.value.slice(part.value.match(/^\S*/)?.[0].length ?? 0)
        : part.value;
    // Arabic writes «و» onto the word after it, which is right before an Arabic
    // word and wrong before a Latin name: «UKو British» reads as one word. A
    // space after it is correct before either.
    const rest = locale === "ar" ? raw.replace(/و$/, "و ") : raw;
    return rest ? <span key={position}>{rest}</span> : null;
  });
}
