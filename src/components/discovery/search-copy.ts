import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import { intlLocale, type Locale } from "@/lib/locale";

import { priceBounds, type FieldErrorKey } from "./search-filters";

/**
 * Every string on the /schools discovery page, in both languages. Gulf
 * register in Arabic; معهد / معاهد for "school", محفوظة for "saved". No em
 * dashes in Arabic. Functions take what they interpolate so an Arabic noun
 * can agree with its number.
 */

export interface DiscoveryCopy {
  page: {
    title: string;
    description: string;
    lead: string;
    invalidTitle: string;
    fieldErrorsTitle: string;
    newSearch: string;
  };
  panel: {
    title: string;
    name: string;
    country: string;
    anyCountry: string;
    city: string;
    anyCity: string;
    courseType: string;
    anyCourseType: string;
    level: string;
    anyLevel: string;
    levelHint: string;
    currency: string;
    anyCurrency: string;
    currencyHint: string;
    priceLegend: string;
    priceHint: string;
    priceDisabledHint: string;
    durationLegend: string;
    weeksSuffix: string;
    apply: string;
    reset: string;
    showResults: string;
    filtersButton: (count: number) => string;
  };
  sortOptions: {
    name: string;
    price_asc: string;
    price_desc: string;
    /** Added in brackets to a price option that cannot be chosen yet. */
    needsCurrency: string;
  };
  errors: Record<Exclude<FieldErrorKey, "priceInvalid">, string> & {
    /** `max` is the largest amount in the currency, `decimals` its places. */
    priceInvalid: (max: string, decimals: number) => string;
  };
  chips: {
    label: string;
    clearAll: string;
    name: (value: string) => string;
    level: (value: string) => string;
    currency: (value: string) => string;
  };
  results: {
    /** The results column's landmark name (the list inside has its own). */
    region: string;
    label: string;
    count: (total: number) => string;
    range: (from: number, to: number) => string;
    sortLabel: string;
    sortApply: string;
    /** Under the sort control while no currency is chosen: why the price orders are off. */
    sortNeedsCurrencyHint: string;
    priceSortNote: (currency: string) => string;
  };
  card: {
    from: string;
    courseTypes: string;
    lessons: string;
    lessonsRange: (min: number, max: number) => string;
    length: string;
    entryLevel: string;
    allLevels: string;
    ages: string;
    reported: string;
    established: (year: number) => string;
    moreTypes: (count: number) => string;
    illustration: string;
    ageRange: (min: number | null, max: number | null) => string;
    weeks: (min: number, max: number | null) => string;
    save: (name: string) => string;
    saved: (name: string) => string;
    signInToSave: (name: string) => string;
    /** The cue that appears on a hovered or focused card. */
    view: string;
  };
  save: {
    saveLabel: string;
    /** The labelled button once the school is saved. */
    savedLabel: string;
    savedToast: string;
    removedToast: string;
    /** When removing also removed a course saved from the school's page. */
    removedWithCoursesToast: string;
    failedToast: string;
  };
  empty: {
    title: string;
    description: string;
    reset: string;
    suggestions: string;
    /** The text before and after the (isolated) filter label. */
    suggestion: (count: number) => readonly [string, string];
    noCatalogueTitle: string;
    noCatalogueDescription: string;
    /** A way to a person-sized answer when filters find nothing. */
    advisor: string;
  };
  levelNames: Record<string, string>;
}

const EN: DiscoveryCopy = {
  page: {
    title: "Find a school",
    description:
      "Search English language schools by destination, city, course type and price.",
    lead: "Every school below is listed with the accreditations it reports and the prices it publishes. Accreditations are reported by the school; we do not verify them.",
    invalidTitle: "That search could not be run",
    fieldErrorsTitle: "Check your filters",
    newSearch: "Clear filters",
  },
  panel: {
    title: "Filters",
    name: "School name",
    country: "Destination country",
    anyCountry: "Any country",
    city: "City",
    anyCity: "Any city",
    courseType: "Course type",
    anyCourseType: "Any",
    level: "Your English level",
    anyLevel: "Any level",
    levelHint: "Shows schools with a course you can join at this level.",
    currency: "Currency",
    anyCurrency: "Choose a currency",
    currencyHint:
      "Shows schools that bill in it. Needed for a price range or a price sort.",
    priceLegend: "Price per week",
    priceHint: "In the currency above.",
    priceDisabledHint: "Choose a currency to set a price.",
    durationLegend: "Course length",
    weeksSuffix: "wks",
    apply: "Apply filters",
    reset: "Clear filters",
    showResults: "Show results",
    filtersButton: (count) => (count > 0 ? `Filters (${count})` : "Filters"),
  },
  sortOptions: {
    name: "Name, A to Z",
    price_asc: "Price, low to high",
    price_desc: "Price, high to low",
    needsCurrency: "choose a currency first",
  },
  errors: {
    priceNeedsCurrency: "Choose a currency to filter by price.",
    priceInvalid: (max, decimals) =>
      decimals === 0
        ? `Enter a whole number between 1 and ${max}.`
        : `Enter an amount between 1 and ${max}, with at most ${decimals} decimal ${decimals === 1 ? "place" : "places"}.`,
    priceRange: "The minimum price is more than the maximum.",
    durationInvalid: "Enter whole weeks, from 1 to 520.",
    durationRange: "The shortest length is more than the longest.",
    sortNeedsCurrency: "Choose a currency to sort by price.",
    sortInvalid:
      "That sort order is not one we offer. Choose one above the results.",
    levelInvalid: "That English level is not one we offer. Choose A1 to C2.",
    courseTypeInvalid:
      "That course type is not one we offer. Choose one from the list.",
    currencyInvalid: "A currency is three letters, such as GBP.",
  },
  chips: {
    label: "Applied filters",
    clearAll: "Clear filters",
    name: (value) => `Name: ${value}`,
    level: (value) => `Level ${value}`,
    currency: (value) => `Currency: ${value}`,
  },
  results: {
    region: "Search results",
    label: "School results",
    count: (total) => `${total} ${total === 1 ? "school" : "schools"}`,
    range: (from, to) =>
      from === to ? `Showing ${from}` : `Showing ${from}–${to}`,
    sortLabel: "Sort by",
    sortApply: "Sort",
    sortNeedsCurrencyHint:
      "Price sorting needs a currency. Choose one in Filters.",
    priceSortNote: (currency) =>
      `Sorted by price in ${currency}, showing only schools that price in ${currency}. Amounts are never converted between currencies.`,
  },
  card: {
    from: "From",
    courseTypes: "Course types",
    lessons: "Lessons a week",
    lessonsRange: (min, max) => (min === max ? String(min) : `${min}–${max}`),
    length: "Course length",
    entryLevel: "Minimum level",
    allLevels: "All levels",
    ages: "Ages",
    reported: "Reported by the school:",
    established: (year) => `Est. ${year}`,
    moreTypes: (count) => `+${count} more`,
    illustration: "Illustration",
    ageRange: (min, max) =>
      min !== null && max !== null
        ? `${min}–${max}`
        : min !== null
          ? `${min}+`
          : `Up to ${max}`,
    weeks: (min, max) =>
      max === null
        ? `${min}+ weeks`
        : min === max
          ? `${min} ${min === 1 ? "week" : "weeks"}`
          : `${min}–${max} weeks`,
    save: (name) => `Save ${name}`,
    saved: (name) => `Remove ${name} from saved schools`,
    signInToSave: (name) => `Sign in to save ${name}`,
    view: "View school",
  },
  save: {
    saveLabel: "Save school",
    savedLabel: "Saved",
    savedToast: "School saved",
    removedToast: "Removed from saved schools",
    removedWithCoursesToast:
      "Removed from saved schools, with the courses you saved there",
    failedToast: "That did not work. Your saved schools were not changed.",
  },
  empty: {
    title: "No schools match these filters",
    description:
      "Try removing a filter, or reset them all to see every school.",
    reset: "Clear filters",
    suggestions: "Or loosen one filter",
    suggestion: (count) => [
      "Remove “",
      `” to see ${count} ${count === 1 ? "school" : "schools"}`,
    ],
    noCatalogueTitle: "No schools are listed yet",
    noCatalogueDescription: "Check back soon. Nothing is hidden by a filter.",
    advisor: "Not sure what to change? Ask the advisor",
  },
  levelNames: {
    A1: "Beginner",
    A2: "Elementary",
    B1: "Intermediate",
    B2: "Upper intermediate",
    C1: "Advanced",
    C2: "Proficient",
  },
};

const AR: DiscoveryCopy = {
  page: {
    title: "ابحث عن معهد",
    description:
      "ابحث عن معاهد اللغة الإنجليزية حسب الوجهة والمدينة ونوع الدورة والسعر.",
    lead: "كل معهد هنا معروض مع الاعتمادات والأسعار اللي ينشرها. الاعتمادات يذكرها المعهد نفسه، ونحن ما نتحقق منها.",
    invalidTitle: "ما قدرنا ننفذ هذا البحث",
    fieldErrorsTitle: "راجع الفلاتر",
    newSearch: "مسح الفلاتر",
  },
  panel: {
    title: "الفلاتر",
    name: "اسم المعهد",
    country: "بلد الدراسة",
    anyCountry: "أي بلد",
    city: "المدينة",
    anyCity: "أي مدينة",
    courseType: "نوع الدورة",
    anyCourseType: "أي نوع",
    level: "مستواك في الإنجليزي",
    anyLevel: "أي مستوى",
    levelHint: "يعرض المعاهد اللي فيها دورة تقدر تلتحق فيها بهذا المستوى.",
    currency: "العملة",
    anyCurrency: "اختر عملة",
    currencyHint:
      "يعرض المعاهد اللي تسعّر بهذي العملة. مطلوبة لتحديد السعر أو للترتيب حسب السعر.",
    priceLegend: "السعر في الأسبوع",
    priceHint: "بالعملة اللي فوق.",
    priceDisabledHint: "اختر عملة عشان تحدد السعر.",
    durationLegend: "مدة الدورة",
    weeksSuffix: "أسابيع",
    apply: "طبّق الفلاتر",
    reset: "مسح الفلاتر",
    showResults: "اعرض النتائج",
    filtersButton: (count) => (count > 0 ? `الفلاتر (${count})` : "الفلاتر"),
  },
  sortOptions: {
    name: "الاسم، من الألف للياء",
    price_asc: "السعر، من الأقل للأعلى",
    price_desc: "السعر، من الأعلى للأقل",
    needsCurrency: "اختر عملة أولًا",
  },
  errors: {
    priceNeedsCurrency: "اختر عملة عشان تفلتر حسب السعر.",
    priceInvalid: (max, decimals) =>
      decimals === 0
        ? `اكتب رقمًا صحيحًا من 1 إلى ${max}.`
        : `اكتب مبلغًا من 1 إلى ${max}، بحد أقصى ${arabicCount(decimals, ARABIC_NOUNS.decimalPlace, { oblique: true })}.`,
    priceRange: "الحد الأدنى للسعر أكبر من الحد الأعلى.",
    durationInvalid: "اكتب عدد أسابيع صحيح، من 1 إلى 520.",
    durationRange: "أقصر مدة أكبر من أطول مدة.",
    sortNeedsCurrency: "اختر عملة عشان ترتّب حسب السعر.",
    sortInvalid:
      "هذا الترتيب ليس من الخيارات المتاحة. اختر ترتيبًا من فوق النتائج.",
    levelInvalid: "هذا المستوى مو من الخيارات المتاحة. اختر من A1 إلى C2.",
    courseTypeInvalid:
      "نوع الدورة هذا مو من الخيارات المتاحة. اختر من القائمة.",
    currencyInvalid: "العملة ثلاثة أحرف، مثل GBP.",
  },
  chips: {
    label: "الفلاتر المطبّقة",
    clearAll: "مسح الفلاتر",
    name: (value) => `الاسم: ${value}`,
    level: (value) => `المستوى ${value}`,
    currency: (value) => `العملة: ${value}`,
  },
  results: {
    region: "نتائج البحث",
    label: "نتائج المعاهد",
    count: (total) => arabicCount(total, ARABIC_NOUNS.school),
    range: (from, to) =>
      from === to ? `عرض ${from}` : `عرض ${from} إلى ${to}`,
    sortLabel: "ترتيب النتائج",
    sortApply: "رتّب",
    sortNeedsCurrencyHint:
      "الترتيب حسب السعر يحتاج عملة. اختر عملة من «الفلاتر».",
    priceSortNote: (currency) =>
      `الترتيب حسب السعر بـ ${currency}، ويعرض المعاهد اللي تسعّر بـ ${currency} فقط. المبالغ ما تتحوّل بين العملات.`,
  },
  card: {
    from: "تبدأ من",
    courseTypes: "أنواع الدورات",
    lessons: "حصص أسبوعيًا",
    lessonsRange: (min, max) =>
      min === max ? String(min) : `من ${min} إلى ${max}`,
    length: "مدة الدورة",
    entryLevel: "أقل مستوى",
    allLevels: "كل المستويات",
    ages: "الأعمار",
    reported: "الاعتمادات حسب ما يذكره المعهد:",
    established: (year) => `تأسس عام ${year}`,
    moreTypes: (count) => `+${count} أخرى`,
    illustration: "رسم توضيحي",
    ageRange: (min, max) =>
      min !== null && max !== null
        ? `من ${min} إلى ${arabicCount(max, ARABIC_NOUNS.year, { oblique: true })}`
        : min !== null
          ? `من ${arabicCount(min, ARABIC_NOUNS.year, { oblique: true })}`
          : `حتى ${arabicCount(max as number, ARABIC_NOUNS.year, { oblique: true })}`,
    weeks: (min, max) =>
      max === null
        ? `${arabicCount(min, ARABIC_NOUNS.week)} أو أكثر`
        : min === max
          ? arabicCount(min, ARABIC_NOUNS.week)
          : `من ${min} إلى ${arabicCount(max, ARABIC_NOUNS.week, { oblique: true })}`,
    save: (name) => `احفظ ${name}`,
    saved: (name) => `أزل ${name} من المعاهد المحفوظة`,
    signInToSave: (name) => `سجّل دخولك عشان تحفظ ${name}`,
    view: "شوف المعهد",
  },
  save: {
    saveLabel: "احفظ المعهد",
    savedLabel: "تم الحفظ",
    savedToast: "تم حفظ المعهد",
    removedToast: "تمت الإزالة من المعاهد المحفوظة",
    removedWithCoursesToast:
      "تمت الإزالة من المعاهد المحفوظة، مع الدورات اللي حفظتها فيه",
    failedToast: "ما تمت العملية. المعاهد المحفوظة ما تغيّرت.",
  },
  empty: {
    title: "ما فيه معاهد تطابق هذي الفلاتر",
    description: "جرّب تشيل فلتر، أو أعد ضبطها كلها عشان تشوف كل المعاهد.",
    reset: "مسح الفلاتر",
    suggestions: "أو خفّف فلتر واحد",
    suggestion: (count) => [
      "شيل «",
      `» عشان تشوف ${arabicCount(count, ARABIC_NOUNS.school, { oblique: true })}`,
    ],
    noCatalogueTitle: "ما فيه معاهد معروضة للحين",
    noCatalogueDescription: "ارجع بعد شوي. ما فيه شي مخفي بسبب فلتر.",
    advisor: "هل تريد مساعدة في تعديل البحث؟ اسأل المساعد الذكي",
  },
  levelNames: {
    A1: "مبتدئ",
    A2: "أساسي",
    B1: "متوسط",
    B2: "فوق المتوسط",
    C1: "متقدم",
    C2: "متمكن",
  },
};

export const DISCOVERY_COPY: Record<Locale, DiscoveryCopy> = {
  en: EN,
  ar: AR,
};

/**
 * The message for one field error, in the visitor's language. `priceInvalid`
 * names the real bounds for the chosen currency (its decimal places and the
 * largest amount the API takes), formatted with Western digits as the prices
 * are.
 */
export function fieldErrorText(
  locale: Locale,
  key: FieldErrorKey,
  currency: string,
): string {
  const errors = DISCOVERY_COPY[locale].errors;
  if (key !== "priceInvalid") return errors[key];
  const { decimals, maxMajor } = priceBounds(currency);
  const max = new Intl.NumberFormat(intlLocale(locale), {
    numberingSystem: "latn",
  }).format(maxMajor);
  return errors.priceInvalid(max, decimals);
}
