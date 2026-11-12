import { intlLocale, type Locale } from "@/lib/locale";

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
  if (locale === "ar") {
    // Arabic: names separated by "،" only, no "و". A conjunction written
    // against an English name lands beside its closing bracket under bidi
    // ("(member list)و"), whichever way it is wrapped (Q2).
    return accreditations.map((name, position) => (
      <span key={position} className="inline-block max-w-full">
        <bdi>{name}</bdi>
        {position < accreditations.length - 1 ? "،" : ""}
        {position < accreditations.length - 1 ? " " : ""}
      </span>
    ));
  }
  const formatter = new Intl.ListFormat(intlLocale(locale), {
    style: "short",
    type: "unit",
  });
  const parts = formatter.formatToParts(accreditations);
  let index = 0;
  // A conjunction written against the next name ("و" in Arabic) travels with
  // it: otherwise a line can end on the bare "و" ("...(member list)و").
  let carry = "";
  return parts.map((part, position) => {
    if (part.type === "element") {
      const lead = carry;
      carry = "";
      // One shrink-wrapped group per name: the carried conjunction, the
      // isolated name and the punctuation after it. The group is a single
      // break unit, so a phone never splits "English UK" and a comma never
      // wraps alone onto a line of its own (the name is plain inline inside
      // the group: an inline-block name was its own break opportunity).
      const next = parts[position + 1];
      const punctuation =
        next?.type === "literal" ? (next.value.match(/^\S*/)?.[0] ?? "") : "";
      return (
        <span key={position} className="inline-block max-w-full">
          {lead}
          <bdi>{accreditations[index++]}</bdi>
          {punctuation}
        </span>
      );
    }
    // The literal after a name: its leading punctuation went with the name.
    const previous = parts[position - 1];
    const rest =
      previous?.type === "element"
        ? part.value.slice(part.value.match(/^\S*/)?.[0].length ?? 0)
        : part.value;
    const glued = rest.match(/^([\s\S]*\s)?(\S+)$/);
    const spaced = glued ? (glued[1] ?? "") : rest;
    if (glued && parts[position + 1]?.type === "element") carry = glued[2]!;
    else if (glued) return <span key={position}>{rest}</span>;
    return spaced ? <span key={position}>{spaced}</span> : null;
  });
}
