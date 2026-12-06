import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import type { Locale } from "@/lib/locale";

/**
 * Every string on a school's page, in both languages. Gulf register in
 * Arabic; معهد / معاهد for "school", محفوظة for "saved". No em dashes in
 * Arabic. Functions take what they interpolate so an Arabic noun can agree
 * with its number. The facts that a card and a page share (lessons, length,
 * level, ages) live in `search-copy.ts` and are reused, not restated.
 */

export interface SchoolCopy {
  breadcrumbRoot: string;
  notFound: string;
  /** The title of a page for a school, e.g. "Name, London". */
  metaTitle: (name: string, city: string | null) => string;
  metaDescription: (parts: {
    name: string;
    city: string | null;
    country: string | null;
    courseCount: number;
  }) => string;
  nav: {
    label: string;
    photos: string;
    overview: string;
    courses: string;
    accommodation: string;
    about: string;
  };
  gallery: {
    heading: string;
    thumbnails: string;
    show: (position: number, total: number, alt: string) => string;
  };
  overview: {
    heading: string;
    offers: (courses: number, accommodations: number) => string;
    /**
     * The same sentence in parts, so the page can isolate each number+noun pair
     * and keep the conjunction OUTSIDE them: "6 خيارات سكن" glued to "و" came
     * out as "6و خيارات سكن" under bidi (Q1).
     */
    offerParts: (
      courses: number,
      accommodations: number,
    ) => { courses: string; accommodations: string | null; and: string };
    noCourses: string;
    courseTypes: string;
    priceNote: string;
  };
  courses: {
    heading: string;
    count: (n: number) => string;
    empty: string;
    group: (label: string, n: number) => string;
    lessons: string;
    length: string;
    level: string;
    ages: string;
    enrolmentFee: (amount: string) => string;
    /** The school has not published a fee: not the same as no fee. */
    enrolmentFeeNotPublished: string;
    view: string;
  };
  accommodation: {
    heading: string;
    count: (n: number) => string;
    note: string;
    femaleOnly: string;
    maleOnly: string;
  };
  about: {
    heading: string;
  };
  /** The link to the school's own site, in the page header. */
  ownWebsite: string;
  apply: {
    applyingFor: string;
    myself: string;
    durationHint: (min: number, max: number | null) => string;
    accommodation: string;
    noAccommodation: string;
    accommodationHint: string;
    start: string;
    starting: string;
    priceLocked: string;
    otherRole: string;
    agentNoStudents: string;
  };
  choose: {
    heading: string;
    lead: string;
  };
  errors: {
    generic: string;
    network: string;
    unauthenticated: string;
    /** The link in the message that asks the visitor to sign in again. */
    signIn: string;
    forbidden: string;
    validation: string;
    rateLimited: string;
    notFound: string;
    /** A rejected duration, naming the weeks the course allows (`max` null: no limit). */
    weeksRange: (min: number, max: number | null) => string;
    /** The chosen weeks would make a total too large to record. */
    tooLarge: string;
    /** The price moved since the page loaded; the new total is on screen. */
    priceChanged: string;
    /** The same event as a toast: short, said where there is no sheet open. */
    priceChangedToast: string;
  };
  bar: {
    /** Followed by the currencies, as an isolated run. */
    pricesIn: string;
    /** The one action: on to the courses, where each has its own page. */
    choose: string;
  };
  disclaimer: string;
}

const EN: SchoolCopy = {
  breadcrumbRoot: "All schools",
  notFound: "School not found",
  metaTitle: (name, city) => (city ? `${name}, ${city}` : name),
  metaDescription: ({ name, city, country, courseCount }) =>
    `${name}${city || country ? ` in ${[city, country].filter(Boolean).join(", ")}` : ""}. ${courseCount} ${courseCount === 1 ? "course" : "courses"} with the prices the school publishes.`,
  nav: {
    label: "On this page",
    photos: "Photos",
    overview: "Overview",
    courses: "Courses",
    accommodation: "Accommodation",
    about: "About the school",
  },
  gallery: {
    heading: "Photos",
    thumbnails: "Choose a photo",
    show: (position, total, alt) =>
      `Show photo ${position} of ${total}: ${alt}`,
  },
  overview: {
    heading: "Overview",
    offers: (courses, accommodations) => {
      const c = `${courses} ${courses === 1 ? "course" : "courses"}`;
      if (accommodations === 0) return c;
      return `${c} and ${accommodations} accommodation ${accommodations === 1 ? "option" : "options"}`;
    },
    offerParts: (courses, accommodations) => ({
      courses: `${courses} ${courses === 1 ? "course" : "courses"}`,
      accommodations:
        accommodations === 0
          ? null
          : `${accommodations} accommodation ${accommodations === 1 ? "option" : "options"}`,
      and: "and",
    }),
    noCourses: "This school has no courses listed yet.",
    courseTypes: "Course types",
    priceNote:
      "Prices are set by the school, in its own currency. We never convert them or compare one currency with another.",
  },
  courses: {
    heading: "Courses",
    count: (n) => `${n} ${n === 1 ? "course" : "courses"}`,
    empty: "No courses currently listed.",
    group: (label, n) => `${label} (${n})`,
    lessons: "Lessons a week",
    length: "Course length",
    level: "Minimum level",
    ages: "Ages",
    enrolmentFee: (amount) => `Enrolment fee ${amount}, once`,
    enrolmentFeeNotPublished: "Enrolment fee not published",
    view: "View course",
  },
  accommodation: {
    heading: "Accommodation",
    count: (n) => `${n} ${n === 1 ? "option" : "options"}`,
    note: "Paid to the school; not included in a course quote.",
    femaleOnly: "Female students only",
    maleOnly: "Male students only",
  },
  about: {
    heading: "About the school",
  },
  ownWebsite: "School's own website",
  apply: {
    applyingFor: "Applying for",
    myself: "Myself",
    durationHint: (min, max) =>
      max === null
        ? `${min} ${min === 1 ? "week" : "weeks"} or more`
        : min === max
          ? `${min} ${min === 1 ? "week" : "weeks"}`
          : `${min} to ${max} weeks`,
    accommodation: "Accommodation",
    noAccommodation: "No accommodation for now",
    accommodationHint: "Paid to the school; not included in a course quote.",
    start: "Start application",
    starting: "Starting…",
    priceLocked:
      "The price shown is locked in at the moment you submit. A later catalogue change never alters it.",
    otherRole:
      "Only a student or a parent can start an application. School accounts can't apply from here.",
    agentNoStudents:
      "To apply for a student, ask them to let you represent them from your dashboard. Once they accept, come back here.",
  },
  errors: {
    generic: "Could not start the application. Try again in a moment.",
    network: "Could not reach the server. Check your connection.",
    unauthenticated:
      "Your session has ended. Sign in again to start your application.",
    signIn: "Sign in",
    forbidden:
      "This account cannot apply here. Check who you are applying for.",
    validation: "Check the course and the number of weeks, then try again.",
    rateLimited: "Too many attempts. Wait a moment and try again.",
    notFound:
      "That course or accommodation is no longer listed. Reload the page.",
    weeksRange: (min, max) =>
      max === null
        ? `This course runs ${min} ${min === 1 ? "week" : "weeks"} or more. Choose a length that fits.`
        : min === max
          ? `This course runs ${min} ${min === 1 ? "week" : "weeks"}. Choose that length.`
          : `This course runs ${min} to ${max} weeks. Choose a length in that range.`,
    tooLarge: "That total is too large to record. Choose fewer weeks.",
    priceChanged:
      "The price has changed since you opened this page. The new total is shown. Check it, then apply again.",
    priceChangedToast: "Price changed, check the new total",
  },
  choose: {
    heading: "Choose a course",
    lead: "Each course has its own page, with the price for the weeks you choose and the way to apply.",
  },
  bar: {
    pricesIn: "Prices in",
    choose: "Choose a course",
  },
  disclaimer:
    "Prices and course details are supplied by the school and may change. Bridge Knowledge is an independent platform: it does not verify accreditation claims, and it does not issue visas or government approvals.",
};

const AR: SchoolCopy = {
  breadcrumbRoot: "كل المعاهد",
  notFound: "المعهد غير موجود",
  metaTitle: (name, city) => (city ? `${name}، ${city}` : name),
  metaDescription: ({ name, city, country, courseCount }) =>
    `${name}${city || country ? ` في ${[city, country].filter(Boolean).join("، ")}` : ""}. ${arabicCount(courseCount, ARABIC_NOUNS.course)} بالأسعار اللي ينشرها المعهد.`,
  nav: {
    label: "في هذه الصفحة",
    photos: "الصور",
    overview: "نظرة عامة",
    courses: "الدورات",
    accommodation: "السكن",
    about: "عن المعهد",
  },
  gallery: {
    heading: "الصور",
    thumbnails: "اختر صورة",
    show: (position, total, alt) =>
      `اعرض الصورة ${position} من ${total}: ${alt}`,
  },
  overview: {
    heading: "نظرة عامة",
    offers: (courses, accommodations) => {
      const c = arabicCount(courses, ARABIC_NOUNS.course);
      if (accommodations === 0) return c;
      const a = arabicCount(accommodations, ARABIC_NOUNS.accommodationOption);
      return `${c} و${a}`;
    },
    offerParts: (courses, accommodations) => ({
      courses: arabicCount(courses, ARABIC_NOUNS.course),
      accommodations:
        accommodations === 0
          ? null
          : arabicCount(accommodations, ARABIC_NOUNS.accommodationOption),
      and: "و",
    }),
    noCourses: "ما فيه دورات معروضة لهذا المعهد للحين.",
    courseTypes: "أنواع الدورات",
    priceNote:
      "الأسعار يحددها المعهد بعملته. ما نحوّلها ولا نقارن بين عملة وثانية.",
  },
  courses: {
    heading: "الدورات",
    count: (n) => arabicCount(n, ARABIC_NOUNS.course),
    empty: "ما فيه دورات معروضة حاليًا.",
    group: (label, n) => `${label} (${n})`,
    lessons: "حصص أسبوعيًا",
    length: "مدة الدورة",
    level: "أقل مستوى",
    ages: "الأعمار",
    enrolmentFee: (amount) => `رسوم التسجيل ${amount}، مرة وحدة`,
    enrolmentFeeNotPublished: "رسوم التسجيل غير منشورة",
    view: "شوف الدورة",
  },
  accommodation: {
    heading: "السكن",
    count: (n) => arabicCount(n, ARABIC_NOUNS.option),
    note: "يُدفع للمعهد، ولا يدخل في السعر المعروض للدورة.",
    femaleOnly: "للطالبات فقط",
    maleOnly: "للطلاب فقط",
  },
  about: {
    heading: "عن المعهد",
  },
  // Awaiting a native read (BLK-013).
  ownWebsite: "الموقع الخاص بالمعهد",
  apply: {
    applyingFor: "التقديم عن",
    myself: "نفسي",
    durationHint: (min, max) =>
      max === null
        ? `${arabicCount(min, ARABIC_NOUNS.week)} أو أكثر`
        : min === max
          ? arabicCount(min, ARABIC_NOUNS.week)
          : `من ${min} إلى ${arabicCount(max, ARABIC_NOUNS.week, { oblique: true })}`,
    accommodation: "السكن",
    noAccommodation: "بدون سكن الآن",
    accommodationHint: "يُدفع للمعهد، ولا يدخل في السعر المعروض للدورة.",
    start: "قدّم طلبك",
    starting: "جارٍ البدء…",
    priceLocked:
      "السعر اللي تشوفه ينحفظ وقت تقديم طلبك، وأي تغيير بعدها في الأسعار ما يأثر عليه.",
    otherRole:
      "بدء الطلب متاح لحسابات الطلاب وأولياء الأمور. حسابات المعاهد ما تقدر تقدّم من هنا.",
    agentNoStudents:
      "عشان تقدّم عن طالب، اطلب منه من لوحتك يسمح لك تمثّله، وبعد ما يوافق ارجع هنا.",
  },
  errors: {
    generic: "ما قدرنا نبدأ الطلب. جرّب مرة ثانية بعد شوي.",
    network: "ما قدرنا نوصل للخادم. تأكد من اتصالك بالإنترنت.",
    unauthenticated: "انتهت جلستك. سجّل دخولك من جديد عشان تبدأ طلبك.",
    signIn: "سجّل دخولك",
    forbidden: "هذا الحساب ما يقدر يقدّم هنا. تأكد من الشخص اللي تقدّم عنه.",
    validation: "راجع الدورة وعدد الأسابيع وجرّب مرة ثانية.",
    rateLimited: "محاولات كثيرة. انتظر شوي وجرّب مرة ثانية.",
    notFound: "هذي الدورة أو السكن ما عاد معروض. حدّث الصفحة.",
    weeksRange: (min, max) =>
      max === null
        ? `مدة هذي الدورة ${arabicCount(min, ARABIC_NOUNS.week)} أو أكثر. اختر مدة مناسبة.`
        : min === max
          ? `مدة هذي الدورة ${arabicCount(min, ARABIC_NOUNS.week)}. اختر هذي المدة.`
          : `مدة هذي الدورة من ${min} إلى ${arabicCount(max, ARABIC_NOUNS.week, { oblique: true })}. اختر مدة ضمن هذا النطاق.`,
    tooLarge: "الإجمالي كبير وما نقدر نسجّله. اختر عدد أسابيع أقل.",
    priceChanged:
      "تغيّر السعر من وقت ما فتحت الصفحة. الإجمالي الجديد ظاهر قدامك، راجعه وقدّم مرة ثانية.",
    priceChangedToast: "تغيّر السعر، راجع الإجمالي الجديد",
  },
  choose: {
    heading: "اختر دورة",
    lead: "لكل دورة صفحتها، فيها السعر حسب عدد الأسابيع اللي تختارها، ومنها تقدّم.",
  },
  bar: {
    pricesIn: "الأسعار بعملة",
    choose: "اختر دورة",
  },
  disclaimer:
    "الأسعار وتفاصيل الدورات يقدّمها المعهد نفسه وممكن تتغير. بريدج نولدج منصة مستقلة: ما تتحقق من الاعتمادات، وما تصدر تأشيرات ولا موافقات حكومية.",
};

export const SCHOOL_COPY: Record<Locale, SchoolCopy> = { en: EN, ar: AR };

/**
 * The message for a failed application request, in the visitor's language.
 *
 * The server's `error.message` is English, written for a developer or an API
 * client. In English the specific ones (a missing student, a bad duration) are
 * the most helpful thing to say, so they are shown; in Arabic, and for the
 * ones that say nothing useful ("Internal error"), the message is chosen from
 * the error CODE, which is stable and carries no text.
 */
export function applicationErrorMessage(
  locale: Locale,
  error:
    { code?: unknown; message?: unknown; details?: unknown } | null | undefined,
): string {
  const copy = SCHOOL_COPY[locale].errors;
  const code = typeof error?.code === "string" ? error.code : null;
  const details = isRecord(error?.details) ? error.details : null;
  const reason = typeof details?.reason === "string" ? details.reason : null;

  // The server's English is the most helpful thing to say in English for the
  // ones a person can act on; in Arabic, and for anything that says nothing
  // useful ("Internal error"), the message is chosen from the CODE and the
  // REASON, which are stable and carry no text.
  const specific =
    locale === "en" &&
    (code === "forbidden" || code === "validation_failed") &&
    typeof error?.message === "string" &&
    error.message.trim() !== ""
      ? error.message
      : null;
  if (specific) return specific;

  switch (code) {
    case "unauthenticated":
      return copy.unauthenticated;
    case "forbidden":
      return copy.forbidden;
    case "validation_failed": {
      // Only a weeks problem is described as one, with the course's own limits
      // from the server. An over-large total, a malformed request, or a
      // reason this page does not know each get their own sentence.
      if (reason === "weeks_out_of_range" || reason === "weeks_required") {
        const min = details?.minWeeks;
        const max = details?.maxWeeks;
        if (typeof min === "number") {
          return copy.weeksRange(min, typeof max === "number" ? max : null);
        }
        return copy.validation;
      }
      if (reason === "overflow") return copy.tooLarge;
      return copy.validation;
    }
    case "conflict":
      return reason === "quote_changed" ? copy.priceChanged : copy.generic;
    case "rate_limited":
      return copy.rateLimited;
    case "not_found":
      return copy.notFound;
    default:
      return copy.generic;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
