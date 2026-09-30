import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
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
 *   counts, ratings or testimonials. The FAQ answers are written to be
 *   literally true of the code as it stands; if a feature changes, the
 *   answer changes with it.
 * - Arabic is written for Gulf readers (the `saudi-arabic-writing` skill):
 *   plain, warm, no nun al-jama'a on plural verbs, and no em dashes.
 *
 * The English h1 must keep "Study English abroad" and the journey heading
 * "What happens after you choose" — end-to-end tests find the page by them.
 */
export interface HomeCopy {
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
  /** Heading over the school rows for the chosen country. */
  schoolsIn: (country: string) => string;
  from: string;

  whyTitle: string;
  why: { title: string; body: string }[];

  journeyTitle: string;
  journeyLead: string;
  stages: Record<JourneyStage, { label: string; detail: string }>;

  faqTitle: string;
  faq: { q: string; a: string }[];

  ctaTitle: string;
  ctaLead: string;
  ctaPrimary: string;
  ctaSecondary: string;
}

export const HOME_COPY = {
  en: {
    eyebrow: "Bridge Knowledge",
    title: "Study English abroad, without guessing your way through it.",
    lead: "Compare English language schools, apply in a few steps, and follow every stage afterwards — from your offer to your first day of class.",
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
        body: "Every price is shown in the currency the school actually bills in. Never converted, never estimated.",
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

    journeyTitle: "What happens after you choose",
    journeyLead:
      "The part most families find hardest is everything between the offer and the first day of class. These are the stages Bridge Knowledge keeps track of for you.",
    stages: {
      discovery: {
        label: "Find a school",
        detail: "Compare schools, courses and prices in one place.",
      },
      application: {
        label: "Apply",
        detail: "One application, sent straight to the school's own dashboard.",
      },
      acceptance: {
        label: "Offer",
        detail: "Track the school's decision and what it asks for next.",
      },
      visa: {
        label: "Visa",
        detail: "Guidance on the documents your appointment will need.",
      },
      accommodation: {
        label: "Accommodation",
        detail: "Choose from the housing the school itself offers.",
      },
      flight: {
        label: "Flights",
        detail: "Record your travel so arrival details line up.",
      },
      pre_departure: {
        label: "Before you fly",
        detail: "A checklist of what to carry and what to expect.",
      },
      arrival: {
        label: "Arrival",
        detail: "Confirm you've arrived, with a note for anything to remember.",
      },
      study: {
        label: "Study",
        detail: "Your course, your accommodation, your dates, in one place.",
      },
    },

    faqTitle: "Questions families ask",
    faq: [
      {
        q: "Is Bridge Knowledge a school or an agency?",
        a: "Neither. It's an independent platform: you compare the schools listed on it and apply to them directly. The school you apply to reviews your application itself.",
      },
      {
        q: "Can Bridge Knowledge get me a visa?",
        a: "No. A visa is issued by the destination country's government, and no platform can grant one or speed it up. We show the documents an appointment typically asks for, and let you track your appointment alongside your application.",
      },
      {
        q: "Are the accreditations checked?",
        a: "Not by us. Each accreditation on a school's page is what that school reports about itself, and it's labelled that way. If an accreditation matters to your decision, confirm it with the accrediting body.",
      },
      {
        q: "Why are prices in different currencies?",
        a: "Each school prices in the currency it bills in, and we never convert or estimate. When you apply, the price you're quoted is saved with your application, so a later change to the school's prices doesn't change what you were told.",
      },
      {
        q: "Can a parent apply for their child?",
        a: "Yes. A parent can create an account and start an application. Linking a parent's account to a separate student account isn't available yet.",
      },
      {
        q: "What happens after I submit?",
        a: "Your application goes to the school's own dashboard. When they review it, make an offer or ask for documents, the status on your application page changes, and every step is recorded with its date.",
      },
    ],

    ctaTitle: "Ready to start?",
    ctaLead:
      "Create an account to save schools and apply. Browsing doesn't need one.",
    ctaPrimary: "Create an account",
    ctaSecondary: "Browse schools",
  },

  ar: {
    eyebrow: "بريدج نولدج",
    title: "ادرس الإنجليزي بالخارج، وأنت فاهم كل خطوة.",
    lead: "قارن بين معاهد اللغة الإنجليزية، وقدّم طلبك بخطوات بسيطة، وتابع كل مرحلة بعدها من القبول إلى أول يوم دراسة.",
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
        body: "كل سعر معروض بالعملة اللي يتعامل فيها المعهد فعلًا، بدون تحويل ولا تقدير.",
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

    journeyTitle: "الخطوات بعد ما تختار معهدك",
    journeyLead:
      "أصعب جزء على أغلب العوائل هو كل اللي بين القبول وأول يوم دراسة. هذي المراحل اللي يتابعها معك بريدج نولدج.",
    stages: {
      discovery: {
        label: "ابحث عن معهد",
        detail: "قارن بين المعاهد والدورات والأسعار في مكان واحد.",
      },
      application: {
        label: "قدّم طلبك",
        detail: "طلب واحد يوصل مباشرة للوحة المعهد.",
      },
      acceptance: {
        label: "القبول",
        detail: "تابع قرار المعهد والخطوة اللي يطلبها منك بعده.",
      },
      visa: {
        label: "التأشيرة",
        detail: "إرشادات عن المستندات اللي يحتاجها موعد التأشيرة.",
      },
      accommodation: {
        label: "السكن",
        detail: "اختر من خيارات السكن اللي يوفرها المعهد نفسه.",
      },
      flight: {
        label: "الرحلة",
        detail: "سجّل تفاصيل سفرك عشان تتوافق مع موعد وصولك.",
      },
      pre_departure: {
        label: "قبل السفر",
        detail: "قائمة بكل شي تحتاج تجهزه وتتأكد منه قبل ما تسافر.",
      },
      arrival: {
        label: "الوصول",
        detail: "أكّد وصولك، واكتب ملاحظة لأي شي تبي تتذكره.",
      },
      study: {
        label: "الدراسة",
        detail: "دورتك وسكنك ومواعيدك، كلها في مكان واحد.",
      },
    },

    faqTitle: "أسئلة تهم الطلاب وأهاليهم",
    faq: [
      {
        q: "هل بريدج نولدج معهد أو وكالة؟",
        a: "لا هذا ولا ذاك. هي منصة مستقلة تقارن فيها بين المعاهد المعروضة وتقدّم لها مباشرة، والمعهد اللي تقدّم له هو اللي يراجع طلبك بنفسه.",
      },
      {
        q: "هل يقدر بريدج نولدج يطلّع لي التأشيرة؟",
        a: "لا. التأشيرة تصدرها حكومة البلد اللي بتدرس فيه، وما فيه منصة تقدر تمنحها أو تسرّعها. اللي نسويه إننا نوضح لك المستندات اللي يطلبها الموعد عادةً، ونخليك تتابع موعدك مع طلبك.",
      },
      {
        q: "هل الاعتمادات موثّقة؟",
        a: "مو من طرفنا. كل اعتماد في صفحة المعهد هو اللي يذكره المعهد عن نفسه، ونكتبه بهالشكل. إذا الاعتماد مهم في قرارك، تأكد منه عند الجهة المانحة.",
      },
      {
        q: "ليش الأسعار بعملات مختلفة؟",
        a: "كل معهد يسعّر بالعملة اللي يتعامل فيها، وما نحوّل ولا نقدّر أي مبلغ. ولما تقدّم، السعر اللي ينعرض لك ينحفظ مع طلبك، فلو غيّر المعهد أسعاره بعدين ما يتغير اللي قيل لك.",
      },
      {
        q: "هل يقدر ولي الأمر يقدّم عن ولده أو بنته؟",
        a: "نعم، ولي الأمر يقدر يسوي حساب ويبدأ الطلب. أما ربط حساب ولي الأمر بحساب طالب مستقل فما هو متاح للحين.",
      },
      {
        q: "وش يصير بعد ما أرسل طلبي؟",
        a: "طلبك يوصل للوحة المعهد نفسه. ولما يراجعه أو يرسل لك عرض أو يطلب مستندات، تتغير حالة الطلب في صفحتك، وكل خطوة تنحفظ بتاريخها.",
      },
    ],

    ctaTitle: "جاهز تبدأ؟",
    ctaLead: "أنشئ حسابك عشان تحفظ المعاهد وتقدّم طلبك. التصفح ما يحتاج حساب.",
    ctaPrimary: "إنشاء حساب",
    ctaSecondary: "تصفح المعاهد",
  },
} satisfies Record<Locale, HomeCopy>;
