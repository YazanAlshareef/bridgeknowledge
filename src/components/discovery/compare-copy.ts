import type { Locale } from "@/lib/locale";

/**
 * The words on `/compare`, in both product locales. The fact labels that the
 * school card already has (lessons a week, course length, minimum level, ages,
 * course types) are not repeated here: the comparison reads them from
 * `DISCOVERY_COPY.card`, so a card and a comparison cannot name one fact two
 * ways. The remove button and its toasts are `DISCOVERY_COPY` too, because
 * removing here is the same act as un-saving a school anywhere else.
 *
 * Arabic is Gulf register, no em dashes. Strings new in W7a are listed in
 * `docs/TASKS.md` for the native read.
 */
export interface CompareCopy {
  title: string;
  metaDescription: string;
  lead: string;
  emptyTitle: string;
  empty: string;
  one: string;
  browse: string;
  /** Names the stack of cards that replaces the table on a phone. */
  cardsLabel: string;
  caption: string;
  criterion: string;
  tuition: string;
  accreditations: string;
  noneReported: string;
  location: string;
  notSpecified: string;
  noAgeLimit: string;
}

export const COMPARE_COPY = {
  en: {
    title: "Compare saved schools",
    metaDescription:
      "Your saved schools side by side, each with its own prices in its own currency. Prices are never added across currencies.",
    lead: "Each price is in the currency that school bills in and is never converted, so compare prices only where the currency matches.",
    emptyTitle: "No saved schools yet",
    empty: "Save at least two schools and they will appear here side by side.",
    one: "You have saved one school. Save another to compare them side by side.",
    browse: "Browse schools",
    cardsLabel: "Saved schools",
    caption: "Comparison of selected schools",
    criterion: "Criterion",
    tuition: "Starting tuition",
    accreditations: "Accreditations, reported by the school",
    noneReported: "None reported",
    location: "Location",
    notSpecified: "Not specified",
    noAgeLimit: "No age limit",
  },
  ar: {
    title: "قارن المعاهد اللي حفظتها",
    metaDescription:
      "معاهدك المحفوظة جنبًا إلى جنب، لكل معهد أسعاره وعملته. لا تُجمع الأسعار بين عملات مختلفة.",
    lead: "كل سعر معروض بعملة المعهد نفسه وما نحوّله، فقارن الأسعار بس لما تكون العملة نفسها.",
    emptyTitle: "ما حفظت أي معهد للحين",
    empty: "احفظ معهدين على الأقل، وبتلقاهم هنا جنب بعض.",
    one: "حفظت معهدًا واحدًا. احفظ معهدًا آخر لتقارن بينهما.",
    browse: "تصفح المعاهد",
    cardsLabel: "المعاهد المحفوظة",
    caption: "مقارنة بين المعاهد المحددة",
    criterion: "المعيار",
    tuition: "الرسوم تبدأ من",
    accreditations: "الاعتمادات حسب ما يذكره المعهد",
    noneReported: "لم تُذكر",
    location: "الموقع",
    notSpecified: "غير محدد",
    noAgeLimit: "ما فيه حد للعمر",
  },
} satisfies Record<Locale, CompareCopy>;

/** Every string the comparison page owns, flat, for the copy tests. */
export function collectCompareText(locale: Locale): string[] {
  return Object.values(COMPARE_COPY[locale]);
}
