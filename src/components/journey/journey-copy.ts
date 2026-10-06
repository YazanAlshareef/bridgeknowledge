import type { Locale } from "@/lib/locale";

/**
 * Words for the application journey (`JourneyTimeline`, `FlightBookingDemo`,
 * `MessageThread`), in both product locales.
 *
 * Checked against `docs/SECURITY.md` in both languages: nothing here says
 * the platform books, grants, secures or approves anything. The flight stage
 * says it is simulated in every sentence that could be mistaken for a quote.
 *
 * Notes written INTO the application (the visa appointment line, the chosen
 * flight summary) stay English on purpose: they are part of the audit record
 * both sides read, and one fixed wording keeps that record unambiguous.
 */
export const JOURNEY_COPY = {
  en: {
    changeFailed: "That change could not be made.",
    networkError: "Could not reach the server. Check your connection.",
    saving: "Saving…",
    schoolReadOnly:
      "The applicant records this step themselves. Your decisions can open it; only they mark it done.",

    submitting: "Submitting…",
    submitApplication: "Submit application",
    withSchool: (school: string) => `With ${school} for review.`,
    withdraw: "Withdraw",
    confirmWithdraw: "Withdraw this application? This cannot be undone.",
    submittedToast: "Application submitted.",
    withdrawnToast: "Application withdrawn.",

    acceptOffer: "Accept offer",
    conditionalOfferNote:
      "A conditional offer has been made. The school will confirm once its conditions are met.",
    offerAccepted: "Offer accepted.",
    waitingOnSchool: "Waiting on the school’s decision.",

    startReview: "Start review",
    requestDocuments: "Request documents",
    documentsReceived: "Documents received",
    makeConditionalOffer: "Make conditional offer",
    issueOffer: "Issue offer",
    rejectApplication: "Reject application",
    confirmReject: "Reject this application? The applicant will see it.",
    offerSent: "Offer sent. Waiting on the applicant to accept.",
    rescindOffer: "Rescind offer",
    confirmRescind: "Rescind this offer? The applicant will see it.",
    moveToPayment: "Move to payment",
    confirmPayment: "Confirm payment received",
    markEnrolled: "Mark enrolled",
    enrolled: "Enrolled.",
    noDecisionYet: "Under review, no offer decision yet.",
    confirmYes: "Yes, go ahead",
    confirmNo: "No, keep it",

    recorded: "Recorded.",
    visaGuidance:
      "A typical student visa appointment asks for: your passport, the school’s offer letter, proof of accommodation, and proof of funds. Bridge Knowledge does not book the appointment or issue the visa; the relevant consulate does.",
    visaDateLabel: "Appointment date (once booked with the consulate)",
    recordAppointment: "Record appointment",

    accommodationConfirmed: "Confirmed.",
    noAccommodation:
      "No accommodation was chosen when this application was started. Contact the school directly, or start a new application with accommodation selected.",
    confirmAccommodation: "Confirm accommodation",

    checklist: [
      "Passport, valid for at least six months",
      "Printed offer letter and visa",
      "Proof of accommodation",
      "Travel and health insurance",
      "Enough local currency for the first few days",
    ],
    allSet: "All set.",
    everythingReady: "Everything is ready",

    arrivalConfirmed: "Arrival confirmed.",
    arrivalNoteLabel: "Anything worth noting? (optional)",
    arrivalNotePlaceholder: "e.g. picked up by the school’s airport service",
    confirmArrived: "Confirm I’ve arrived",

    studyDone: "Marked as studying. Good luck!",
    studyLocked: "This stage opens once you’ve confirmed your arrival.",
    markStudying: "Mark as studying",

    flightRecorded: "Flight recorded.",
    demoBadge: "Demo",
    flightWarningTitle: "Simulated flight search.",
    flightWarning:
      "No airline is connected. These routes, times and prices are illustrative only. Book your real flight with an airline or travel agent, then record it here.",
    flyingFrom: "Flying from",
    // Only the date, not "routes that arrive in time": the simulated
    // options do not look at it, so saying they do would be false.
    courseStarts: (date: string) => `Your course starts on ${date}.`,
    direct: "Direct",
    oneStop: "1 stop",
    illustrativePrice: "Illustrative",
    confirmFlight: "Confirm this flight (demo)",

    messagesLabel: "Messages",
    applicantName: "Applicant",
    platformName: "Bridge Knowledge",
    you: "You",
    paymentSafetyTitle: "Payment safety:",
    paymentSafety:
      "school accounts on Bridge Knowledge are not verified yet. Never send money or bank details because of a message here. Confirm any payment instructions with the school through its official website.",
    noMessagesSchool:
      "No messages yet. A message you send here goes to the applicant.",
    noMessagesApplicant: (name: string) =>
      `No messages yet. Ask ${name} anything about this application.`,
    messageApplicant: "Message the applicant",
    messageTo: (name: string) => `Message ${name}`,
    deliverySchool:
      "The applicant sees this the next time they open their application. There are no email notifications yet.",
    deliveryApplicant: (name: string) =>
      `${name} sees this the next time they open your application. There are no email notifications yet.`,
    deliveryDraft: (name: string) =>
      `${name} sees your messages once you submit this application. Until then they are only on your side.`,
    sendRateLimited: "Too many messages in a short time. Wait a few minutes.",
    sendFailed: "The message could not be sent.",
    sendNetworkFailed: "The message could not be sent. Check your connection.",
    sending: "Sending…",
    send: "Send message",
    sentNote: "Message sent.",
  },
  ar: {
    changeFailed: "ما قدرنا نسوي هذا التغيير.",
    networkError: "ما قدرنا نوصل للخادم. تأكد من اتصالك.",
    saving: "جاري الحفظ…",
    schoolReadOnly:
      "المتقدّم يسجّل هذي الخطوة بنفسه. قراراتك ممكن تفتحها، لكن هو اللي يكملها.",

    submitting: "جاري الإرسال…",
    submitApplication: "أرسل الطلب",
    withSchool: (school: string) => `الطلب عند ${school} للمراجعة.`,
    withdraw: "اسحب الطلب",
    confirmWithdraw: "متأكد تبي تسحب الطلب؟ ما تقدر تتراجع بعدها.",
    submittedToast: "تم إرسال الطلب.",
    withdrawnToast: "تم سحب الطلب.",

    acceptOffer: "اقبل العرض",
    conditionalOfferNote:
      "وصلك قبول مشروط. المعهد بيأكد القبول لما تكتمل الشروط.",
    offerAccepted: "قبلت العرض.",
    waitingOnSchool: "بانتظار قرار المعهد.",

    startReview: "ابدأ المراجعة",
    requestDocuments: "اطلب مستندات",
    documentsReceived: "وصلت المستندات",
    makeConditionalOffer: "قدّم قبول مشروط",
    issueOffer: "أصدر عرض القبول",
    rejectApplication: "ارفض الطلب",
    confirmReject: "متأكد تبي ترفض الطلب؟ المتقدّم بيشوف القرار.",
    offerSent: "انرسل العرض، بانتظار موافقة المتقدّم.",
    rescindOffer: "اسحب العرض",
    confirmRescind: "متأكد تبي تسحب العرض؟ المتقدّم بيشوف القرار.",
    moveToPayment: "انقل لمرحلة الدفع",
    confirmPayment: "أكّد استلام الدفعة",
    markEnrolled: "سجّل الطالب كمنتظم",
    enrolled: "مسجّل.",
    noDecisionYet: "قيد المراجعة، ما فيه قرار للحين.",
    confirmYes: "إيه، كمّل",
    confirmNo: "لا، خلّه",

    recorded: "تم التسجيل.",
    visaGuidance:
      "موعد تأشيرة الطالب عادةً يطلب: جوازك، وخطاب القبول من المعهد، وإثبات السكن، وإثبات القدرة المالية. بريدج نولدج ما تحجز الموعد ولا تصدر التأشيرة، هذا شغل القنصلية المختصة.",
    visaDateLabel: "تاريخ الموعد (بعد ما تحجزه مع القنصلية)",
    recordAppointment: "سجّل الموعد",

    accommodationConfirmed: "تم التأكيد.",
    noAccommodation:
      "ما اخترت سكن لما بدأت هذا الطلب. تواصل مع المعهد مباشرة، أو ابدأ طلب جديد واختر فيه السكن.",
    confirmAccommodation: "أكّد السكن",

    checklist: [
      "جواز سفر صالح لستة أشهر على الأقل",
      "نسخة مطبوعة من خطاب القبول والتأشيرة",
      "إثبات السكن",
      "تأمين السفر والتأمين الصحي",
      "مبلغ كافي بالعملة المحلية لأول كم يوم",
    ],
    allSet: "كل شي جاهز.",
    everythingReady: "كل شي جاهز",

    arrivalConfirmed: "تم تأكيد الوصول.",
    arrivalNoteLabel: "فيه شي تبي تسجله؟ (اختياري)",
    arrivalNotePlaceholder: "مثال: استقبلني المعهد في المطار",
    confirmArrived: "أكّد إني وصلت",

    studyDone: "سجّلت إنك بدأت الدراسة. بالتوفيق!",
    studyLocked: "هذي المرحلة تنفتح بعد ما تأكد وصولك.",
    markStudying: "بدأت الدراسة",

    flightRecorded: "تم تسجيل الرحلة.",
    demoBadge: "تجريبي",
    flightWarningTitle: "بحث رحلات تجريبي.",
    flightWarning:
      "ما فيه أي شركة طيران مربوطة. الرحلات والمواعيد والأسعار هنا للتوضيح بس. احجز رحلتك الحقيقية مع شركة الطيران أو وكيل سفر، وبعدها سجّلها هنا.",
    flyingFrom: "مسافر من",
    courseStarts: (date: string) => `دورتك تبدأ في ${date}.`,
    direct: "مباشرة",
    oneStop: "توقف واحد",
    illustrativePrice: "توضيحي",
    confirmFlight: "أكّد هذي الرحلة (تجريبي)",

    messagesLabel: "الرسائل",
    applicantName: "المتقدّم",
    platformName: "بريدج نولدج",
    you: "أنت",
    paymentSafetyTitle: "تنبيه بخصوص الدفع:",
    paymentSafety:
      "حسابات المعاهد في بريدج نولدج ما تم التحقق منها للحين. لا ترسل أي مبلغ أو بيانات بنكية بسبب رسالة هنا، وتأكد من أي تعليمات دفع مع المعهد عن طريق موقعه الرسمي.",
    noMessagesSchool:
      "ما فيه رسائل للحين. الرسالة اللي ترسلها هنا توصل للمتقدّم.",
    noMessagesApplicant: (name: string) =>
      `ما فيه رسائل للحين. اسأل ${name} عن أي شي يخص هذا الطلب.`,
    messageApplicant: "راسل المتقدّم",
    messageTo: (name: string) => `راسل ${name}`,
    deliverySchool:
      "المتقدّم بيشوف رسالتك أول ما يفتح طلبه. ما فيه تنبيهات بالإيميل للحين.",
    deliveryApplicant: (name: string) =>
      `${name} بيشوف رسالتك أول ما يفتح طلبك. ما فيه تنبيهات بالإيميل للحين.`,
    deliveryDraft: (name: string) =>
      `${name} بيشوف رسائلك بعد ما ترسل الطلب. قبلها تظل عندك بس.`,
    sendRateLimited: "أرسلت رسائل كثيرة بوقت قصير. انتظر كم دقيقة.",
    sendFailed: "ما قدرنا نرسل الرسالة.",
    sendNetworkFailed: "ما قدرنا نرسل الرسالة. تأكد من اتصالك.",
    sending: "جاري الإرسال…",
    send: "أرسل الرسالة",
    sentNote: "تم إرسال الرسالة.",
  },
} satisfies Record<Locale, unknown>;

export type JourneyCopy = (typeof JOURNEY_COPY)[Locale];
