import type { Locale } from "@/lib/locale";

/**
 * Words on the Admissions page (D-0040). The draft messages to colleges are
 * always English; only the page around them is translated. Nothing here claims
 * the platform sent anything or knows what a college requires.
 */
const en = {
  metaTitle: "Admissions enquiries",
  title: "Admissions enquiries",
  lead: "Drafts of messages to colleges, for your review. The platform writes only what it can read from the application and the published catalogue, and asks the college to confirm everything else. It sends nothing: you send the approved text yourself and record it here.",
  english: "Messages to colleges are written in English.",
  noContact:
    "No verified college contact address is stored. You choose the recipient when you send.",
  prepare: {
    label: "Application reference",
    hint: "For example BK-ABCD1234. Find it on the application.",
    submit: "Prepare a draft",
    submitting: "Preparing…",
    failed:
      "A draft could not be prepared. Check the reference, that none is open for it already, and that the agent is running.",
    done: "Draft prepared:",
  },
  filter: "Filter by status",
  all: "All",
  none: "No enquiries yet.",
  approvedText: "Approved text (read only)",
  withdraw: "Withdraw the approval to edit",
  capped:
    "Only the first 200 are shown. Use the status filter to see the rest.",
  unsaved: "You have unsaved changes. Save the draft before approving it.",
  from: "Application",
  statuses: {
    needs_info: "Needs staff",
    drafted: "Draft",
    approved: "Approved",
    sent: "Sent by staff",
    response_received: "Response recorded",
    closed: "Closed",
  } as Record<string, string>,
  flags: {
    start_date_missing: "The application has no start date.",
    duration_missing: "The application has no length of stay.",
    age_unknown:
      "The student's age is not recorded, and the course has an age limit.",
    english_level_unknown:
      "The student's English level is not recorded, and the course has a minimum.",
    duration_out_of_range:
      "The length of stay is outside what the course lists.",
    age_out_of_range: "The student's age is outside what the course lists.",
    english_level_below_minimum:
      "The student's English level is below the course's listed minimum.",
    start_date_in_past: "The start date has already passed.",
    course_not_published: "The course is not published in the catalogue.",
    school_not_published: "The college is not published in the catalogue.",
    application_not_active:
      "The application was withdrawn, rejected or cancelled.",
    draft_out_of_date:
      "The text no longer matches the application or catalogue (dates, length, course or college). Update it.",
  } as Record<string, string>,
  flagsHeading: "Needs your attention",
  subject: "Subject",
  body: "Message",
  save: "Save draft",
  saving: "Saving…",
  editWarning: "Editing an approved draft withdraws the approval.",
  recheck: "Check again",
  approveHeading: "Approve",
  acknowledgement: "Why the open points are acceptable",
  approve: "Approve this text",
  placeholderHint:
    "Replace every “staff to add” mark before approving. Do not add more personal details than the college needs.",
  sentHeading: "After you have sent it",
  sentNote: "How and to whom you sent it",
  markSent: "Mark as sent",
  responseHeading: "When the college replies",
  responseNote: "What the college said, in your words",
  recordResponse: "Record the response",
  close: "Close",
  working: "Working…",
  saved: "Done.",
  failed:
    "That did not work. Nothing was changed. The text may need its placeholders filled, or the step is not allowed from this status.",
  approvedBy: "Approved",
  sentLabel: "Sent",
  responseLabel: "Response",
  history: "History",
};

const ar: typeof en = {
  metaTitle: "استفسارات القبول",
  title: "استفسارات القبول",
  lead: "مسودات رسائل إلى المعاهد لمراجعتك. تكتب المنصة فقط ما تقرأه من الطلب ومن الكتالوج المنشور، وتطلب من المعهد تأكيد كل ما عدا ذلك. لا ترسل شيئًا: أنت ترسل النص الموافَق عليه بنفسك وتسجّل ذلك هنا.",
  english: "الرسائل الموجهة إلى المعاهد تُكتب بالإنجليزية.",
  noContact:
    "لا يوجد عنوان تواصل موثّق للمعاهد. تختار أنت المستلم عند الإرسال.",
  prepare: {
    label: "الرقم المرجعي للطلب",
    hint: "مثال: BK-ABCD1234. تجده في صفحة الطلب.",
    submit: "تجهيز مسودة",
    submitting: "جارٍ التجهيز…",
    failed:
      "تعذّر تجهيز المسودة. تحقق من الرقم المرجعي، ومن عدم وجود استفسار مفتوح لهذا الطلب، ومن أن الوكيل يعمل.",
    done: "تم تجهيز المسودة:",
  },
  filter: "تصفية حسب الحالة",
  all: "الكل",
  none: "لا توجد استفسارات بعد.",
  approvedText: "النص الموافَق عليه (للقراءة فقط)",
  withdraw: "سحب الموافقة للتعديل",
  capped: "تظهر أول 200 فقط. استخدم تصفية الحالة لعرض الباقي.",
  unsaved: "لديك تعديلات غير محفوظة. احفظ المسودة قبل الموافقة عليها.",
  from: "الطلب",
  statuses: {
    needs_info: "يحتاج إلى موظف",
    drafted: "مسودة",
    approved: "موافَق عليه",
    sent: "أرسله الموظف",
    response_received: "سُجّل الرد",
    closed: "مغلق",
  },
  flags: {
    start_date_missing: "لا يوجد تاريخ بدء في الطلب.",
    duration_missing: "لا توجد مدة إقامة في الطلب.",
    age_unknown: "عمر الطالب غير مسجّل، وللدورة حدّ للعمر.",
    english_level_unknown:
      "مستوى الإنجليزية للطالب غير مسجّل، وللدورة حدّ أدنى.",
    duration_out_of_range: "مدة الإقامة خارج ما تذكره الدورة.",
    age_out_of_range: "عمر الطالب خارج ما تذكره الدورة.",
    english_level_below_minimum:
      "مستوى الطالب أقل من الحد الأدنى المذكور للدورة.",
    start_date_in_past: "تاريخ البدء مضى.",
    course_not_published: "الدورة غير منشورة في الكتالوج.",
    school_not_published: "المعهد غير منشور في الكتالوج.",
    application_not_active: "الطلب مسحوب أو مرفوض أو ملغى.",
    draft_out_of_date:
      "النص لم يعد يطابق الطلب أو الكتالوج (التواريخ أو المدة أو الدورة أو المعهد). حدّثه.",
  },
  flagsHeading: "يحتاج إلى انتباهك",
  subject: "الموضوع",
  body: "الرسالة",
  save: "حفظ المسودة",
  saving: "جارٍ الحفظ…",
  editWarning: "تعديل مسودة موافَق عليها يسحب الموافقة.",
  recheck: "فحص من جديد",
  approveHeading: "الموافقة",
  acknowledgement: "لماذا النقاط المفتوحة مقبولة",
  approve: "الموافقة على هذا النص",
  placeholderHint:
    "استبدل كل علامة «staff to add» قبل الموافقة. لا تضف من البيانات الشخصية أكثر مما يحتاجه المعهد.",
  sentHeading: "بعد أن ترسلها",
  sentNote: "كيف ولمن أرسلتها",
  markSent: "تسجيل أنها أُرسلت",
  responseHeading: "عندما يردّ المعهد",
  responseNote: "ما قاله المعهد، بكلماتك",
  recordResponse: "تسجيل الرد",
  close: "إغلاق",
  working: "جارٍ التنفيذ…",
  saved: "تم.",
  failed:
    "لم تنجح العملية. لم يتغير شيء. قد تحتاج المسودة إلى ملء العلامات، أو أن الخطوة غير مسموحة من هذه الحالة.",
  approvedBy: "تمت الموافقة عليها",
  sentLabel: "أُرسلت",
  responseLabel: "الرد",
  history: "السجل",
};

export const ADMISSIONS_COPY: Record<Locale, typeof en> = { en, ar };
