import type { Locale } from "@/lib/locale";

/**
 * Words for the school page sections that sit beside the original five
 * (overview, courses, accommodation, about): entry requirements and start
 * dates, accreditation, the city, questions, and related schools (D-0030
 * family; docs/design/V2_DIRECTION.md). Nothing here states a fact about one
 * school: those come from the catalogue, and a missing one is said to be
 * missing. The Arabic is awaiting a native read.
 */
export type SchoolExtraCopy = {
  nav: {
    requirements: string;
    accreditation: string;
    city: string;
    faq: string;
  };
  requirements: {
    heading: string;
    intro: string;
    level: string;
    age: string;
    notPublished: string;
    ageRange: (min: number | null, max: number | null) => string;
    startDatesHeading: string;
    startDates: string;
    startDatesLink: string;
    placement: string;
    placementYes: string;
    placementNo: string;
    documents: string;
    note: string;
    startDatesNote: string;
  };
  accreditation: {
    heading: string;
    intro: string;
    checkedHeading: string;
    kindQuality: string;
    kindRegistration: string;
    registrationNumber: string;
    registerShows: string;
    checkedOn: (date: string) => string;
    registerLink: string;
    claimHeading: string;
    claimBody: string;
    none: string;
  };
  city: {
    heading: string;
    body: (city: string, country: string) => string;
    link: (city: string) => string;
  };
  links: {
    heading: string;
    website: string;
    noWebsite: string;
    sourceNote: string;
  };
  faq: {
    heading: string;
    items: { q: string; a: string }[];
  };
  related: {
    heading: string;
    lead: (city: string) => string;
    seeAll: string;
  };
};

const en: SchoolExtraCopy = {
  nav: {
    requirements: "Requirements",
    accreditation: "Accreditation",
    city: "The city",
    faq: "Questions",
  },
  requirements: {
    heading: "Entry requirements and start dates",
    intro:
      "What each course asks of a student, as the school published it. Where the school has not said, we say so rather than guess.",
    level: "English level",
    age: "Age",
    notPublished: "Not published by the school",
    ageRange: (min, max) =>
      min !== null && max !== null
        ? `${min} to ${max}`
        : min !== null
          ? `${min} and over`
          : max !== null
            ? `Up to ${max}`
            : "Not published by the school",
    startDatesHeading: "Start dates",
    startDates:
      "Start dates are not listed here. See the school's own page for dates.",
    startDatesLink: "The school's own page",
    placement: "Placement test",
    placementYes: "Required",
    placementNo: "Not required",
    documents: "Documents",
    note: "Note from the school",
    startDatesNote:
      "Dates the school published. Confirm the one you want with the school before you book.",
  },
  accreditation: {
    heading: "Accreditation and registration",
    intro:
      "Each entry is marked as the school's own statement, or as checked against the issuing body's register.",
    checkedHeading: "Checked against the issuing body's register",
    kindQuality:
      "Quality accreditation entry: a quality scheme or membership body",
    kindRegistration:
      "Government registration: permission to enrol international students, not a quality measure",
    registrationNumber: "Registration number",
    registerShows: "What the register shows",
    checkedOn: (date) => `Checked on ${date}`,
    registerLink: "Open the register entry",
    claimHeading: "Reported by this school",
    claimBody:
      "The school says so. We have not confirmed these against a register, so treat them as the school's own statement.",
    none: "This school has not reported any accreditation.",
  },
  city: {
    heading: "The city",
    body: (city, country) =>
      `This school is in ${city}, ${country}. See the other schools there, with their prices side by side.`,
    link: (city) => `Schools in ${city}`,
  },
  links: {
    heading: "From the school itself",
    website: "Visit the school's own website",
    noWebsite: "The school has not given a website address.",
    sourceNote:
      "Prices, courses and accreditation are supplied by the school. The school's own website is the place to check them.",
  },
  faq: {
    heading: "Questions students ask",
    items: [
      {
        q: "Are these prices final?",
        a: "They are the prices the school published, in the school's own currency, and they may change. We never convert them. The school confirms the final amount when it accepts your application.",
      },
      {
        q: "Does Bridge Knowledge check the accreditation?",
        a: "Accreditations are reported by the school. Where we have looked an entry up in the issuing body's own register, that school's page says so, with the date and a link. We do not describe any of it as an approval.",
      },
      {
        q: "Is my application sent straight to the school?",
        a: "Yes. The application goes to the school's own dashboard and they decide. Bridge Knowledge is an independent platform: it does not grant visas or issue government approvals.",
      },
      {
        q: "What does 'from' mean next to a price?",
        a: "It is the lowest price among this school's published courses, and the unit beside it (per week or per course) tells you what the amount covers. Your own course and length decide your total.",
      },
    ],
  },
  related: {
    heading: "Other schools to compare",
    lead: (city) =>
      `More schools in ${city}. Save two or more to compare them side by side.`,
    seeAll: "See all schools",
  },
};

const ar: SchoolExtraCopy = {
  nav: {
    requirements: "الشروط",
    accreditation: "الاعتمادات",
    city: "المدينة",
    faq: "أسئلة",
  },
  requirements: {
    heading: "شروط القبول وتواريخ البدء",
    intro:
      "ما تطلبه كل دورة من الطالب كما نشره المعهد. وحيث لم يذكر المعهد شيئًا نقول ذلك بدل أن نخمّن.",
    level: "مستوى اللغة الإنجليزية",
    age: "العمر",
    notPublished: "لم ينشره المعهد",
    ageRange: (min, max) =>
      min !== null && max !== null
        ? `من ${min} إلى ${max}`
        : min !== null
          ? `${min} فأكثر`
          : max !== null
            ? `حتى ${max}`
            : "لم ينشره المعهد",
    startDatesHeading: "تواريخ البدء",
    startDates:
      "تواريخ البدء غير مدرجة هنا. راجع صفحة المعهد نفسه لمعرفة التواريخ.",
    startDatesLink: "صفحة المعهد",
    placement: "اختبار تحديد المستوى",
    placementYes: "مطلوب",
    placementNo: "غير مطلوب",
    documents: "المستندات",
    note: "ملاحظة من المعهد",
    startDatesNote:
      "تواريخ نشرها المعهد. أكّد التاريخ الذي تريده مع المعهد قبل أن تحجز.",
  },
  accreditation: {
    heading: "الاعتمادات والتسجيل",
    intro:
      "كل جهة هنا إما يذكرها المعهد بنفسه، وإما راجعناها في سجل الجهة المانحة. ونبيّن ذلك عند كل جهة.",
    checkedHeading: "راجعناها في سجل الجهة المانحة",
    kindQuality: "جودة التعليم: جهة معنية بالجودة، أو عضوية فيها",
    kindRegistration:
      "تسجيل حكومي: إذن بقبول الطلاب الدوليين، وليس مقياسًا للجودة",
    registrationNumber: "رقم التسجيل",
    registerShows: "ما يظهر في السجل",
    checkedOn: (date) => `تمت المراجعة في ${date}`,
    registerLink: "افتح السجل",
    claimHeading: "ما ذكره هذا المعهد",
    claimBody: "هذه أقوال المعهد، ولم نراجعها في أي سجل.",
    none: "لم يذكر هذا المعهد الاعتمادات التي يحملها.",
  },
  city: {
    heading: "المدينة",
    body: (city, country) =>
      `هذا المعهد في ${city}، ${country}. شاهد بقية المعاهد هناك مع أسعارها جنبًا إلى جنب.`,
    link: (city) => `المعاهد في ${city}`,
  },
  links: {
    heading: "من المعهد نفسه",
    website: "زر موقع المعهد",
    noWebsite: "لم يذكر المعهد عنوان موقع.",
    sourceNote:
      "الأسعار والدورات والاعتمادات يقدمها المعهد. وموقعه هو المكان المناسب للتأكد منها.",
  },
  faq: {
    heading: "أسئلة يسألها الطلاب",
    items: [
      {
        q: "هل هذه الأسعار نهائية؟",
        a: "هي الأسعار التي نشرها المعهد بعملته، وقد تتغير. ولا نحوّلها أبدًا. ويؤكد المعهد المبلغ النهائي عند قبول طلبك.",
      },
      {
        q: "هل يتحقق بريدج نولدج من الاعتمادات؟",
        a: "الاعتمادات المعروضة يذكرها المعهد. وحيث بحثنا عن جهة في سجل الجهة المانحة نفسه، تقول صفحة ذلك المعهد ذلك مع التاريخ ورابط. ولا نقدّم أيًّا منها على أنه إقرار منا.",
      },
      {
        q: "هل يصل طلبي إلى المعهد مباشرة؟",
        a: "نعم. يصل الطلب إلى لوحة المعهد نفسه وهو من يقرر. بريدج نولدج منصة مستقلة: لا تمنح تأشيرات ولا تصدر موافقات حكومية.",
      },
      {
        q: "ماذا تعني كلمة «ابتداءً من» بجانب السعر؟",
        a: "هي أقل سعر بين الدورات المنشورة لهذا المعهد، والوحدة بجانبه (في الأسبوع أو للدورة) تبيّن ما يغطيه المبلغ. أما إجمالي ما ستدفعه فتحدده دورتك ومدتها.",
      },
    ],
  },
  related: {
    heading: "معاهد أخرى للمقارنة",
    lead: (city) =>
      `معاهد أخرى في ${city}. احفظ معهدين أو أكثر لتقارنها جنبًا إلى جنب.`,
    seeAll: "عرض كل المعاهد",
  },
};

export const SCHOOL_EXTRA_COPY: Record<Locale, SchoolExtraCopy> = { en, ar };
