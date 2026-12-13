import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import {
  JOURNEY_STAGE_COPY,
  type JourneyStageCopy,
} from "@/components/journey/journey-stage-copy";
import type { Locale } from "@/lib/locale";
import type { CourseType, JourneyStage } from "@/server/domain/enums";

/**
 * Every word on the homepage, in both product locales.
 *
 * `satisfies Record<Locale, HomeCopy>` makes a missing translation a
 * typecheck failure. Two rules bind this file, and they are not tone:
 *
 * - `docs/SECURITY.md` / `bridge-design` §5 — no claim the platform can't
 *   back. No visa promises, no "verified" accreditations, no invented
 *   counts, ratings or testimonials. The journey stages are shared with
 *   `/how-it-works` (`journey-stage-copy.ts`), and the FAQ moved there too
 *   (D-0030), so both are worded and kept true in that one place.
 * - Arabic is written for Gulf readers (the `saudi-arabic-writing` skill):
 *   plain, warm, no nun al-jama'a on plural verbs, and no em dashes.
 *
 * The English h1 must keep "Study English abroad" and the journey heading
 * "What happens after you choose" — end-to-end tests find the page by them.
 */
export interface HomeCopy {
  /** The browser-tab title; `brandedTitle` adds the brand after it. */
  metaTitle: string;
  eyebrow: string;
  title: string;
  lead: string;
  /** The hero form's question: the `<legend>` of its fieldset. */
  searchLegend: string;
  searchLabel: string;
  searchPlaceholder: string;
  destinationLabel: string;
  anyDestination: string;
  courseTypeLabel: string;
  anyCourseType: string;
  searchButton: string;
  browseAll: string;
  helpMeChoose: string;

  statsLabel: string;
  statSchools: string;
  statDestinations: string;
  statCities: string;
  statCourseTypes: string;

  courseTypesTitle: string;
  courseTypesLead: string;
  courseTypeBlurb: Record<CourseType, string>;

  destinationsTitle: string;
  destinationsLead: string;
  countriesNav: string;
  viewCountry: (country: string, count: number) => string;
  /** "3 schools", counted correctly for the language. */
  schoolCount: (count: number) => string;
  /** Credit line under a country photograph. */
  countryPhotoCredit: (
    country: string,
    author: string,
    licence: string,
  ) => string;
  /** Heading over the school rows for the chosen country. */
  schoolsIn: (country: string) => string;
  from: string;

  whyTitle: string;
  why: { title: string; body: string }[];
  /** Heading of the reassurance block: it names no side, since the block mixes limits with one claim. */
  reassuranceTitle: string;
  /**
   * The block's school-review line for an application not yet submitted: the
   * same claim as `why[2].body`, in the future tense.
   */
  reassuranceDraftReview: string;

  journeyTitle: string;
  journeyLead: string;
  /** The link under the journey band that credits its background photographs. */
  backdropCredit: string;
  stages: Record<JourneyStage, JourneyStageCopy>;

  ctaTitle: string;
  ctaLead: string;
  ctaPrimary: string;
  ctaSecondary: string;
}

export const HOME_COPY = {
  en: {
    metaTitle: "Compare English language schools abroad",
    eyebrow: "Bridge Knowledge",
    title: "Study English abroad, without guessing your way through it.",
    lead: "Compare English language schools, apply in a few steps, and follow every stage afterwards, from your offer to your first day of class.",
    searchLegend: "Where do you want to study English?",
    searchLabel: "Search by school name",
    searchPlaceholder: "Part of a school's name",
    destinationLabel: "Destination",
    anyDestination: "All destinations",
    courseTypeLabel: "Course type",
    anyCourseType: "Any course type",
    searchButton: "Search",
    browseAll: "Browse all schools",
    helpMeChoose: "Help me choose",

    statsLabel: "The catalogue today",
    statSchools: "schools listed",
    statDestinations: "destinations",
    statCities: "cities",
    statCourseTypes: "course types",

    courseTypesTitle: "Find the right kind of course",
    courseTypesLead:
      "Every school lists which of these it teaches. Pick one to see only the schools that actually offer it.",
    courseTypeBlurb: {
      general_english:
        "Everyday fluency: speaking, listening, reading and writing.",
      intensive_english: "More hours a week, for faster progress.",
      business_english: "Vocabulary and communication for the workplace.",
      english_for_academic_purposes:
        "Prepares you for study at an English-speaking university.",
      ielts_preparation: "Structured practice toward a target IELTS band.",
      toefl_preparation: "Structured practice for the TOEFL test.",
      junior_programme: "Courses designed for school-age students.",
      private_tuition: "One-to-one lessons, paced to you.",
    },

    destinationsTitle: "Where you can study",
    destinationsLead:
      "Pick a country to see some of its schools. Every price is in the currency that school bills in.",
    countriesNav: "Countries",
    viewCountry: (country, count) =>
      `View all ${count} ${count === 1 ? "school" : "schools"} in ${country}`,
    schoolCount: (count) => `${count} ${count === 1 ? "school" : "schools"}`,
    countryPhotoCredit: (country, author, licence) =>
      `Photo of ${country} by ${author}, ${licence}`,
    schoolsIn: (country) => `Schools in ${country}`,
    from: "From",

    whyTitle: "Why Bridge Knowledge",
    why: [
      {
        title: "Save and compare side by side",
        body: "Filter by destination and course type, sort by price, save the schools you like, then compare them in one table.",
      },
      {
        title: "Prices you can trust",
        body: "Every price is shown in the currency the school actually bills in. Never converted. Where a course price changes with the season, it is marked as an estimate.",
      },
      {
        title: "Reviewed by the school, not a call centre",
        body: "Your application goes straight to that school's own dashboard. They review it and move it forward themselves.",
      },
      {
        title: "Accreditations, labelled honestly",
        body: "Every accreditation shown is the school's own claim. We don't independently verify it, and we say so on every listing.",
      },
    ],
    reassuranceTitle: "What to know before you apply",
    reassuranceDraftReview:
      "Once you submit, your application goes to that school's own dashboard. They review it and move it forward themselves.",

    journeyTitle: "What happens after you choose",
    backdropCredit:
      "Background photos: Oxford, Toronto and Sydney. See the photo credits.",
    journeyLead:
      "The part most families find hardest is everything between the offer and the first day of class. These are the stages Bridge Knowledge keeps track of for you.",
    stages: JOURNEY_STAGE_COPY.en,

    ctaTitle: "Ready to start?",
    ctaLead:
      "Create an account to save schools and apply. Browsing doesn't need one.",
    ctaPrimary: "Create an account",
    ctaSecondary: "Browse schools",
  },

  ar: {
    // Awaiting a native read (docs/TASKS.md).
    metaTitle: "قارن بين معاهد اللغة الإنجليزية بالخارج",
    eyebrow: "بريدج نولدج",
    title: "ادرس الإنجليزي بالخارج، وأنت فاهم كل خطوة.",
    lead: "قارن بين معاهد اللغة الإنجليزية، وقدّم طلبك بخطوات بسيطة، وتابع كل مرحلة بعدها من عرض القبول إلى أول يوم دراسة.",
    searchLegend: "وين تبي تدرس الإنجليزي؟",
    searchLabel: "ابحث باسم المعهد",
    searchPlaceholder: "جزء من اسم المعهد",
    destinationLabel: "الوجهة",
    anyDestination: "كل الوجهات",
    courseTypeLabel: "نوع الدورة",
    anyCourseType: "كل أنواع الدورات",
    searchButton: "ابحث",
    browseAll: "تصفح كل المعاهد",
    helpMeChoose: "ساعدني أختار",

    statsLabel: "المتوفر في الموقع اليوم",
    // Labels, not counted nouns: "المعاهد" under any figure reads correctly,
    // where "معهد" under 7 is broken Arabic.
    statSchools: "المعاهد",
    statDestinations: "الوجهات",
    statCities: "المدن",
    statCourseTypes: "أنواع الدورات",

    courseTypesTitle: "اختر نوع الدورة اللي يناسبك",
    courseTypesLead:
      "كل معهد يحدد الدورات اللي يقدمها. اختر النوع وتطلع لك بس المعاهد اللي فعلًا تقدمه.",
    courseTypeBlurb: {
      general_english: "طلاقة للحياة اليومية: محادثة واستماع وقراءة وكتابة.",
      intensive_english: "ساعات أكثر في الأسبوع عشان تتقدم أسرع.",
      business_english: "مفردات وأسلوب تواصل يناسب بيئة العمل.",
      english_for_academic_purposes: "تجهزك للدراسة في جامعة تدرّس بالإنجليزي.",
      ielts_preparation: "تدريب منظم للوصول لدرجة الآيلتس اللي تستهدفها.",
      toefl_preparation: "تدريب منظم لاختبار التوفل.",
      junior_programme: "دورات مصممة لطلاب المدارس.",
      private_tuition: "دروس فردية تمشي على سرعتك.",
    },

    destinationsTitle: "وجهات الدراسة",
    destinationsLead:
      "اختر دولة وشوف بعض معاهدها. كل سعر معروض بالعملة اللي يتعامل فيها المعهد نفسه.",
    countriesNav: "الدول",
    viewCountry: (country, count) => `شوف كل معاهد ${country} (${count})`,
    schoolCount: (count) => arabicCount(count, ARABIC_NOUNS.school),
    // The author and licence are names, kept in Latin letters and isolated.
    countryPhotoCredit: (country, author, licence) =>
      `صورة من ${country}: \u2066${author}\u2069، \u2066${licence}\u2069`,
    schoolsIn: (country) => `معاهد ${country}`,
    from: "تبدأ من",

    whyTitle: "ليش تختار بريدج نولدج؟",
    why: [
      {
        title: "احفظ وقارن بسهولة",
        body: "فلتر حسب الوجهة ونوع الدورة، ورتّب حسب السعر، واحفظ المعاهد اللي تعجبك، وبعدها قارن بينها في جدول واحد.",
      },
      {
        title: "أسعار واضحة",
        body: "كل سعر معروض بالعملة التي يحاسب بها المعهد فعلًا، بدون تحويل. وحين يتغيّر سعر الدورة بحسب الموسم، يُعرض بوصفه سعرًا تقديريًا.",
      },
      {
        title: "المعهد نفسه يراجع طلبك",
        body: "طلبك يوصل مباشرة للوحة المعهد، وهم اللي يراجعوه وينقلوه للخطوة الجاية.",
      },
      {
        title: "الاعتمادات بكل وضوح",
        body: "كل اعتماد معروض هو اللي يذكره المعهد عن نفسه. ما نتحقق منه بشكل مستقل، ونوضح هذا في صفحة كل معهد.",
      },
    ],
    reassuranceTitle: "قبل ما تقدّم، اعرف هذا",
    reassuranceDraftReview:
      "بعد ما ترسل طلبك، يوصل مباشرة للوحة المعهد، وهم اللي يراجعونه وينقلونه للخطوة التالية.",

    journeyTitle: "الخطوات بعد ما تختار معهدك",
    backdropCredit:
      "صور الخلفية: أكسفورد وتورونتو وسيدني. اطلع على حقوق الصور.",
    journeyLead:
      "أصعب جزء على أغلب العوائل هو كل ما بين عرض القبول وأول يوم دراسة. هذه هي المراحل التي تتابعها معك بريدج نولدج.",
    stages: JOURNEY_STAGE_COPY.ar,

    ctaTitle: "ابدأ الآن",
    ctaLead: "أنشئ حسابك عشان تحفظ المعاهد وتقدّم طلبك. التصفح ما يحتاج حساب.",
    ctaPrimary: "إنشاء حساب",
    ctaSecondary: "تصفح المعاهد",
  },
} satisfies Record<Locale, HomeCopy>;
