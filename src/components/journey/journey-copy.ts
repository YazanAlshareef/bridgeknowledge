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
    afterSubmit:
      "This step opens once you submit your application. Until then there is nothing to do here.",
    ended:
      "This application has ended, so nothing more can be recorded on this step.",
    afterOffer:
      "This step opens once you accept your offer. Until then there is nothing to do here.",

    submitting: "Submitting…",
    submitApplication: "Submit application",
    withSchool: (school: string) => `With ${school} for review.`,
    withdraw: "Withdraw",
    confirmWithdraw: "Withdraw this application? This cannot be undone.",
    submittedToast: "Application submitted",
    withdrawnToast: "Application withdrawn",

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
    visaDateHint: "Write it as year-month-day, for example 2027-03-15.",
    visaDateInvalid:
      "That date does not exist. Write it as year-month-day, for example 2027-03-15.",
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
    saving: "جارٍ الحفظ…",
    schoolReadOnly:
      "مقدّم الطلب يسجّل هذه الخطوة بنفسه. يمكنك فتح قراراتك، لكنه هو من يكملها.",
    afterSubmit:
      "تُفتح هذه الخطوة بعد إرسال طلبك. لا يلزمك فعل شيء هنا قبل ذلك.",
    ended: "انتهى هذا الطلب، فلا يمكن تسجيل شيء آخر في هذه الخطوة.",
    afterOffer:
      "تُفتح هذه الخطوة بعد أن تقبل عرض المعهد. لا يلزمك فعل شيء هنا قبل ذلك.",

    submitting: "جارٍ الإرسال…",
    submitApplication: "أرسل الطلب",
    withSchool: (school: string) => `الطلب عند ${school} للمراجعة.`,
    withdraw: "اسحب الطلب",
    confirmWithdraw: "هل تريد سحب الطلب؟ لا يمكن التراجع بعد ذلك.",
    submittedToast: "تم إرسال الطلب",
    withdrawnToast: "تم سحب الطلب",

    acceptOffer: "اقبل العرض",
    conditionalOfferNote:
      "وصلك عرض قبول مشروط. سيؤكد المعهد القبول عند استيفاء الشروط.",
    offerAccepted: "قبلت العرض.",
    waitingOnSchool: "بانتظار قرار المعهد.",

    startReview: "ابدأ المراجعة",
    requestDocuments: "اطلب مستندات",
    documentsReceived: "وصلت المستندات",
    makeConditionalOffer: "أصدر عرض قبول مشروط",
    issueOffer: "أصدر عرض القبول",
    rejectApplication: "ارفض الطلب",
    confirmReject: "هل تريد رفض الطلب؟ سيرى مقدّم الطلب القرار.",
    offerSent: "أُرسل العرض، بانتظار قبول مقدّم الطلب.",
    rescindOffer: "اسحب العرض",
    confirmRescind: "هل تريد سحب العرض؟ سيرى مقدّم الطلب القرار.",
    moveToPayment: "انقل لمرحلة الدفع",
    confirmPayment: "أكّد استلام الدفعة",
    markEnrolled: "تأكيد التحاق الطالب",
    enrolled: "ملتحق.",
    noDecisionYet: "قيد المراجعة، ما فيه قرار للحين.",
    confirmYes: "نعم، تابع",
    confirmNo: "لا، أبقِه",

    recorded: "تم التسجيل.",
    visaGuidance:
      "موعد تأشيرة الطالب عادةً يطلب: جوازك، وخطاب القبول من المعهد، وإثبات السكن، وإثبات القدرة المالية. بريدج نولدج ما تحجز الموعد ولا تصدر التأشيرة، هذا شغل القنصلية المختصة.",
    visaDateLabel: "تاريخ الموعد (بعد ما تحجزه مع القنصلية)",
    visaDateHint: "اكتبه بالصيغة سنة-شهر-يوم بأرقام، مثل 2027-03-15.",
    visaDateInvalid:
      "هذا التاريخ غير موجود. اكتبه بالصيغة سنة-شهر-يوم بأرقام، مثل 2027-03-15.",
    recordAppointment: "سجّل الموعد",

    accommodationConfirmed: "تم التأكيد.",
    noAccommodation:
      "لم تختر سكنًا عند بدء هذا الطلب. تواصل مع المعهد مباشرة، أو ابدأ طلبًا جديدًا واختر فيه السكن.",
    confirmAccommodation: "أكّد السكن",

    checklist: [
      "جواز سفر صالح لستة أشهر على الأقل",
      "نسخة مطبوعة من خطاب القبول والتأشيرة",
      "إثبات السكن",
      "تأمين السفر والتأمين الصحي",
      "مبلغ كافٍ بالعملة المحلية للأيام الأولى",
    ],
    allSet: "كل شي جاهز.",
    everythingReady: "كل شي جاهز",

    arrivalConfirmed: "تم تأكيد الوصول.",
    arrivalNoteLabel: "فيه شي تبي تسجله؟ (اختياري)",
    arrivalNotePlaceholder: "مثال: استقبلني المعهد في المطار",
    confirmArrived: "أكّد وصولي",

    studyDone: "سجّلت أنك بدأت الدراسة. نتمنى لك التوفيق.",
    studyLocked: "هذي المرحلة تنفتح بعد ما تأكد وصولك.",
    markStudying: "بدأت الدراسة",

    flightRecorded: "تم تسجيل الرحلة.",
    demoBadge: "تجريبي",
    flightWarningTitle: "بحث رحلات تجريبي.",
    flightWarning:
      "ما فيه أي شركة طيران مربوطة. الرحلات والمواعيد والأسعار هنا للتوضيح بس. احجز الرحلة الجوية الحقيقية مع شركة الطيران أو وكيل سفر، وبعدها سجّلها هنا.",
    flyingFrom: "السفر من",
    courseStarts: (date: string) => `دورتك تبدأ في ${date}.`,
    direct: "مباشرة",
    oneStop: "توقف واحد",
    illustrativePrice: "توضيحي",
    confirmFlight: "أكّد هذي الرحلة (تجريبي)",

    messagesLabel: "الرسائل",
    applicantName: "مقدّم الطلب",
    platformName: "بريدج نولدج",
    you: "أنت",
    paymentSafetyTitle: "تنبيه بخصوص الدفع:",
    paymentSafety:
      "حسابات المعاهد في بريدج نولدج ما تم التحقق منها للحين. لا ترسل أي مبلغ أو بيانات بنكية بسبب رسالة هنا، وتأكد من أي تعليمات دفع مع المعهد عن طريق موقعه الرسمي.",
    noMessagesSchool:
      "لا توجد رسائل بعد. الرسالة التي ترسلها هنا تصل إلى مقدّم الطلب.",
    noMessagesApplicant: (name: string) =>
      `ما فيه رسائل للحين. اسأل ${name} عن أي شي يخص هذا الطلب.`,
    messageApplicant: "راسل مقدّم الطلب",
    messageTo: (name: string) => `راسل ${name}`,
    deliverySchool:
      "سيرى مقدّم الطلب رسالتك فور فتحه طلبه. لا توجد تنبيهات بالبريد الإلكتروني بعد.",
    deliveryApplicant: (name: string) =>
      `سيرى ${name} رسالتك فور فتحك طلبك. لا توجد تنبيهات بالبريد الإلكتروني بعد.`,
    deliveryDraft: (name: string) =>
      `سيرى ${name} رسائلك بعد إرسال الطلب. قبل ذلك تبقى عندك فقط.`,
    sendRateLimited: "عدد الرسائل كبير خلال وقت قصير. انتظر بضع دقائق.",
    sendFailed: "ما قدرنا نرسل الرسالة.",
    sendNetworkFailed: "ما قدرنا نرسل الرسالة. تأكد من اتصالك.",
    sending: "جارٍ الإرسال…",
    send: "أرسل الرسالة",
    sentNote: "تم إرسال الرسالة.",
  },
} satisfies Record<Locale, unknown>;

export type JourneyCopy = (typeof JOURNEY_COPY)[Locale];
