import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import type { Locale } from "@/lib/locale";
import type { Notice, Unknown } from "@/server/services/sales-advisor.service";
import type { MissingField } from "@/server/domain/sales-advisor";

/**
 * All words on the advisor page, in both languages. The Arabic follows the
 * product's register and has NOT been read by a native speaker; every string
 * is on the list in `docs/TASKS.md`.
 *
 * Nothing here promises anything. The advisor shortlists schools from the
 * catalogue; it does not apply, book, or guarantee a place.
 */
const en = {
  metaTitle: "Find a school with the advisor",
  metaDescription:
    "Tell us your destination, budget and course, and the advisor shortlists schools from the catalogue. It does not apply for you, book or promise a place.",
  title: "Tell us what you need, and we'll shortlist schools",
  lead: "Answer what you can. The advisor looks only at the schools and courses published on Bridge Knowledge and shows why each one fits. It does not apply for you, book anything, or promise a place.",
  form: {
    country: "Where do you want to study?",
    anyCountry: "Choose a country",
    courseType: "What kind of course?",
    anyCourse: "Not sure yet",
    level: "Your English level now",
    anyLevel: "Not sure yet",
    budget: "Most you want to pay (whole amount)",
    budgetHint: "Per week, in the currency you choose. Nothing is converted.",
    currency: "Currency",
    anyCurrency: "No budget",
    weeks: "How many weeks?",
    // The "(optional)" mark on the label says it (D-0058); no hint is needed.
    weeksHint: "",
    age: "Your age",
    ageHint: "Some courses have age limits.",
    start: "When would you like to start?",
    startHint:
      "Start dates are not in our catalogue, so we cannot match them.",
    goals: "Anything else we should know?",
    goalsHint:
      "Read only to see whether a person should help you. It is not saved.",
    submit: "Shortlist schools",
    submitting: "Looking…",
    needCountry: "Choose a country first.",
    badBudget: "Enter a whole number and choose a currency.",
  },
  results: {
    heading: "Your shortlist",
    needMore: "We need a little more to start",
    needMoreBody: "Tell us at least where you want to study.",
    noMatch: "No school fits all of that",
    noMatchBody:
      "Nothing in the catalogue matches every answer. This is what would change it:",
    relax: (dropped: string, count: number) =>
      count === 0
        ? `Without ${dropped}, there would still be no school.`
        : count === 1
          ? `Without ${dropped}: 1 school.`
          : `Without ${dropped}: ${count} schools.`,
    dropped: {
      budget: "your budget",
      level: "your English level",
      courseType: "the course type",
    },
    excludedHeading: "Left out",
    excluded: (name: string, reason: "age" | "duration") =>
      reason === "age"
        ? `${name}: your age is outside what its courses accept.`
        : `${name}: its courses do not cover the length you asked for.`,
    whyHeading: "Why it may suit you",
    unknownHeading: "Not known",
    accreditations: "Accreditations the school lists (not verified by us)",
    none: "none listed",
    from: "From",
    view: "View this school",
    wording: {
      template: "Plain summary from the catalogue.",
      model: "Wording by an AI model, checked against the catalogue.",
    },
    mock: "Test wording, not a real model.",
    unavailable: {
      paused:
        "The advisor is paused right now. You can still search every school.",
      disabled:
        "The advisor is switched off right now. You can still search every school.",
      not_implemented: "The advisor is not available yet.",
      cancelled: "That request was stopped. Please try again.",
    },
    browse: "Browse all schools",
    person:
      "Some of what you wrote needs a person, not the advisor: visas, payments, refunds, complaints, guarantees and the status of an application. Please contact us so a person can help.",
    errors: {
      validation: "Some answers were not valid. Check them and try again.",
      rate: "Too many requests. Wait a few minutes and try again.",
      generic: "The advisor could not answer. Nothing was changed. Try again.",
    },
  },
  questions: {
    country: "Which country do you want to study in?",
    courseType: "What kind of course do you want?",
    level: "What is your English level now?",
    budget: "What is the most you want to pay, and in which currency?",
    startMonth: "When would you like to start?",
  } satisfies Record<MissingField, string>,
  notices: {
    catalogue_listing_not_verification:
      "These are schools listed on Bridge Knowledge. Listing is not a recommendation by an authority, and we do not verify what schools report about themselves.",
    start_dates_not_in_catalogue:
      "Start dates and places left are not in our catalogue. Ask the school before you decide.",
    no_currency_conversion:
      "Your budget is compared only with schools that charge in the same currency. We do not convert money.",
    no_model_connected:
      "No AI model is connected, so this summary is built directly from the catalogue.",
    model_wording_rejected:
      "An AI model's wording was set aside because it did not match the catalogue, so the plain summary is shown.",
    model_failed:
      "The AI model could not be used just now, so the plain summary is shown.",
  } satisfies Record<Notice, string>,
  unknowns: {
    start_dates: "Start dates and availability",
    level_not_given: "Whether your level is accepted (you did not say)",
    price_unit: "What the price covers",
  } satisfies Record<Unknown, string>,
  match: {
    country: "In the country you chose",
    course_type: "Offers the course type you chose",
    levelOpen: "No minimum English level",
    levelMin: (level: string) => `Accepts your level (minimum ${level})`,
    budget: (price: string, budget: string, unit: string) =>
      `Lowest published price ${price} ${unit}; your budget is ${budget}`,
    duration: (weeks: number) => `Has courses covering ${weeks} weeks`,
  },
  units: {
    per_week: "per week",
    per_course: "per course",
    per_night: "per night",
  } as Record<string, string>,
};

export type AdvisorCopy = typeof en;

const ar: AdvisorCopy = {
  metaTitle: "ابحث عن معهد مع المساعد الذكي",
  metaDescription:
    "أخبرنا بوجهتك وميزانيتك ونوع الدورة، ويقترح المساعد الذكي معاهد من الكتالوج. لا يقدّم طلبًا عنك ولا يحجز ولا يعد بمقعد.",
  title: "قل لنا وش تحتاج، ونرشّح لك معاهد",
  lead: "جاوب على اللي تقدر عليه. المساعد الذكي يشوف بس المعاهد والدورات المنشورة في بريدج نولدج ويوضح ليش كل واحد يناسبك. ما يقدّم عنك ولا يحجز ولا يوعدك بمقعد.",
  form: {
    country: "وين تبي تدرس؟",
    anyCountry: "اختر البلد",
    courseType: "أي نوع دورة؟",
    anyCourse: "لم أحدد بعد",
    level: "مستواك في الإنجليزي الحين",
    anyLevel: "لم أحدد بعد",
    budget: "أعلى مبلغ تبي تدفعه (رقم صحيح)",
    budgetHint: "في الأسبوع، بالعملة اللي تختارها. ما نحوّل شي.",
    currency: "العملة",
    anyCurrency: "بدون ميزانية",
    weeks: "كم أسبوع؟",
    weeksHint: "",
    age: "عمرك",
    ageHint: "بعض الدورات لها حدود عمر.",
    start: "متى تبي تبدأ؟",
    startHint: "مواعيد البدء مو في الكتالوج، فما نقدر نطابقها.",
    goals: "فيه شي ثاني لازم نعرفه؟",
    goalsHint: "نقرأه بس عشان نعرف إذا تحتاج شخص يساعدك. ما ينحفظ.",
    submit: "رشّح لي معاهد",
    submitting: "جارٍ البحث…",
    needCountry: "اختر البلد أولًا.",
    badBudget: "اكتب رقمًا صحيحًا واختر العملة.",
  },
  results: {
    heading: "ترشيحاتك",
    needMore: "نحتاج شوي معلومات عشان نبدأ",
    needMoreBody: "قل لنا على الأقل وين تبي تدرس.",
    noMatch: "ما فيه معهد يناسب كل هذا",
    noMatchBody:
      "ما فيه شي في الكتالوج يطابق كل إجاباتك. هذا اللي يغيّر النتيجة:",
    relax: (dropped: string, count: number) =>
      count === 0
        ? `بدون ${dropped} لا يوجد معهد أيضًا.`
        : `بدون ${dropped}: ${arabicCount(count, ARABIC_NOUNS.school)}.`,
    dropped: {
      budget: "ميزانيتك",
      level: "مستواك في الإنجليزي",
      courseType: "نوع الدورة",
    },
    excludedHeading: "مستبعد",
    excluded: (name: string, reason: "age" | "duration") =>
      reason === "age"
        ? `${name}: عمرك خارج اللي تقبله دوراته.`
        : `${name}: دوراته ما تغطي المدة اللي طلبتها.`,
    whyHeading: "ليش ممكن يناسبك",
    unknownHeading: "غير معروف",
    accreditations: "الاعتمادات اللي يذكرها المعهد (ما نتحقق منها)",
    none: "ما ذكر شي",
    from: "من",
    view: "شوف المعهد",
    wording: {
      template: "ملخص بسيط من الكتالوج.",
      model: "صياغة من نموذج ذكاء اصطناعي، ومراجعة مقابل الكتالوج.",
    },
    mock: "صياغة تجريبية، مو نموذج حقيقي.",
    unavailable: {
      paused: "المساعد الذكي متوقف مؤقتًا. تقدر تبحث في كل المعاهد.",
      disabled: "المساعد الذكي معطّل حاليًا. تقدر تبحث في كل المعاهد.",
      not_implemented: "المساعد الذكي مو متاح للحين.",
      cancelled: "تم إيقاف هذا الطلب. جرّب مرة ثانية.",
    },
    browse: "تصفح كل المعاهد",
    person:
      "جزء مما كتبته يحتاج شخص مو المساعد الذكي: التأشيرات والدفع والاسترداد والشكاوى والضمانات وحالة الطلب. تواصل معنا عشان يساعدك شخص.",
    errors: {
      validation: "بعض الإجابات مو صحيحة. راجعها وجرّب مرة ثانية.",
      rate: "طلبات كثيرة. انتظر دقائق وجرّب مرة ثانية.",
      generic: "المساعد الذكي ما قدر يجاوب. ما تغيّر شي. جرّب مرة ثانية.",
    },
  },
  questions: {
    country: "في أي بلد تبي تدرس؟",
    courseType: "أي نوع دورة تبي؟",
    level: "وش مستواك في الإنجليزي الحين؟",
    budget: "كم أعلى مبلغ تبي تدفعه، وبأي عملة؟",
    startMonth: "متى تبي تبدأ؟",
  },
  notices: {
    catalogue_listing_not_verification:
      "هذي معاهد معروضة في بريدج نولدج. العرض مو توصية من جهة رسمية، وما نتحقق مما تذكره المعاهد عن نفسها.",
    start_dates_not_in_catalogue:
      "مواعيد البدء والمقاعد المتبقية مو في الكتالوج. اسأل المعهد قبل ما تقرر.",
    no_currency_conversion:
      "نقارن ميزانيتك بس بالمعاهد اللي تحاسب بنفس العملة. ما نحوّل الفلوس.",
    no_model_connected:
      "ما فيه نموذج ذكاء اصطناعي متصل، فهذا الملخص مبني مباشرة من الكتالوج.",
    model_wording_rejected:
      "استبعدنا صياغة نموذج الذكاء الاصطناعي لأنها ما طابقت الكتالوج، فنعرض الملخص البسيط.",
    model_failed:
      "ما قدرنا نستخدم نموذج الذكاء الاصطناعي الحين، فنعرض الملخص البسيط.",
  },
  unknowns: {
    start_dates: "مواعيد البدء والتوفر",
    level_not_given: "هل يقبل مستواك (ما ذكرته)",
    price_unit: "وش يغطي السعر",
  },
  match: {
    country: "في البلد اللي اخترته",
    course_type: "يقدّم نوع الدورة اللي اخترته",
    levelOpen: "بدون حد أدنى لمستوى الإنجليزي",
    levelMin: (level: string) => `يقبل مستواك (الحد الأدنى ${level})`,
    budget: (price: string, budget: string, unit: string) =>
      `أقل سعر منشور ${price} ${unit}؛ ميزانيتك ${budget}`,
    duration: (weeks: number) =>
      `لديه دورات تغطي ${arabicCount(weeks, ARABIC_NOUNS.week)}`,
  },
  units: {
    per_week: "في الأسبوع",
    per_course: "للدورة",
    per_night: "في الليلة",
  },
};

export const ADVISOR_COPY: Record<Locale, AdvisorCopy> = { en, ar };
