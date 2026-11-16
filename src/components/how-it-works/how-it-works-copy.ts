import { JOURNEY_STAGE_COPY } from "@/components/journey/journey-stage-copy";
import type { Locale } from "@/lib/locale";

/**
 * Every word on `/how-it-works`, in both product locales. The stage list is
 * not here: it is `JOURNEY_STAGE_COPY`, shared with the homepage.
 *
 * Two rules bind this file, and neither is tone:
 *
 * - `docs/SECURITY.md` / `bridge-design` section 5. This page may say what the
 *   platform does and does not do, so every sentence below is checked against
 *   the code it describes (the people section against D-0023, D-0026 and
 *   D-0027). No visa promise, no "verified" accreditation, no count, rating or
 *   testimonial. `tests/unit/how-it-works-render.test.tsx` keeps the required
 *   statements in and a list of banned claims out, in both languages.
 * - Arabic is for Gulf readers: plain and warm, no em dashes.
 *
 * The FAQ lives here and not on the homepage (D-0030). It was moved with its
 * wording, apart from one answer that stopped being true: parent accounts can
 * now link to a student's (D-0023), so it no longer says they cannot.
 */
export interface HowItWorksCopy {
  metaTitle: string;
  metaDescription: string;

  eyebrow: string;
  title: string;
  lead: string;

  journeyTitle: string;
  journeyLead: string;

  doesTitle: string;
  doesLead: string;
  weDo: string;
  weDoItems: string[];
  weDoNot: string;
  weDoNotItems: string[];

  peopleTitle: string;
  peopleLead: string;
  parents: { title: string; items: string[] };
  agents: { title: string; items: string[] };

  faqTitle: string;
  faq: { q: string; a: string }[];
}

export const HOW_IT_WORKS_COPY = {
  en: {
    metaTitle: "How it works",
    metaDescription:
      "What Bridge Knowledge does and does not do, the stages of an application, and how a parent is linked to a student.",

    eyebrow: "How it works",
    title: "From first search to first day of class",
    lead: "Bridge Knowledge helps you compare English language schools, apply, and keep track of each stage that follows. This page says what that means, and what it does not.",

    journeyTitle: "The stages we keep track of",
    journeyLead:
      "These are the stages your application page records, from choosing a school to starting your course. You record some of them yourself. Others move when the school decides.",

    doesTitle: "What Bridge Knowledge does and does not do",
    doesLead:
      "A platform that helps with a decision this big should be plain about its limits.",
    weDo: "What we do",
    weDoItems: [
      "List schools and courses with the details and prices that each school publishes.",
      "Send your application to the school's own dashboard, where the school reviews it and decides.",
      "Record each step of your application with its date.",
      "Show the documents a visa appointment usually asks for, and let you note your appointment date.",
    ],
    weDoNot: "What we do not do",
    weDoNotItems: [
      "We are an independent platform, not a school or an agency, and not a government authority. We do not issue visas or give government approvals, and we cannot speed either up.",
      "We do not set or change prices. Each price is the school's own, in the currency that school bills in, and is never converted.",
      "Accreditations are reported by the school. Where we have checked one against the issuing body's own register, the school's page says so, with the date and a link. We do not describe any of it as an approval.",
      "We do not book flights or take payments. The flight search is a demonstration and says so. Fees are paid to the school directly.",
    ],

    peopleTitle: "Parents: the student decides",
    peopleLead:
      "A parent is linked to a student only when the student accepts. Until then they see nothing about the student. Counsellor and agency accounts are paused for now.",
    parents: {
      title: "For parents",
      items: [
        "Ask to link to your child's student account from your dashboard, using the email address on it.",
        "The link starts only once the student accepts. After that you see that student's applications and can apply for them.",
        "The student can remove the link whenever they want, and your access to their applications ends straight away.",
        "You can also start an application from your own account, without linking.",
      ],
    },
    agents: {
      title: "For agents",
      items: [
        "Ask a student to let you represent them, using the student's email address.",
        "Once the student accepts, you can start applications for them from any school's page.",
        "You see only the applications you start, never the student's others. When the student removes you, you lose access to those applications straight away.",
      ],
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
        a: "Only where a school's page says so. Accreditations are reported by the school. Where we have checked one against the issuing body's own register, the school's page says so, with the date and a link. If an accreditation matters to your decision, confirm it with the accrediting body.",
      },
      {
        q: "Why are prices in different currencies?",
        a: "Each school prices in the currency it bills in, and we never convert or estimate. When you apply, the price you're quoted is saved with your application, so a later change to the school's prices doesn't change what you were told.",
      },
      {
        q: "Can a parent apply for their child?",
        a: "Yes. A parent can create an account and start an application, or link to the student's own account. The student has to accept the link first.",
      },
      {
        q: "What happens after I submit?",
        a: "Your application goes to the school's own dashboard. When they review it, make an offer or ask for documents, the status on your application page changes, and every step is recorded with its date.",
      },
    ],
  },

  ar: {
    metaTitle: "كيف نشتغل",
    metaDescription:
      "وش تسوي بريدج نولدج ووش ما تسويه، ومراحل الطلب، وكيف يتربط ولي الأمر بحساب الطالب.",

    eyebrow: "كيف نشتغل",
    title: "من أول بحث إلى أول يوم دراسة",
    lead: "بريدج نولدج تساعدك تقارن بين معاهد اللغة الإنجليزية، وتقدّم طلبك، وتتابع كل مرحلة بعده. هذي الصفحة توضح وش يعني هذا، ووش ما يعنيه.",

    journeyTitle: "المراحل اللي نتابعها معك",
    journeyLead:
      "هذي المراحل اللي تسجّلها صفحة طلبك، من اختيار المعهد إلى بداية دراستك. بعضها تسجّله أنت بنفسك، وبعضها يتحرك لما يقرر المعهد.",

    doesTitle: "وش تسوي بريدج نولدج ووش ما تسويه",
    doesLead: "منصة تساعدك في قرار بهالحجم لازم تكون واضحة في حدودها.",
    weDo: "اللي نسويه",
    weDoItems: [
      "نعرض المعاهد والدورات بالتفاصيل والأسعار اللي ينشرها كل معهد.",
      "نوصّل طلبك للوحة المعهد نفسه، وهو اللي يراجعه ويقرر.",
      "نسجّل كل خطوة في طلبك بتاريخها.",
      "نوضح المستندات اللي يطلبها موعد التأشيرة عادةً، وتقدر تسجّل تاريخ موعدك.",
    ],
    weDoNot: "اللي ما نسويه",
    weDoNotItems: [
      "نحن منصة مستقلة وليست جهة حكومية، ولا معهد ولا وكالة. ما نمنح التأشيرات ولا نصدر أي موافقات حكومية، وما نقدر نسرّع أي واحد منها.",
      "ما نحدد الأسعار ولا نغيّرها. كل سعر هو سعر المعهد نفسه، بالعملة اللي يتعامل فيها، وما نحوّله لعملة ثانية.",
      "الاعتمادات يذكرها المعهد. وحيث راجعنا جهة منها في سجل الجهة المانحة نفسه، تذكر صفحة المعهد ذلك، مع تاريخ المراجعة ورابط السجل. ولا نقدّم أيًّا منها على أنه إقرار منا.",
      "ما نحجز رحلات ولا نستلم مدفوعات. بحث الرحلات تجريبي وهو يوضح هذا، والرسوم تدفعها للمعهد مباشرة.",
    ],

    peopleTitle: "ولي الأمر: القرار للطالب",
    peopleLead:
      "ما يتربط ولي أمر بحساب طالب إلا إذا وافق الطالب. وقبلها ما يشوف أي شي عنه. وحسابات المستشارين التعليميين والوكالات موقوفة مؤقتًا.",
    parents: {
      title: "لأولياء الأمور",
      items: [
        "اطلب الربط بحساب ولدك أو بنتك كطالب من لوحتك، بالبريد الإلكتروني المسجّل فيه.",
        "ما يبدأ الربط إلا لما يوافق الطالب. بعدها تشوف طلباته وتقدر تقدّم عنه.",
        "الطالب يقدر يشيل الربط متى ما يبي، وتنقطع صلاحيتك على طلباته فورًا.",
        "وتقدر بعد تبدأ طلب من حسابك مباشرة، بدون ربط.",
      ],
    },
    agents: {
      title: "للمستشارين التعليميين والوكالات",
      items: [
        "اطلب من الطالب يسمح لك تمثّله، بالبريد الإلكتروني حقه.",
        "أول ما يوافق الطالب، تقدر تبدأ طلبات باسمه من صفحة أي معهد.",
        "تشوف بس الطلبات اللي بدأتها أنت، مو باقي طلباته. ولما يشيلك الطالب، تنقطع صلاحيتك على هذي الطلبات فورًا.",
      ],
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
        q: "هل يراجع بريدج نولدج الاعتمادات؟",
        a: "فقط حيث تذكر صفحة المعهد ذلك. الاعتمادات يذكرها المعهد. وحيث راجعنا جهة منها في سجل الجهة المانحة نفسه، تذكر صفحة المعهد ذلك، مع تاريخ المراجعة ورابط السجل. وإذا كانت إحدى هذه الجهات مهمة في قرارك، فتأكد منها لدى الجهة المانحة.",
      },
      {
        q: "ليش الأسعار بعملات مختلفة؟",
        a: "كل معهد يسعّر بالعملة اللي يتعامل فيها، وما نحوّل ولا نقدّر أي مبلغ. ولما تقدّم، السعر اللي ينعرض لك ينحفظ مع طلبك، فلو غيّر المعهد أسعاره بعدين ما يتغير اللي قيل لك.",
      },
      {
        q: "هل يقدر ولي الأمر يقدّم عن ولده أو بنته؟",
        a: "نعم، ولي الأمر يقدر يسوي حساب ويبدأ الطلب، أو يربط حسابه بحساب الطالب نفسه. بس لازم الطالب يوافق على الربط أول.",
      },
      {
        q: "وش يصير بعد ما أرسل طلبي؟",
        a: "طلبك يوصل للوحة المعهد نفسه. ولما يراجعه أو يصدر لك عرض قبول أو يطلب مستندات، تتغير حالة الطلب في صفحتك، وكل خطوة تنحفظ بتاريخها.",
      },
    ],
  },
} satisfies Record<Locale, HowItWorksCopy>;

/**
 * Every sentence the page can show in a language, as a flat list: the copy
 * above plus the shared stage copy. The compliance test reads this, so a
 * string added to the page is checked without anyone remembering to list it.
 */
export function collectHowItWorksText(locale: Locale): string[] {
  const found: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") found.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object")
      Object.values(value).forEach(walk);
  };
  walk(HOW_IT_WORKS_COPY[locale]);
  walk(JOURNEY_STAGE_COPY[locale]);
  return found;
}
