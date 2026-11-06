import type { Locale } from "@/lib/locale";
import type {
  MarketingChannel,
  MarketingStatus,
} from "@/server/domain/marketing";

/**
 * Words for the Marketing screen (D-0050). English is the source; the Arabic
 * has had no native read (BLK-013). Neither language suggests the platform
 * posts anything: it only prepares drafts, and a person posts approved copy.
 */

interface MarketingCopy {
  nav: string;
  title: string;
  lead: string;
  prepareTitle: string;
  school: string;
  schoolPlaceholder: string;
  noSchools: string;
  channel: string;
  channels: Record<MarketingChannel, string>;
  language: string;
  languages: Record<"en" | "ar", string>;
  prepare: string;
  prepared: string;
  writeTitle: string;
  titleField: string;
  bodyField: string;
  bodyHint: string;
  save: string;
  saved: string;
  failed: string;
  listTitle: string;
  filter: string;
  all: string;
  none: string;
  status: Record<MarketingStatus, string>;
  origin: Record<"human" | "agent", string>;
  reference: string;
  created: string;
  decisionNote: string;
  violationsTitle: string;
  rules: Record<string, string>;
  fixFirst: string;
  edit: string;
  cancel: string;
  saveEdit: string;
  approve: string;
  reject: string;
  markPosted: string;
  note: string;
  noteHint: string;
  postedNote: string;
  done: Record<"approve" | "reject" | "publish" | "edit", string>;
  actionFailed: string;
}

const en: MarketingCopy = {
  nav: "Marketing",
  title: "Marketing drafts",
  lead: "The Marketing agent writes drafts from catalogue facts, and staff can write their own. A draft is not published. A person edits it, approves it, and posts it themselves; the platform never posts or sends anything. An automatic check blocks common risky wording (guarantees, visa promises, ratings, pressure) by keyword. It is not a review: it can miss a rewording, so read every draft yourself before approving.",
  prepareTitle: "Have the agent prepare a draft",
  school: "School",
  schoolPlaceholder: "Choose a school",
  noSchools: "There is no published school with a published course.",
  channel: "Where it will be used",
  channels: { website: "Website", email: "Email", social: "Social media" },
  language: "Language",
  languages: { en: "English", ar: "Arabic" },
  prepare: "Prepare draft",
  prepared: "Draft prepared. Nothing has been posted.",
  writeTitle: "Write a draft yourself",
  titleField: "Title",
  bodyField: "Text",
  bodyHint:
    "No guarantees, visa promises, ratings, counts of students or claims of verification.",
  save: "Save draft",
  saved: "Draft saved. Nothing has been posted.",
  failed: "That did not work and nothing changed.",
  listTitle: "Drafts",
  filter: "Filter by status",
  all: "All",
  none: "No drafts.",
  status: {
    draft: "Draft",
    approved: "Approved, not posted",
    published: "Marked as posted",
    rejected: "Rejected",
  },
  origin: { human: "Written by staff", agent: "Prepared by the agent" },
  reference: "Reference",
  created: "Created",
  decisionNote: "Decision note",
  violationsTitle: "Fix before approving",
  rules: {
    guarantee: "Promises or guarantees an outcome",
    visa_promise: "Promises or sells a visa outcome",
    social_proof: "Counts, ratings or testimonials we cannot prove",
    verification_claim:
      "Claims verification, accreditation or partnership by Bridge Knowledge",
    superlative: "Uses a superlative that cannot be proved",
    pressure: "Uses pressure or false urgency",
  },
  fixFirst: "Edit the text to fix the points above before approving.",
  edit: "Edit",
  cancel: "Cancel",
  saveEdit: "Save changes",
  approve: "Approve",
  reject: "Reject",
  markPosted: "I posted this myself",
  note: "Note (optional)",
  noteHint: "Why you decided this.",
  postedNote:
    "The platform does not post anything. Use the button only after you have posted this copy yourself.",
  done: {
    approve: "Approved. It has not been posted.",
    reject: "Rejected.",
    publish: "Marked as posted by you.",
    edit: "Changes saved.",
  },
  actionFailed: "That did not work and nothing changed.",
};

const ar: MarketingCopy = {
  nav: "التسويق",
  title: "مسودات التسويق",
  lead: "يكتب وكيل التسويق مسودات من حقائق الكتالوج، ويمكن للموظفين كتابة مسوداتهم. المسودة ليست منشورة. يعدّلها شخص ويوافق عليها وينشرها بنفسه؛ لا تنشر المنصة ولا ترسل أي شيء. يحجب فحص آلي الصياغات الخطرة الشائعة (الضمانات ووعود التأشيرة والتقييمات والاستعجال) بالكلمات المفتاحية. وهو ليس مراجعة وقد تفوته صياغة بديلة، فاقرأ كل مسودة بنفسك قبل الموافقة عليها.",
  prepareTitle: "اطلب من الوكيل تجهيز مسودة",
  school: "المعهد",
  schoolPlaceholder: "اختر معهدًا",
  noSchools: "لا يوجد معهد منشور له دورة منشورة.",
  channel: "أين سيُستخدم",
  channels: {
    website: "الموقع",
    email: "البريد الإلكتروني",
    social: "وسائل التواصل",
  },
  language: "اللغة",
  languages: { en: "الإنجليزية", ar: "العربية" },
  prepare: "تجهيز مسودة",
  prepared: "تم تجهيز المسودة. لم يُنشر شيء.",
  writeTitle: "اكتب مسودة بنفسك",
  titleField: "العنوان",
  bodyField: "النص",
  bodyHint:
    "بلا ضمانات ولا وعود بالتأشيرة ولا تقييمات ولا أعداد طلاب ولا ادعاء توثيق.",
  save: "حفظ المسودة",
  saved: "تم حفظ المسودة. لم يُنشر شيء.",
  failed: "لم ينجح ذلك ولم يتغير شيء.",
  listTitle: "المسودات",
  filter: "تصفية حسب الحالة",
  all: "الكل",
  none: "لا توجد مسودات.",
  status: {
    draft: "مسودة",
    approved: "موافَق عليها ولم تُنشر",
    published: "عُلّمت كمنشورة",
    rejected: "مرفوضة",
  },
  origin: { human: "كتبها موظف", agent: "جهّزها الوكيل" },
  reference: "المرجع",
  created: "أُنشئت",
  decisionNote: "ملاحظة القرار",
  violationsTitle: "أصلح قبل الموافقة",
  rules: {
    guarantee: "يعد بنتيجة أو يضمنها",
    visa_promise: "يعد بنتيجة تأشيرة أو يبيعها",
    social_proof: "أعداد أو تقييمات أو شهادات لا نستطيع إثباتها",
    verification_claim: "يدّعي توثيقًا أو اعتمادًا أو شراكة من بريدج نولدج",
    superlative: "يستخدم صيغة تفضيل لا يمكن إثباتها",
    pressure: "يستخدم ضغطًا أو استعجالًا زائفًا",
  },
  fixFirst: "عدّل النص لإصلاح النقاط أعلاه قبل الموافقة.",
  edit: "تعديل",
  cancel: "إلغاء",
  saveEdit: "حفظ التغييرات",
  approve: "موافقة",
  reject: "رفض",
  markPosted: "نشرتُ هذا بنفسي",
  note: "ملاحظة (اختيارية)",
  noteHint: "لماذا اتخذت هذا القرار.",
  postedNote:
    "لا تنشر المنصة أي شيء. استخدم الزر فقط بعد أن تنشر هذا النص بنفسك.",
  done: {
    approve: "تمت الموافقة. لم يُنشر.",
    reject: "تم الرفض.",
    publish: "عُلّم كمنشور من قِبلك.",
    edit: "تم حفظ التغييرات.",
  },
  actionFailed: "لم ينجح ذلك ولم يتغير شيء.",
};

export const MARKETING_COPY: Record<Locale, MarketingCopy> = { en, ar };
