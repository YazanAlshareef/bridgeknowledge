import type { Locale } from "@/lib/locale";
import type { ApplicationStatus } from "@/server/domain/enums";

import type { ProgressStage } from "./progress";

/**
 * Words for the application's progress track and the "what happens next"
 * card. The next-step lines say what the applicant can expect or do, never
 * more than the platform actually does (it does not take payment for a school,
 * grant a visa or promise an outcome). The Arabic awaits a native read.
 */
export type ProgressCopy = {
  heading: string;
  stepOf: (n: number, total: number) => string;
  stages: Record<ProgressStage, string>;
  state: { done: string; current: string; upcoming: string };
  nextEyebrow: string;
  next: Record<ApplicationStatus, string>;
};

const en: ProgressCopy = {
  heading: "Progress",
  stepOf: (n, total) => `Step ${n} of ${total}`,
  stages: {
    draft: "Draft",
    sent: "Sent to the school",
    review: "In review",
    offer: "Offer",
    accepted: "Accepted and paid",
    confirmed: "Confirmed",
  },
  state: { done: "Done", current: "You are here", upcoming: "Not yet" },
  nextEyebrow: "What happens next",
  next: {
    draft:
      "Check the course, the weeks and the accommodation, then send the application to the school. Nothing is sent until you do.",
    submitted:
      "The school has your application and will start reviewing it. You will see the change here, and you will get a message if it asks you anything.",
    under_review:
      "The school is reviewing your application. Nothing is needed from you now.",
    awaiting_documents:
      "The school needs documents from you. Open the messages below to see which ones and send them there.",
    conditional_offer:
      "The school made a conditional offer. Read what it asks for: meeting the conditions turns it into a full offer.",
    offer_issued:
      "The school sent you an offer. Read it, then accept or decline in the timeline below. Accepting does not take any payment by itself.",
    offer_accepted:
      "You accepted the offer. The next step is payment, as the school describes in its offer.",
    payment_pending:
      "The school is waiting for payment. Pay as its offer describes, and keep the receipt.",
    confirmed:
      "Your place is confirmed. Keep your arrival details and your visa papers ready.",
    enrolled:
      "You are enrolled. Use the timeline below to keep your arrival and first-day details.",
    rejected:
      "The school did not offer a place on this application. You can look at other schools and apply again.",
    withdrawn:
      "This application was withdrawn. Nothing more will happen on it.",
    cancelled:
      "This application was cancelled. Nothing more will happen on it.",
  },
};

const ar: ProgressCopy = {
  heading: "التقدم",
  // The digits are isolated so they keep their order inside right-to-left text.
  stepOf: (n, total) => `الخطوة \u2066${n}\u2069 من \u2066${total}\u2069`,
  stages: {
    draft: "مسودة",
    sent: "أُرسل إلى المعهد",
    review: "قيد المراجعة",
    offer: "العرض",
    accepted: "القبول والدفع",
    confirmed: "مؤكد",
  },
  state: { done: "تمت", current: "أنت هنا", upcoming: "لم تبدأ بعد" },
  nextEyebrow: "ماذا يحدث بعد ذلك",
  next: {
    draft:
      "راجع الدورة وعدد الأسابيع والسكن، ثم أرسل الطلب إلى المعهد. لا يُرسل شيء حتى تفعل ذلك.",
    submitted:
      "وصل طلبك إلى المعهد وسيبدأ مراجعته. سترى التغيير هنا، وتصلك رسالة إذا سألك المعهد عن شيء.",
    under_review: "المعهد يراجع طلبك. لا يلزمك أي شيء الآن.",
    awaiting_documents:
      "يحتاج المعهد إلى مستندات منك. افتح الرسائل أدناه لترى المطلوب وأرسله هناك.",
    conditional_offer:
      "قدّم المعهد عرضًا مشروطًا. اقرأ ما يطلبه، فإذا استوفيت الشروط صار عرضًا كاملًا.",
    offer_issued:
      "أرسل لك المعهد عرضًا. اقرأه ثم اقبله أو ارفضه من الخط الزمني أدناه. القبول وحده لا يسحب أي مبلغ.",
    offer_accepted:
      "قبلت العرض. الخطوة التالية هي الدفع كما يصفه المعهد في عرضه.",
    payment_pending: "المعهد ينتظر الدفع. ادفع كما يصف عرضه، واحتفظ بالإيصال.",
    confirmed: "تأكد مقعدك. جهّز تفاصيل وصولك وأوراق التأشيرة.",
    enrolled:
      "تم تسجيلك. استخدم الخط الزمني أدناه لحفظ تفاصيل وصولك ويومك الأول.",
    rejected:
      "لم يعرض المعهد مقعدًا على هذا الطلب. يمكنك تصفح معاهد أخرى وتقديم طلب جديد.",
    withdrawn: "سُحب هذا الطلب. لن يحدث عليه شيء آخر.",
    cancelled: "أُلغي هذا الطلب. لن يحدث عليه شيء آخر.",
  },
};

export const PROGRESS_COPY: Record<Locale, ProgressCopy> = { en, ar };
