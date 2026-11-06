import type { IconName } from "@/components/ui/icon-paths";
import type { Locale } from "@/lib/locale";

/**
 * The six steps a student sees, from first search to the first day. Each line
 * says what the student can do and what the platform does, nothing more:
 * Bridge Knowledge compares and carries applications; it does not grant visas,
 * take a school's payment or promise a place. The Arabic awaits a native read.
 */
export type JourneyStepKey =
  "find" | "compare" | "quote" | "apply" | "visa" | "arrive";

export type JourneyStepsCopy = {
  title: string;
  lead: string;
  steps: Record<JourneyStepKey, { label: string; detail: string }>;
};

export const JOURNEY_STEP_KEYS: readonly JourneyStepKey[] = [
  "find",
  "compare",
  "quote",
  "apply",
  "visa",
  "arrive",
];

/** Where a step leads, when there is a public page for it. */
export const JOURNEY_STEP_HREF: Partial<Record<JourneyStepKey, string>> = {
  find: "/schools",
  compare: "/compare",
  visa: "/visa",
};

export const JOURNEY_STEP_ICON: Record<JourneyStepKey, IconName> = {
  find: "search",
  compare: "sliders-horizontal",
  quote: "book-open",
  apply: "graduation-cap",
  visa: "calendar",
  arrive: "map-pin",
};

const en: JourneyStepsCopy = {
  title: "Six steps, from search to first day",
  lead: "This is the path most students take. You can stop at any step, and nothing is sent until you press apply.",
  steps: {
    find: {
      label: "Find",
      detail:
        "Search by country, city and course type. Every price is the school's own, in its own currency.",
    },
    compare: {
      label: "Compare",
      detail:
        "Save schools and see them side by side: prices, lessons, length, level, and what each school says about itself.",
    },
    quote: {
      label: "Quote",
      detail:
        "Choose your course and your weeks. The quote updates as you choose, and lists tuition, any enrolment fee and accommodation one by one.",
    },
    apply: {
      label: "Apply",
      detail:
        "Send your application to the school's own dashboard, and follow its status and each next step in one place.",
    },
    visa: {
      label: "Visa",
      detail:
        "We point you to the documents your destination asks for. Bridge Knowledge does not grant or approve visas.",
    },
    arrive: {
      label: "Arrive",
      detail:
        "Keep your arrival details, your accommodation and your first-day notes together with your application.",
    },
  },
};

const ar: JourneyStepsCopy = {
  title: "ست خطوات من البحث إلى اليوم الأول",
  lead: "هذا هو الطريق الذي يسلكه معظم الطلاب. تستطيع التوقف عند أي خطوة، ولا يُرسل شيء حتى تضغط على تقديم الطلب.",
  steps: {
    find: {
      label: "ابحث",
      detail:
        "ابحث بحسب الدولة والمدينة ونوع الدورة. كل سعر هو سعر المعهد نفسه بعملته.",
    },
    compare: {
      label: "قارن",
      detail:
        "احفظ المعاهد وشاهدها جنبا إلى جنب: الأسعار والحصص والمدة والمستوى، وما يقوله كل معهد عن نفسه.",
    },
    quote: {
      label: "السعر",
      detail:
        "اختر دورتك وعدد أسابيعك. يتغير عرض السعر وأنت تختار، ويذكر الدراسة ورسوم التسجيل والسكن بندا بندا.",
    },
    apply: {
      label: "الطلب",
      detail:
        "أرسل طلبك إلى لوحة المعهد نفسه، وتابع حالته وكل خطوة تالية في مكان واحد.",
    },
    visa: {
      label: "التأشيرة",
      detail:
        "نرشدك إلى المستندات التي تطلبها وجهتك. بريدج نولدج لا تمنح التأشيرات ولا توافق عليها.",
    },
    arrive: {
      label: "الوصول",
      detail: "احتفظ بتفاصيل وصولك وسكنك وملاحظات يومك الأول مع طلبك.",
    },
  },
};

export const JOURNEY_STEPS_COPY: Record<Locale, JourneyStepsCopy> = { en, ar };
