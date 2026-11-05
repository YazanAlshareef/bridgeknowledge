import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import type { Locale } from "@/lib/locale";

/**
 * Every string on a course's page and in its apply sheet, in both languages.
 * Gulf register in Arabic (معهد for "school", قدّم for "apply"), no em dashes.
 * Functions take what they interpolate so an Arabic noun can agree with its
 * number. What a school page already says (lessons, length, level, ages, the
 * accommodation note, the role explanations) is reused from `school-copy.ts`,
 * not restated.
 *
 * Wording rule for the quote: it is the school's published price multiplied
 * out, and accommodation is paid to the school and never in it.
 */
export interface CourseCopy {
  metaTitle: (course: string, school: string) => string;
  metaDescription: (parts: {
    course: string;
    school: string;
    city: string | null;
  }) => string;
  notFound: string;
  atSchool: string;
  facts: {
    price: string;
    enrolmentFee: string;
    noEnrolmentFee: string;
    /** Not the same as none: the school has not published it. */
    enrolmentFeeNotPublished: string;
    /** After the fee: it is charged once, not per week. */
    oneOff: string;
  };
  about: { heading: string };
  others: {
    heading: string;
    count: (n: number) => string;
  };
  accommodation: {
    heading: string;
    /** The link text; it goes to the school's accommodation section. */
    see: string;
  };
  apply: {
    heading: string;
    lead: string;
    weeks: string;
    weeksLabel: (n: number) => string;
    presets: string;
    weeksFixed: (weeks: string) => string;
    weeksError: (min: number, max: number | null) => string;
    weeksNeedsFix: string;
    signInToApply: string;
    applyBar: string;
    sheetTitle: string;
    barTotal: (total: string, weeks: string | null) => string;
    barNoQuote: string;
  };
  quote: {
    tuition: string;
    tuitionWholeCourse: string;
    enrolmentFee: string;
    total: string;
    /** "Total for N weeks"; the Arabic dual takes the oblique case after لمدة. */
    totalFor: (weeks: number) => string;
    noQuote: string;
    enrolmentFeeNotPublished: string;
    /** A guide price ("from" / estimate, no ladder): never worded as a total. */
    indicative: string;
    /** Weeks were typed, but outside the course's limits: the range is on the field above. */
    chooseInRange: string;
    /** The weeks were fine but no figure can be given (too large, or not quotable). */
    unavailable: string;
    accommodationHeading: string;
    accommodationNote: string;
  };
}

const EN: CourseCopy = {
  metaTitle: (course, school) => `${course} at ${school}`,
  metaDescription: ({ course, school, city }) =>
    `${course} at ${school}${city ? `, ${city}` : ""}. Price, length and level as the school publishes them.`,
  notFound: "Course not found",
  atSchool: "at",
  facts: {
    price: "Price",
    enrolmentFee: "Enrolment fee",
    noEnrolmentFee: "None listed",
    enrolmentFeeNotPublished: "Not published by the school",
    oneOff: "paid once",
  },
  about: { heading: "About this course" },
  others: {
    heading: "Other courses at this school",
    count: (n) => `${n} ${n === 1 ? "course" : "courses"}`,
  },
  accommodation: {
    heading: "Accommodation",
    see: "See the accommodation this school lists",
  },
  apply: {
    heading: "Apply for this course",
    lead: "Choose how long you will study. The total updates as you change it.",
    weeks: "Weeks",
    weeksLabel: (n) => `${n} ${n === 1 ? "week" : "weeks"}`,
    presets: "Common lengths",
    weeksFixed: (weeks) => `This course runs ${weeks}.`,
    weeksError: (min, max) =>
      max === null
        ? `Enter ${min} ${min === 1 ? "week" : "weeks"} or more.`
        : min === max
          ? `Enter ${min} ${min === 1 ? "week" : "weeks"}.`
          : `Enter whole weeks, from ${min} to ${max}.`,
    weeksNeedsFix: "Enter a valid number of weeks to continue.",
    signInToApply: "Sign in to apply",
    applyBar: "Apply",
    sheetTitle: "Apply for this course",
    barTotal: (total, weeks) =>
      weeks ? `${total} total · ${weeks}` : `${total} total`,
    barNoQuote: "Choose your weeks",
  },
  quote: {
    tuition: "Tuition",
    tuitionWholeCourse: "Course price, for the whole course",
    enrolmentFee: "Enrolment fee, paid once",
    total: "Total",
    totalFor: (weeks) => `Total for ${weeks} ${weeks === 1 ? "week" : "weeks"}`,
    noQuote: "Enter the weeks to see the total.",
    enrolmentFeeNotPublished: "Enrolment fee not published",
    indicative: "Guide only: price to be confirmed by the school",
    chooseInRange: "Choose weeks within the range above to see the total.",
    unavailable:
      "A quote is not available for this course yet. Choose another course.",
    accommodationHeading: "Accommodation, not in this quote",
    accommodationNote: "Paid to the school. It is not added to the total.",
  },
};

const AR: CourseCopy = {
  metaTitle: (course, school) => `${course}، ${school}`,
  metaDescription: ({ course, school, city }) =>
    `${course} في ${school}${city ? `، ${city}` : ""}. السعر والمدة والمستوى حسب ما ينشره المعهد.`,
  notFound: "الدورة غير موجودة",
  atSchool: "في",
  facts: {
    price: "السعر",
    enrolmentFee: "رسوم التسجيل",
    noEnrolmentFee: "غير معلنة",
    enrolmentFeeNotPublished: "غير منشورة",
    oneOff: "تُدفع مرة وحدة",
  },
  about: { heading: "عن الدورة" },
  others: {
    heading: "دورات ثانية في هذا المعهد",
    count: (n) => arabicCount(n, ARABIC_NOUNS.course),
  },
  accommodation: {
    heading: "السكن",
    see: "شوف خيارات السكن اللي يعرضها المعهد",
  },
  apply: {
    heading: "قدّم على هذي الدورة",
    lead: "اختر مدة دراستك، والإجمالي يتحدث وأنت تغيّرها.",
    weeks: "عدد الأسابيع",
    weeksLabel: (n) => arabicCount(n, ARABIC_NOUNS.week),
    presets: "مدد شائعة",
    weeksFixed: (weeks) => `مدة هذي الدورة ${weeks}.`,
    weeksError: (min, max) =>
      max === null
        ? `اكتب ${arabicCount(min, ARABIC_NOUNS.week, { oblique: true })} أو أكثر.`
        : min === max
          ? `اكتب ${arabicCount(min, ARABIC_NOUNS.week, { oblique: true })}.`
          : `اكتب عدد أسابيع صحيح، من ${min} إلى ${max}.`,
    weeksNeedsFix: "اكتب عدد أسابيع صحيح عشان تكمل.",
    signInToApply: "سجّل دخولك للتقديم",
    applyBar: "قدّم",
    sheetTitle: "قدّم على هذي الدورة",
    barTotal: (total, weeks) =>
      weeks ? `الإجمالي ${total} · ${weeks}` : `الإجمالي ${total}`,
    barNoQuote: "اختر عدد الأسابيع",
  },
  quote: {
    tuition: "الرسوم الدراسية",
    tuitionWholeCourse: "سعر الدورة كاملة",
    enrolmentFee: "رسوم التسجيل، تُدفع مرة وحدة",
    total: "الإجمالي",
    totalFor: (weeks) =>
      `الإجمالي لمدة ${arabicCount(weeks, ARABIC_NOUNS.week, { oblique: true })}`,
    noQuote: "اكتب عدد الأسابيع عشان يظهر الإجمالي.",
    enrolmentFeeNotPublished: "رسوم التسجيل غير منشورة",
    indicative: "تقدير فقط: السعر تؤكده المدرسة",
    chooseInRange: "اختر عدد أسابيع ضمن المدة اللي فوق عشان يظهر الإجمالي.",
    unavailable: "ما نقدر نعرض سعر لهذي الدورة حاليًا. اختر دورة ثانية.",
    accommodationHeading: "السكن، غير مشمول في هذا السعر",
    accommodationNote: "يُدفع للمعهد، وما ينضاف على الإجمالي.",
  },
};

export const COURSE_COPY: Record<Locale, CourseCopy> = { en: EN, ar: AR };
