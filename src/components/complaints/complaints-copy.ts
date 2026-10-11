import type { Locale } from "@/lib/locale";

/**
 * Words on the two complaint pages (D-0039). Nothing here promises an outcome,
 * a refund or a reply time: the site records the complaint and a person decides.
 */
const en = {
  metaTitle: "Make a complaint",
  title: "Make a complaint",
  lead: "Tell us what went wrong. A member of our team reads every complaint and decides what happens next. This page records your complaint; it does not send you an automatic reply and does not decide anything.",
  signInHint:
    "Do not include card numbers or passwords. If someone is in danger, contact the local emergency services first.",
  form: {
    message: "What happened?",
    messageHint: "Between 10 and 2000 characters.",
    tooShort: "Please write at least 10 characters.",
    application: "Is this about one of your applications? (optional)",
    none: "Not about an application",
    submit: "Send complaint",
    submitting: "Sending…",
  },
  sent: "Your complaint was recorded. Your reference is",
  sentNote: "A member of our team will review it.",
  errors: {
    rate: "You have sent several complaints in a row. Wait a few minutes and try again.",
    generic: "That could not be sent. Nothing was recorded. Try again.",
  },
  mine: {
    heading: "Your complaints",
    none: "You have not made a complaint.",
    note: "Our reply",
    waiting: "Waiting for a person to review it.",
    status: {
      new: "Received",
      triaged: "Being reviewed",
      in_progress: "Being handled",
      resolved: "Resolved",
      closed: "Closed",
    } as Record<string, string>,
  },
  admin: {
    title: "Complaints",
    lead: "Complaints customers filed, most serious first. The agent classifies each one with fixed rules and prepares a draft reply. Nothing is sent: what you write in the reply field is what the customer sees.",
    filter: "Filter by status",
    all: "All",
    none: "No complaints.",
    capped:
      "Only the first 200 are shown. Use the status filter to see the rest.",
    from: "From",
    application: "about an application",
    draft: "Draft reply (staff only, not sent)",
    noDraft: "No draft was prepared (the agent was stopped or failed).",
    escalated: "Needs prompt attention",
    status: "Status",
    severity: "Severity",
    category: "Category",
    attention:
      "open complaints need attention (ranked high or urgent, or not opened for two days)",
    openFor: "Open for",
    days: "days",
    note: "Reply the customer will see",
    update: "Update",
    saving: "Saving…",
    saved: "Saved.",
    failed:
      "That could not be saved. Resolving needs a written reply, and some moves are not allowed.",
    useDraft: "Copy the draft into the reply",
    severities: {
      low: "Low",
      medium: "Medium",
      high: "High",
      urgent: "Urgent",
    } as Record<string, string>,
    categories: {
      service: "Service",
      school: "School",
      payment: "Payment",
      visa: "Visa",
      data_privacy: "Personal data",
      conduct: "Conduct",
      other: "Other",
    } as Record<string, string>,
  },
};

const ar: typeof en = {
  metaTitle: "تقديم شكوى",
  title: "تقديم شكوى",
  lead: "أخبرنا بما حدث. يقرأ أحد أعضاء فريقنا كل شكوى ويقرر ما يلزم. هذه الصفحة تسجّل شكواك فقط؛ لا ترسل ردًا تلقائيًا ولا تقرر شيئًا.",
  signInHint:
    "لا تكتب أرقام البطاقات أو كلمات المرور. وإذا كان أحد في خطر فتواصل أولًا مع خدمات الطوارئ المحلية.",
  form: {
    message: "ماذا حدث؟",
    messageHint: "بين 10 و2000 حرف.",
    tooShort: "اكتب 10 أحرف على الأقل.",
    application: "هل الشكوى عن أحد طلباتك؟ (اختياري)",
    none: "ليست عن طلب",
    submit: "إرسال الشكوى",
    submitting: "جارٍ الإرسال…",
  },
  sent: "تم تسجيل شكواك. رقمها المرجعي",
  sentNote: "سيراجعها أحد أعضاء فريقنا.",
  errors: {
    rate: "أرسلت عدة شكاوى متتالية. انتظر بضع دقائق ثم حاول مرة أخرى.",
    generic: "تعذّر الإرسال. لم يُسجَّل شيء. حاول مرة أخرى.",
  },
  mine: {
    heading: "شكاواك",
    none: "لم تقدّم أي شكوى.",
    note: "ردّنا",
    waiting: "بانتظار مراجعة أحد أعضاء الفريق.",
    status: {
      new: "تم الاستلام",
      triaged: "قيد المراجعة",
      in_progress: "قيد المعالجة",
      resolved: "تمت المعالجة",
      closed: "مغلقة",
    },
  },
  admin: {
    title: "الشكاوى",
    lead: "الشكاوى التي قدّمها العملاء، الأخطر أولًا. يصنّف الوكيل كل شكوى بقواعد ثابتة ويجهّز مسودة رد. لا يُرسل شيء: ما تكتبه في خانة الرد هو ما يراه العميل.",
    filter: "تصفية حسب الحالة",
    all: "الكل",
    none: "لا توجد شكاوى.",
    capped: "تظهر أول 200 شكوى فقط. استخدم تصفية الحالة لعرض الباقي.",
    from: "من",
    application: "عن أحد الطلبات",
    draft: "مسودة الرد (للموظفين فقط، لم تُرسل)",
    noDraft: "لم تُجهَّز مسودة (الوكيل متوقف أو فشل).",
    escalated: "تحتاج إلى انتباه عاجل",
    status: "الحالة",
    severity: "الأهمية",
    category: "التصنيف",
    attention:
      "شكاوى مفتوحة تحتاج إلى انتباه (عالية أو عاجلة، أو لم تُفتح منذ يومين)",
    openFor: "مفتوحة منذ",
    days: "يومًا",
    note: "الرد الذي سيراه العميل",
    update: "تحديث",
    saving: "جارٍ الحفظ…",
    saved: "تم الحفظ.",
    failed:
      "تعذّر الحفظ. الإغلاق بـ«تمت المعالجة» يحتاج إلى رد مكتوب، وبعض الانتقالات غير مسموحة.",
    useDraft: "انسخ المسودة إلى الرد",
    severities: {
      low: "منخفضة",
      medium: "متوسطة",
      high: "عالية",
      urgent: "عاجلة",
    },
    categories: {
      service: "الخدمة",
      school: "المعهد",
      payment: "الدفع",
      visa: "التأشيرة",
      data_privacy: "البيانات الشخصية",
      conduct: "السلوك",
      other: "أخرى",
    },
  },
};

export const COMPLAINTS_COPY: Record<Locale, typeof en> = { en, ar };
