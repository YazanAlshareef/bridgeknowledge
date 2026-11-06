import type { Locale } from "@/lib/locale";
import type {
  CareTaskKind,
  CareTaskStatus,
} from "@/server/domain/student-care";

/**
 * Words for the Student Care screen (D-0048). English is the source; the
 * Arabic has had no native read yet (BLK-013). Neither language suggests a
 * message has been sent: the agent only opens tasks and drafts wording.
 */

interface CareCopy {
  nav: string;
  title: string;
  lead: string;
  listTitle: string;
  filter: string;
  all: string;
  none: string;
  status: Record<CareTaskStatus, string>;
  kind: Record<CareTaskKind, string>;
  application: string;
  opened: string;
  closed: string;
  draftTitle: string;
  draftNote: string;
  note: string;
  noteHint: string;
  markDone: string;
  dismiss: string;
  done: Record<"done" | "dismiss", string>;
  actionFailed: string;
  checksTitle: string;
  checks: string[];
}

const en: CareCopy = {
  nav: "Student care",
  title: "Student care",
  lead: "When a student's journey step has been blocked for three days or in progress for a week, a care task appears here with wording you can edit. The agent never contacts the student: a person decides whether to, and does it themselves.",
  listTitle: "Care tasks",
  filter: "Filter by status",
  all: "All",
  none: "No care tasks.",
  status: { open: "Open", done: "Done", dismissed: "Dismissed" },
  kind: {
    blocked_stage: "Blocked for 3 days or more",
    stalled_stage: "In progress for 7 days or more",
  },
  application: "Application",
  opened: "Opened",
  closed: "Closed",
  draftTitle: "Suggested wording",
  draftNote:
    "Nothing has been sent. Edit this and contact the student yourself.",
  note: "Note (optional)",
  noteHint: "What you did, or why this is not needed.",
  markDone: "Mark done",
  dismiss: "Dismiss",
  done: {
    done: "Marked done. Nothing was sent to the student.",
    dismiss: "Dismissed. Nothing was sent to the student.",
  },
  actionFailed: "That did not work and nothing changed.",
  checksTitle: "What the agent looks at",
  checks: [
    "Journey steps of applications that are submitted up to confirmed.",
    "A task closes by itself when the step moves on.",
    "It changes no application and sends no message.",
  ],
};

const ar: CareCopy = {
  nav: "رعاية الطلاب",
  title: "رعاية الطلاب",
  lead: "عندما تبقى مرحلة من مسار طلب الطالب متوقفة ثلاثة أيام أو قيد التنفيذ أسبوعًا، تظهر هنا مهمة رعاية مع صياغة يمكنك تعديلها. لا يتواصل الوكيل مع الطالب أبدًا: يقرر شخص ما إن كان سيتواصل، ويقوم بذلك بنفسه.",
  listTitle: "مهام الرعاية",
  filter: "تصفية حسب الحالة",
  all: "الكل",
  none: "لا توجد مهام رعاية.",
  status: { open: "مفتوحة", done: "منجزة", dismissed: "مُهمَلة" },
  kind: {
    blocked_stage: "متوقفة منذ 3 أيام أو أكثر",
    stalled_stage: "قيد التنفيذ منذ 7 أيام أو أكثر",
  },
  application: "الطلب",
  opened: "فُتحت",
  closed: "أُغلقت",
  draftTitle: "صياغة مقترحة",
  draftNote: "لم يُرسل شيء. عدّل هذا النص وتواصل مع الطالب بنفسك.",
  note: "ملاحظة (اختيارية)",
  noteHint: "ما فعلتَه، أو سبب عدم الحاجة إلى ذلك.",
  markDone: "تمّت",
  dismiss: "إهمال",
  done: {
    done: "تم التعليم كمنجزة. لم يُرسل شيء إلى الطالب.",
    dismiss: "تم الإهمال. لم يُرسل شيء إلى الطالب.",
  },
  actionFailed: "لم ينجح ذلك ولم يتغير شيء.",
  checksTitle: "ما الذي ينظر فيه الوكيل",
  checks: [
    "مراحل مسار الطلبات من المقدَّمة حتى المؤكَّدة.",
    "تُغلق المهمة تلقائيًا عندما تتقدم المرحلة.",
    "لا يغيّر أي طلب ولا يرسل أي رسالة.",
  ],
};

export const CARE_COPY: Record<Locale, CareCopy> = { en, ar };
