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
    select: string;
    selectNamed: (name: string) => string;
    view: string;
  };
  accommodation: {
    heading: string;
    count: (n: number) => string;
    note: string;
    femaleOnly: string;
    maleOnly: string;
    select: string;
    selectNamed: (name: string) => string;
  };
  about: {
    heading: string;
    website: string;
  };
  apply: {
    heading: string;
    lead: string;
    applyingFor: string;
    myself: string;
    course: string;
    duration: string;
    durationHint: (min: number, max: number | null) => string;
    accommodation: string;
    noAccommodation: string;
    accommodationHint: string;
    chooseCourse: string;
    courseRequired: string;
    durationNeedsCourse: string;
    start: string;
    starting: string;
    signInToStart: string;
    priceLocked: string;
    otherRole: string;
    agentNoStudents: string;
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
  };
  bar: {
    /** Followed by the currencies, as an isolated run. */
    pricesIn: string;
    start: string;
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
    select: "Select course",
    selectNamed: (name) => `Select course: ${name}`,
    view: "View course",
  },
  accommodation: {
    heading: "Accommodation",
    count: (n) => `${n} ${n === 1 ? "option" : "options"}`,
    note: "Paid to the school; not included in a course quote.",
    femaleOnly: "Female students only",
    maleOnly: "Male students only",
    select: "Select accommodation",
    selectNamed: (name) => `Select accommodation: ${name}`,
  },
  about: {
    heading: "About the school",
    website: "School website",
  },
  apply: {
    heading: "Start an application",
    lead: "Choose a course and the number of weeks. You can change both after you start.",
    applyingFor: "Applying for",
    myself: "Myself",
    course: "Course",
    duration: "Duration (weeks)",
    durationHint: (min, max) =>
      max === null
        ? `${min} ${min === 1 ? "week" : "weeks"} or more`
        : min === max
          ? `${min} ${min === 1 ? "week" : "weeks"}`
          : `${min} to ${max} weeks`,
    accommodation: "Accommodation (optional)",
    noAccommodation: "No accommodation for now",
    accommodationHint: "Paid to the school; not included in a course quote.",
    chooseCourse: "Choose a course",
    courseRequired: "Choose a course to start an application.",
    durationNeedsCourse: "Choose a course first.",
    start: "Start application",
    starting: "Starting…",
    signInToStart: "Sign in to start",
    priceLocked:
      "The price shown is locked in at the moment you submit. A later catalogue change never alters it.",
    otherRole:
      "Only a student, a parent, or a counsellor or agency can start an application. School accounts can't apply from here.",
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
  },
  bar: {
    pricesIn: "Prices in",
    start: "Start application",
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
      const a =
        accommodations === 1
          ? "خيار سكن واحد"
          : accommodations === 2
            ? "خياران للسكن"
            : accommodations <= 10
              ? `${accommodations} خيارات سكن`
              : `${accommodations} خيار سكن`;
      return `${c} و${a}`;
    },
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
    select: "اختر الدورة",
    selectNamed: (name) => `اختر الدورة: ${name}`,
    view: "شوف الدورة",
  },
  accommodation: {
    heading: "السكن",
    count: (n) =>
      n === 1
        ? "خيار واحد"
        : n === 2
          ? "خياران"
          : n <= 10
            ? `${n} خيارات`
            : `${n} خيارًا`,
    note: "يُدفع للمعهد، وما يدخل في عرض سعر الدورة.",
    femaleOnly: "للطالبات فقط",
    maleOnly: "للطلاب فقط",
    select: "اختر السكن",
    selectNamed: (name) => `اختر السكن: ${name}`,
  },
  about: {
    heading: "عن المعهد",
    website: "موقع المعهد",
  },
  apply: {
    heading: "ابدأ طلبك",
    lead: "اختر الدورة وعدد الأسابيع. تقدر تغيّرهما بعد ما تبدأ.",
    applyingFor: "التقديم عن",
    myself: "نفسي",
    course: "الدورة",
    duration: "المدة (أسابيع)",
    durationHint: (min, max) =>
      max === null
        ? `${arabicCount(min, ARABIC_NOUNS.week)} أو أكثر`
        : min === max
          ? arabicCount(min, ARABIC_NOUNS.week)
          : `من ${min} إلى ${arabicCount(max, ARABIC_NOUNS.week)}`,
    accommodation: "السكن (اختياري)",
    noAccommodation: "بدون سكن الآن",
    accommodationHint: "يُدفع للمعهد، وما يدخل في عرض سعر الدورة.",
    chooseCourse: "اختر دورة",
    courseRequired: "اختر دورة عشان تبدأ الطلب.",
    durationNeedsCourse: "اختر الدورة أول.",
    start: "بدء الطلب",
    starting: "جاري الإرسال…",
    signInToStart: "سجّل الدخول للبدء",
    priceLocked:
      "السعر اللي تشوفه ينحفظ وقت تقديم طلبك، وأي تغيير بعدها في الأسعار ما يأثر عليه.",
    otherRole:
      "بدء الطلب متاح لحسابات الطلاب وأولياء الأمور والمستشارين والوكالات. حسابات المعاهد ما تقدر تقدّم من هنا.",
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
  },
  bar: {
    pricesIn: "الأسعار بعملة",
    start: "بدء الطلب",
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
  error: { code?: unknown; message?: unknown } | null | undefined,
): string {
  const copy = SCHOOL_COPY[locale].errors;
  const code = typeof error?.code === "string" ? error.code : null;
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
    case "validation_failed":
      return copy.validation;
    case "rate_limited":
      return copy.rateLimited;
    case "not_found":
      return copy.notFound;
    default:
      return copy.generic;
  }
}
