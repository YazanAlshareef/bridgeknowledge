import type { Locale } from "@/lib/locale";

/**
 * Words on the support page, both languages. The Arabic follows the product's
 * register and has not been read by a native speaker (see `docs/TASKS.md`).
 *
 * Nothing here promises a reply time or an outcome. The page answers from
 * verified articles and from the person's own application, or says it cannot.
 */
const en = {
  metaTitle: "Help and support",
  metaDescription:
    "Ask a question about studying through Bridge Knowledge. Answers come from articles our team has reviewed, and you can send the question to our team.",
  title: "Ask a question",
  complaintLink: "Want to make a complaint instead?",
  lead: "We answer from articles our team has checked, and from your own application if you choose one. If we cannot answer, we say so and you can send the question to our team.",
  form: {
    question: "Your question",
    questionHint: "No passwords or card numbers, please.",
    application: "About one of your applications? (optional)",
    none: "Not about an application",
    submit: "Ask",
    submitting: "Looking…",
    tooShort: "Write a little more so we can help.",
  },
  answer: {
    heading: "Our answer",
    verified: (date: string) => `Checked on ${date}`,
    source: "Source",
    owner: "Owned by",
    yourApplication: "Your application",
    reference: "Reference",
    status: "Status",
    stage: "Stage",
    school: "School",
    course: "Course",
    signIn: "Sign in to see your application.",
    signInLink: "Sign in",
    notFound: "We could not find that application on your account.",
    noAnswer: "We could not answer that from what we have checked.",
    needsPerson:
      "A person should look at this one. Topics like visas, payments, refunds, complaints and guarantees are handled by our team, not by this page.",
    unavailable: {
      paused: "Support answers are paused right now.",
      disabled: "Support answers are switched off right now.",
      not_implemented: "Support answers are not available yet.",
      cancelled: "That request was stopped. Please try again.",
    },
    errors: {
      rate: "Too many questions. Wait a few minutes and try again.",
      generic: "We could not answer. Nothing was changed. Try again.",
    },
    notAnAuthority:
      "Bridge Knowledge is not a government body and cannot approve visas or guarantee a place.",
  },
  team: {
    send: "Send this to our team",
    sending: "Sending…",
    sent: (reference: string) =>
      `Sent. Your reference is ${reference}. A person will look at it.`,
    failed: "That could not be sent. Nothing was saved. Try again.",
    consent:
      "This sends your question, and the application if you chose one, to our staff so they can help.",
    needAccount: "To send this to our team, you need an account.",
    register: "Create an account",
    rate: "You have sent several requests. Wait a few minutes.",
  },
  mine: {
    heading: "Your requests",
    none: "You have not sent any requests.",
    status: {
      open: "Open",
      in_progress: "Being handled",
      resolved: "Resolved",
      closed: "Closed",
    } as Record<string, string>,
    note: "Our reply",
  },
};
export type SupportCopy = typeof en;

const ar: SupportCopy = {
  metaTitle: "المساعدة والدعم",
  metaDescription:
    "اسأل عن الدراسة عبر بريدج نولدج. تأتي الإجابات من مقالات راجعها فريقنا، ويمكنك إرسال سؤالك إلى الفريق.",
  title: "اسأل سؤالك",
  complaintLink: "تبي تقدّم شكوى بدلًا من ذلك؟",
  lead: "نجاوبك من مقالات راجعها فريقنا، ومن طلبك أنت إذا اخترته. إذا ما قدرنا نجاوب نقول لك، وتقدر ترسل السؤال لفريقنا.",
  form: {
    question: "سؤالك",
    questionHint: "بدون كلمات مرور أو أرقام بطاقات من فضلك.",
    application: "عن أحد طلباتك؟ (اختياري)",
    none: "مو عن طلب",
    submit: "اسأل",
    submitting: "جارٍ البحث…",
    tooShort: "اكتب شوي أكثر عشان نقدر نساعدك.",
  },
  answer: {
    heading: "جوابنا",
    verified: (date: string) => `تمت المراجعة في ${date}`,
    source: "المصدر",
    owner: "المسؤول عنها",
    yourApplication: "طلبك",
    reference: "الرقم المرجعي",
    status: "الحالة",
    stage: "المرحلة",
    school: "المعهد",
    course: "الدورة",
    signIn: "سجّل دخولك عشان تشوف طلبك.",
    signInLink: "تسجيل الدخول",
    notFound: "ما لقينا هذا الطلب في حسابك.",
    noAnswer: "ما قدرنا نجاوب من المعلومات اللي راجعناها.",
    needsPerson:
      "هذا يحتاج شخص يشوفه. مواضيع مثل التأشيرات والدفع والاسترداد والشكاوى والضمانات يتولاها فريقنا، مو هذي الصفحة.",
    unavailable: {
      paused: "إجابات الدعم متوقفة مؤقتًا.",
      disabled: "إجابات الدعم معطّلة حاليًا.",
      not_implemented: "إجابات الدعم مو متاحة للحين.",
      cancelled: "تم إيقاف هذا الطلب. جرّب مرة ثانية.",
    },
    errors: {
      rate: "أسئلة كثيرة. انتظر دقائق وجرّب مرة ثانية.",
      generic: "ما قدرنا نجاوب. ما تغيّر شي. جرّب مرة ثانية.",
    },
    notAnAuthority:
      "بريدج نولدج مو جهة حكومية، وما نقدر نعتمد تأشيرات ولا نضمن مقعدًا.",
  },
  team: {
    send: "أرسل هذا لفريقنا",
    sending: "جارٍ الإرسال…",
    sent: (reference: string) =>
      `تم الإرسال. رقمك المرجعي ${reference}. بيطّلع عليه شخص.`,
    failed: "ما قدرنا نرسله. ما انحفظ شي. جرّب مرة ثانية.",
    consent: "هذا يرسل سؤالك، وطلبك إذا اخترته، لموظفينا عشان يساعدونك.",
    needAccount: "عشان ترسل هذا لفريقنا تحتاج حساب.",
    register: "أنشئ حسابًا",
    rate: "أرسلت طلبات كثيرة. انتظر دقائق.",
  },
  mine: {
    heading: "طلبات الدعم الخاصة بك",
    none: "لم ترسل أي طلب دعم.",
    status: {
      open: "مفتوح",
      in_progress: "قيد المعالجة",
      resolved: "تم الحل",
      closed: "مغلق",
    },
    note: "ردّنا",
  },
};

export const SUPPORT_COPY: Record<Locale, SupportCopy> = { en, ar };
