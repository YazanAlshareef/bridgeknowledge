import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import type { Locale } from "@/lib/locale";

import type { FieldErrorKey } from "./search-filters";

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
    fieldErrorsBody: string;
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
    sort: string;
    sortHint: string;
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
  errors: Record<FieldErrorKey, string>;
  chips: {
    label: string;
    clearAll: string;
    name: (value: string) => string;
    level: (value: string) => string;
    currency: (value: string) => string;
  };
  results: {
    label: string;
    count: (total: number) => string;
    range: (from: number, to: number) => string;
    sortLabel: string;
    sortApply: string;
    priceSortNote: (currency: string) => string;
  };
  card: {
    from: string;
    courseTypes: string;
    lessons: string;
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
  };
  save: {
    savedLabel: string;
    saveLabel: string;
    savedToast: string;
    removedToast: string;
    failedToast: string;
  };
  empty: {
    title: string;
    description: string;
    reset: string;
    suggestions: string;
    suggestion: (label: string, count: number) => string;
    noCatalogueTitle: string;
    noCatalogueDescription: string;
  };
  levelNames: Record<string, string>;
}

const EN: DiscoveryCopy = {
  page: {
    title: "Find a school",
    description:
      "Search English language schools by destination, city, course type and price.",
    lead: "Every school below is listed with the accreditations it reports and the prices it publishes. Accreditations are reported by the school, not verified: Bridge Knowledge does not verify accreditation claims independently.",
    invalidTitle: "That search could not be run",
    fieldErrorsTitle: "Check your filters",
    fieldErrorsBody:
      "One or more filters need attention. They are marked in the filter panel.",
    newSearch: "Start a new search",
  },
  panel: {
    title: "Filters",
    name: "School name",
    country: "Destination country",
    anyCountry: "Any country",
    city: "City",
    anyCity: "Any city",
    courseType: "Course type",
    level: "Your English level",
    anyLevel: "Any level",
    levelHint: "Shows schools with a course you can join at this level.",
    currency: "Currency",
    anyCurrency: "Choose a currency",
    currencyHint:
      "Shows schools that bill in it. Needed for a price range or a price sort.",
    priceLegend: "Price per week",
    priceHint: "Whole numbers, in the currency above.",
    priceDisabledHint: "Choose a currency to set a price.",
    durationLegend: "Course length",
    weeksSuffix: "wks",
    sort: "Sort by",
    sortHint: "Price sorts need a currency.",
    apply: "Apply filters",
    reset: "Reset",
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
    priceInvalid:
      "Enter whole numbers only. The maximum must be more than 0 and the amount not absurdly large.",
    priceRange: "The minimum price is more than the maximum.",
    durationInvalid: "Enter whole weeks, from 1 to 520.",
    durationRange: "The shortest length is more than the longest.",
    sortNeedsCurrency: "Choose a currency to sort by price.",
  },
  chips: {
    label: "Applied filters",
    clearAll: "Clear all",
    name: (value) => `Name: ${value}`,
    level: (value) => `Level ${value}`,
    currency: (value) => `Currency: ${value}`,
  },
  results: {
    label: "School results",
    count: (total) => `${total} ${total === 1 ? "school" : "schools"}`,
    range: (from, to) =>
      from === to ? `Showing ${from}` : `Showing ${from}–${to}`,
    sortLabel: "Sort by",
    sortApply: "Sort",
    priceSortNote: (currency) =>
      `Sorted by price in ${currency}, showing only schools that price in ${currency}. Amounts are never converted between currencies.`,
  },
  card: {
    from: "From",
    courseTypes: "Course types",
    lessons: "Lessons per week",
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
  },
  save: {
    savedLabel: "Saved",
    saveLabel: "Save school",
    savedToast: "School saved",
    removedToast: "Removed from saved schools",
    failedToast: "That did not work. Your saved schools were not changed.",
  },
  empty: {
    title: "No schools match these filters",
    description:
      "Try removing a filter, or reset them all to see every school.",
    reset: "Reset filters",
    suggestions: "Or loosen one filter",
    suggestion: (label, count) =>
      `Remove “${label}” to see ${count} ${count === 1 ? "school" : "schools"}`,
    noCatalogueTitle: "No schools are listed yet",
    noCatalogueDescription: "Check back soon. Nothing is hidden by a filter.",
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
    title: "دوّر على معهد",
    description:
      "ابحث عن معاهد اللغة الإنجليزية حسب الوجهة والمدينة ونوع الدورة والسعر.",
    lead: "كل معهد هنا معروض مع الاعتمادات اللي يذكرها عن نفسه والأسعار اللي ينشرها. الاعتمادات يذكرها المعهد نفسه ولا نتحقق منها: بريدج نولدج ما تتحقق من الاعتمادات بشكل مستقل.",
    invalidTitle: "ما قدرنا ننفذ هذا البحث",
    fieldErrorsTitle: "راجع الفلاتر",
    fieldErrorsBody: "في فلتر أو أكثر يحتاج تعديل. حددناها لك في لوحة الفلاتر.",
    newSearch: "ابدأ بحث جديد",
  },
  panel: {
    title: "الفلاتر",
    name: "اسم المعهد",
    country: "بلد الدراسة",
    anyCountry: "أي بلد",
    city: "المدينة",
    anyCity: "أي مدينة",
    courseType: "نوع الدورة",
    level: "مستواك في الإنجليزي",
    anyLevel: "أي مستوى",
    levelHint: "يعرض المعاهد اللي فيها دورة تقدر تلتحق فيها بهذا المستوى.",
    currency: "العملة",
    anyCurrency: "اختر عملة",
    currencyHint:
      "يعرض المعاهد اللي تسعّر بهذي العملة. مطلوبة لتحديد السعر أو للترتيب حسب السعر.",
    priceLegend: "السعر في الأسبوع",
    priceHint: "أرقام صحيحة، بالعملة اللي فوق.",
    priceDisabledHint: "اختر عملة عشان تحدد السعر.",
    durationLegend: "مدة الدورة",
    weeksSuffix: "أسبوع",
    sort: "ترتيب النتائج",
    sortHint: "الترتيب حسب السعر يحتاج عملة.",
    apply: "طبّق الفلاتر",
    reset: "إعادة ضبط",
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
    priceInvalid:
      "اكتب أرقام صحيحة فقط. الحد الأعلى لازم يكون أكبر من 0 والمبلغ معقول.",
    priceRange: "الحد الأدنى للسعر أكبر من الحد الأعلى.",
    durationInvalid: "اكتب عدد أسابيع صحيح، من 1 إلى 520.",
    durationRange: "أقصر مدة أكبر من أطول مدة.",
    sortNeedsCurrency: "اختر عملة عشان ترتّب حسب السعر.",
  },
  chips: {
    label: "الفلاتر المطبّقة",
    clearAll: "مسح الكل",
    name: (value) => `الاسم: ${value}`,
    level: (value) => `المستوى ${value}`,
    currency: (value) => `العملة: ${value}`,
  },
  results: {
    label: "نتائج المعاهد",
    count: (total) => arabicCount(total, ARABIC_NOUNS.school),
    range: (from, to) =>
      from === to ? `عرض ${from}` : `عرض ${from} إلى ${to}`,
    sortLabel: "ترتيب النتائج",
    sortApply: "رتّب",
    priceSortNote: (currency) =>
      `الترتيب حسب السعر بـ ${currency}، ويعرض المعاهد اللي تسعّر بـ ${currency} فقط. المبالغ ما تتحوّل بين العملات.`,
  },
  card: {
    from: "تبدأ من",
    courseTypes: "أنواع الدورات",
    lessons: "حصص في الأسبوع",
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
        ? `من ${min} إلى ${max} سنة`
        : min !== null
          ? `من ${min} سنة`
          : `حتى ${max} سنة`,
    weeks: (min, max) =>
      max === null
        ? `${arabicCount(min, ARABIC_NOUNS.week)} أو أكثر`
        : min === max
          ? arabicCount(min, ARABIC_NOUNS.week)
          : `من ${min} إلى ${arabicCount(max, ARABIC_NOUNS.week)}`,
    save: (name) => `احفظ ${name}`,
    saved: (name) => `أزل ${name} من المعاهد المحفوظة`,
    signInToSave: (name) => `سجّل دخولك عشان تحفظ ${name}`,
  },
  save: {
    savedLabel: "محفوظ",
    saveLabel: "احفظ المعهد",
    savedToast: "انحفظ المعهد",
    removedToast: "انشال من المعاهد المحفوظة",
    failedToast: "ما تمت العملية. المعاهد المحفوظة ما تغيّرت.",
  },
  empty: {
    title: "ما فيه معاهد تطابق هذي الفلاتر",
    description: "جرّب تشيل فلتر، أو أعد ضبطها كلها عشان تشوف كل المعاهد.",
    reset: "إعادة ضبط الفلاتر",
    suggestions: "أو خفّف فلتر واحد",
    suggestion: (label, count) =>
      `شيل «${label}» عشان تشوف ${arabicCount(count, ARABIC_NOUNS.school)}`,
    noCatalogueTitle: "ما فيه معاهد معروضة للحين",
    noCatalogueDescription: "ارجع بعد شوي. ما فيه شي مخفي بسبب فلتر.",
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
