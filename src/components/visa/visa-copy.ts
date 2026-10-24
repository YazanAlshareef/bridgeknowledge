import type { Locale } from "@/lib/locale";

/**
 * Words on the visa guidance page (D-0049), both languages. The Arabic has had
 * no native read (BLK-013). Nothing here predicts, promises or implies a visa
 * decision, and the page never says Bridge Knowledge is an authority.
 */
const en = {
  metaTitle: "Visa guidance",
  metaDescription:
    "General visa guidance with its source named. If we have no checked source for your question, we say so. Bridge Knowledge is not a government authority and does not grant visas.",
  title: "Visa guidance",
  lead: "We share what our team has checked against an official source, and we name the source. If we have no checked source for your question, we say so.",
  form: {
    question: "Your question",
    questionHint:
      "General questions only. Please do not include passport numbers or the details of a personal case.",
    submit: "Ask",
    submitting: "Looking…",
    tooShort: "Write a little more so we can help.",
  },
  answer: {
    heading: "What we found",
    verified: (date: string) => `Checked on ${date}`,
    source: "Official source",
    noSource:
      "We do not have a checked source for this yet, so we will not guess. Please ask the official immigration authority of the country you plan to study in.",
    needsPerson:
      "This sounds like a matter for a person, such as a refusal or legal advice. We cannot advise on it here. Please contact the official authority or a qualified immigration adviser.",
    supportLink: "Ask our team a different question",
    unavailable: {
      disabled: "This service is switched off at the moment.",
      paused: "This service is paused at the moment.",
      not_implemented: "This service is not available yet.",
      cancelled: "That request was cancelled.",
    },
    errors: {
      rate: "Too many questions just now. Please try again in a few minutes.",
      generic:
        "Something went wrong and nothing was answered. Please try again.",
    },
  },
};

const ar: typeof en = {
  metaTitle: "إرشادات التأشيرة",
  metaDescription:
    "إرشادات عامة عن التأشيرة مع ذكر مصدرها. وإذا لم يكن لدينا مصدر تم التحقق منه لسؤالك فسنقول ذلك. بريدج نولدج ليست جهة حكومية ولا تمنح التأشيرات.",
  title: "إرشادات التأشيرة",
  lead: "نشارك ما تحقق منه فريقنا مقابل مصدر رسمي، ونذكر المصدر. وإذا لم يكن لدينا مصدر متحقق منه لسؤالك فسنقول ذلك.",
  form: {
    question: "سؤالك",
    questionHint:
      "أسئلة عامة فقط. من فضلك لا تكتب أرقام جوازات السفر ولا تفاصيل حالة شخصية.",
    submit: "اسأل",
    submitting: "جارٍ البحث…",
    tooShort: "اكتب قليلًا أكثر لنتمكن من مساعدتك.",
  },
  answer: {
    heading: "ما وجدناه",
    verified: (date: string) => `تم التحقق في ${date}`,
    source: "المصدر الرسمي",
    noSource:
      "ليس لدينا مصدر متحقق منه لهذا السؤال بعد، لذلك لن نخمّن. يرجى سؤال جهة الهجرة الرسمية في البلد الذي تنوي الدراسة فيه.",
    needsPerson:
      "يبدو هذا أمرًا يحتاج إلى شخص، مثل رفض التأشيرة أو استشارة قانونية. لا يمكننا تقديم المشورة فيه هنا. يرجى التواصل مع الجهة الرسمية أو مستشار هجرة مؤهل.",
    supportLink: "اسأل فريقنا سؤالًا آخر",
    unavailable: {
      disabled: "هذه الخدمة متوقفة حاليًا.",
      paused: "هذه الخدمة موقوفة مؤقتًا حاليًا.",
      not_implemented: "هذه الخدمة غير متاحة بعد.",
      cancelled: "تم إلغاء هذا الطلب.",
    },
    errors: {
      rate: "عدد الأسئلة كبير الآن. يرجى المحاولة بعد بضع دقائق.",
      generic: "حدث خطأ ولم تتم الإجابة. يرجى المحاولة مرة أخرى.",
    },
  },
};

export const VISA_COPY: Record<Locale, typeof en> = { en, ar };
