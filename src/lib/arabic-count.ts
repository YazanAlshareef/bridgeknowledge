/**
 * The noun forms an Arabic count needs. Arabic does not have one plural:
 *
 * - `one`: the whole phrase for 1 ("معهد واحد"), because Arabic puts the
 *   number after the noun and rarely writes "1 معهد".
 * - `two`: the dual, again a whole phrase ("معهدان"); the number is implied.
 * - `few`: the plural, for 3 to 10 ("معاهد").
 * - `many`: the accusative singular, for 11 to 99 ("معهدًا").
 * - `singular`: the plain singular, for 0 and round hundreds ("100 معهد").
 */
export type ArabicCountForms = {
  one: string;
  two: string;
  /**
   * The dual in the oblique case (accusative or genitive), for after a
   * preposition or as an object: "لمدة أسبوعين", "إلى أسبوعين", "اكتب أسبوعين".
   * Without it the nominative `two` is used there, which is wrong Arabic.
   */
  twoOblique?: string;
  few: string;
  many: string;
  singular: string;
};

/**
 * "3 معاهد", "11 معهدًا", "معهدان": a count with the noun form Arabic grammar
 * requires. Hand-writing `${n} معهد` reads as broken Arabic for most n, which
 * is why every count in the product copy goes through here.
 *
 * `oblique` is for a count that follows a preposition or is an object: only
 * the dual differs ("أسبوعان" becomes "أسبوعين"); every other count has one
 * form for all cases.
 */
export function arabicCount(
  n: number,
  forms: ArabicCountForms,
  options?: { oblique?: boolean },
): string {
  if (n === 1) return forms.one;
  if (n === 2) {
    return options?.oblique ? (forms.twoOblique ?? forms.two) : forms.two;
  }
  // Past 100 only the last two digits decide: 103 takes the plural like 3,
  // 111 the accusative like 11, and 100–102 the plain singular.
  const lastTwo = n % 100;
  if (lastTwo >= 3 && lastTwo <= 10) return `${n} ${forms.few}`;
  if (lastTwo >= 11) return `${n} ${forms.many}`;
  return `${n} ${forms.singular}`;
}

/** Noun forms for the things the product counts, so each is written once. */
export const ARABIC_NOUNS = {
  school: {
    one: "معهد واحد",
    two: "معهدان",
    twoOblique: "معهدين",
    few: "معاهد",
    many: "معهدًا",
    singular: "معهد",
  },
  application: {
    one: "طلب واحد",
    two: "طلبان",
    twoOblique: "طلبين",
    few: "طلبات",
    many: "طلبًا",
    singular: "طلب",
  },
  newMessage: {
    one: "رسالة جديدة",
    two: "رسالتان جديدتان",
    twoOblique: "رسالتين جديدتين",
    few: "رسائل جديدة",
    many: "رسالة جديدة",
    singular: "رسالة جديدة",
  },
  week: {
    one: "أسبوع واحد",
    two: "أسبوعان",
    twoOblique: "أسبوعين",
    few: "أسابيع",
    many: "أسبوعًا",
    singular: "أسبوع",
  },
  course: {
    one: "دورة واحدة",
    two: "دورتان",
    twoOblique: "دورتين",
    few: "دورات",
    many: "دورة",
    singular: "دورة",
  },
} satisfies Record<string, ArabicCountForms>;
