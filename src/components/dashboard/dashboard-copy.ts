import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import type { Locale } from "@/lib/locale";

import type { NextStep } from "./next-step";

/**
 * Every string on the dashboard, in both languages. Gulf register in Arabic
 * (معهد for school, قدّم for apply, محفوظة for saved), no em dashes. What the
 * dashboard already said is reused word for word; the next-step card and the
 * split-out empty states are new and are listed for a native read in
 * `docs/TASKS.md`.
 *
 * Wording rules for the next-step card: it states what the family can do
 * next, never what Bridge Knowledge will do for them. Nothing here promises a
 * decision, a visa or an approval, and the word "submitted" is kept out of it
 * because the application list below already names that status.
 */
export interface NextStepText {
  title: string;
  description: string;
  cta: string;
  /** Where the call to action goes. */
  href: string;
  /** "Layla's application", for a parent or agent holding several people's. */
  subject: string | null;
}

export interface DashboardCopy {
  title: string;
  signedInAs: (role: string) => string;
  roles: {
    student: string;
    parent: string;
    agent: string;
    admin: string;
    school: string;
  };
  applications: string;
  findSchool: string;
  emptyTitle: string;
  emptyStudent: string;
  emptyParent: string;
  emptyAgent: string;
  saved: string;
  savedCount: (n: number) => string;
  noLongerListed: string;
  savedEmptyTitle: string;
  savedEmpty: string;
  family: string;
  representing: string;
  counsellors: string;
  forPerson: (name: string) => string;
  compare: string;
  nextStepEyebrow: string;
  nextStep: (
    step: NextStep,
    context: { role: "student" | "parent" | "agent" },
  ) => NextStepText;
}

function personName(application: {
  student: { firstName: string; lastName: string };
}) {
  return `${application.student.firstName} ${application.student.lastName}`;
}

function applicationHref(id: string) {
  return `/applications/${id}`;
}

const EN: DashboardCopy = {
  title: "Your dashboard",
  signedInAs: (role) => `Signed in as ${role}.`,
  roles: {
    student: "a student",
    parent: "a parent",
    agent: "a counsellor or agency",
    admin: "an administrator",
    school: "a school",
  },
  applications: "Your applications",
  findSchool: "Find a school",
  emptyTitle: "No applications yet",
  emptyStudent: "Find a school and start one. It takes a minute.",
  emptyParent:
    "Find a school and start one for your child once their account is linked. It takes a minute.",
  // An agent applies only for a linked student (D-0026), so "start one" would
  // point it at a button the server refuses until a student has accepted.
  emptyAgent:
    "Once a student agrees to let you represent them, open a school's page and choose them under “Applying for”.",
  saved: "Saved schools",
  savedCount: (n) => `${n} ${n === 1 ? "school" : "schools"}`,
  noLongerListed: "No longer listed",
  savedEmptyTitle: "Nothing saved yet",
  savedEmpty:
    "Use the save button on a school’s page to keep track of it here.",
  family: "Family",
  representing: "Students you represent",
  counsellors: "Counsellors and agencies",
  forPerson: (name) => `For ${name}`,
  compare: "Compare saved schools",
  nextStepEyebrow: "Your next step",
  nextStep: (step, { role }) => {
    const other = role !== "student";
    switch (step.kind) {
      case "accept_offer":
        return {
          title: `You have an offer from ${step.application.school.name}`,
          description:
            "Open the application to read the offer, then accept it to carry on.",
          cta: "Review the offer",
          href: applicationHref(step.application.id),
          subject: other ? `Applicant: ${personName(step.application)}` : null,
        };
      case "documents":
        return {
          title: `${step.application.school.name} is waiting for documents`,
          description:
            "Open the application and message the school about what it needs.",
          cta: "Open application",
          href: applicationHref(step.application.id),
          subject: other ? `Applicant: ${personName(step.application)}` : null,
        };
      case "read_messages":
        return {
          title: `${step.unread} new ${step.unread === 1 ? "message" : "messages"} from ${step.application.school.name}`,
          description: "Read and reply in the application.",
          cta: "Read messages",
          href: applicationHref(step.application.id),
          subject: other ? `Applicant: ${personName(step.application)}` : null,
        };
      case "answer_request":
        return {
          title: "A request is waiting for your answer",
          description:
            step.target === "family"
              ? "A parent or guardian asked to link to your account. Accept or decline it in the section below."
              : "A counsellor or agency asked to represent you. Accept or decline it in the section below.",
          cta: "See the request",
          href: `#${step.target}`,
          subject: null,
        };
      case "submit_draft":
        return {
          title: other
            ? `Submit the application to ${step.application.school.name}`
            : `Submit your application to ${step.application.school.name}`,
          description:
            "The draft is saved here. The school sees it only once you submit it.",
          cta: "Review and submit",
          href: applicationHref(step.application.id),
          subject: other ? `Applicant: ${personName(step.application)}` : null,
        };
      case "continue_journey":
        return {
          title: other
            ? `Continue the journey with ${step.application.school.name}`
            : `Continue your journey with ${step.application.school.name}`,
          description:
            "Open the application for the next stages: visa guidance, accommodation and the flight.",
          cta: "Continue",
          href: applicationHref(step.application.id),
          subject: other ? `Applicant: ${personName(step.application)}` : null,
        };
      case "conditional_offer":
        return {
          title: `${step.application.school.name} made a conditional offer`,
          description:
            "The school will confirm once its conditions are met. Check the application and its messages for what it needs.",
          cta: "Open application",
          href: applicationHref(step.application.id),
          subject: other ? `Applicant: ${personName(step.application)}` : null,
        };
      case "waiting":
        return {
          title: `Waiting for ${step.application.school.name}`,
          description:
            "The school is reviewing the application. Its decision appears on the application, and there are no email notifications yet.",
          cta: "View application",
          href: applicationHref(step.application.id),
          subject: other ? `Applicant: ${personName(step.application)}` : null,
        };
      case "enrolled":
        return {
          title: `Enrolled at ${step.application.school.name}`,
          description: "Open the application to see the journey and messages.",
          cta: "Open application",
          href: applicationHref(step.application.id),
          subject: other ? `Applicant: ${personName(step.application)}` : null,
        };
      case "link_student":
        return step.target === "family"
          ? {
              title: "Link your child’s account",
              description:
                "Once they accept, you can see their applications and apply for them.",
              cta: "Link an account",
              href: "#family",
              subject: null,
            }
          : {
              title: "Ask a student to let you represent them",
              description:
                "An agent applies only for a student who has agreed. Send a request in the section below.",
              cta: "Add a student",
              href: "#representation",
              subject: null,
            };
      case "find_school":
        return step.forLinked
          ? {
              title: "Find a school and apply for a linked student",
              description:
                "Open a course and choose the student under “Applying for”.",
              cta: "Browse schools",
              href: "/schools",
              subject: null,
            }
          : {
              title: "Find a school and start an application",
              description:
                "It takes a minute to start, and you can leave it as a draft.",
              cta: "Browse schools",
              href: "/schools",
              subject: null,
            };
    }
  },
};

const AR: DashboardCopy = {
  title: "لوحتي",
  signedInAs: (role) => `تم تسجيل دخولك ${role}.`,
  roles: {
    student: "بحساب طالب",
    parent: "بحساب ولي أمر",
    agent: "بحساب مستشار تعليمي أو وكالة",
    admin: "بحساب مشرف",
    school: "بحساب معهد",
  },
  applications: "طلباتك",
  findSchool: "ابحث عن معهد",
  emptyTitle: "ما عندك طلبات للحين",
  emptyStudent: "ابحث عن معهد وابدأ طلبك، فهذا لا يستغرق إلا دقيقة.",
  emptyParent:
    "ابحث عن معهد وابدأ الطلب لولدك أو بنتك بعد ما يتربط حسابهم، فهذا لا يستغرق إلا دقيقة.",
  emptyAgent:
    "أول ما يوافق الطالب إنك تمثّله، افتح صفحة أي معهد واختاره من «التقديم عن».",
  saved: "المعاهد المحفوظة",
  savedCount: (n) => arabicCount(n, ARABIC_NOUNS.school),
  noLongerListed: "لم يعد مدرجًا",
  savedEmptyTitle: "ما حفظت شي للحين",
  savedEmpty: "استخدم زر الحفظ في صفحة المعهد عشان يظهر هنا.",
  family: "العائلة",
  representing: "الطلاب اللي تمثّلهم",
  counsellors: "المستشارون التعليميون والوكالات",
  forPerson: (name) => `باسم ${name}`,
  compare: "قارن المعاهد المحفوظة",
  nextStepEyebrow: "خطوتك التالية",
  nextStep: (step, { role }) => {
    const other = role !== "student";
    switch (step.kind) {
      case "accept_offer":
        return {
          title: `وصلك عرض قبول من ${step.application.school.name}`,
          description: "افتح الطلب وراجع العرض، وبعدها اقبله عشان تكمّل.",
          cta: "راجع العرض",
          href: applicationHref(step.application.id),
          subject: other ? `طلب ${personName(step.application)}` : null,
        };
      case "documents":
        return {
          title: `${step.application.school.name} بانتظار المستندات`,
          description: "افتح الطلب وراسل المعهد عن اللي يحتاجه.",
          cta: "افتح الطلب",
          href: applicationHref(step.application.id),
          subject: other ? `طلب ${personName(step.application)}` : null,
        };
      case "read_messages":
        return {
          title: `${arabicCount(step.unread, ARABIC_NOUNS.newMessage)} من ${step.application.school.name}`,
          description: "اقرأها ورد عليها من الطلب.",
          cta: "اقرأ الرسائل",
          href: applicationHref(step.application.id),
          subject: other ? `طلب ${personName(step.application)}` : null,
        };
      case "answer_request":
        return {
          title: "فيه طلب ينتظر ردك",
          description:
            step.target === "family"
              ? "طلب أحد الوالدين أو ولي الأمر ربط حسابه بحسابك. اقبله أو ارفضه من القسم أدناه."
              : "طلب مستشار تعليمي أو وكالة أن يمثّلك. اقبله أو ارفضه من القسم أدناه.",
          cta: "شوف الطلب",
          href: `#${step.target}`,
          subject: null,
        };
      case "submit_draft":
        return {
          title: other
            ? `أرسل الطلب إلى ${step.application.school.name}`
            : `أرسل طلبك إلى ${step.application.school.name}`,
          description: "المسودة محفوظة هنا، والمعهد ما يشوفها إلا لما ترسلها.",
          cta: "راجع وأرسل",
          href: applicationHref(step.application.id),
          subject: other ? `طلب ${personName(step.application)}` : null,
        };
      case "continue_journey":
        return {
          title: other
            ? `تابع مسار الطلب مع ${step.application.school.name}`
            : `تابع مسار طلبك مع ${step.application.school.name}`,
          description:
            "افتح الطلب وتابع المراحل التالية: إرشادات التأشيرة والسكن والرحلة الجوية.",
          cta: "كمّل",
          href: applicationHref(step.application.id),
          subject: other ? `طلب ${personName(step.application)}` : null,
        };
      case "conditional_offer":
        return {
          title: `أصدر ${step.application.school.name} عرض قبول مشروط`,
          description:
            "سيؤكد المعهد القبول عند استيفاء الشروط. اطّلع على الطلب ورسائله لتعرف المطلوب.",
          cta: "افتح الطلب",
          href: applicationHref(step.application.id),
          subject: other ? `طلب ${personName(step.application)}` : null,
        };
      case "waiting":
        return {
          title: `بانتظار ${step.application.school.name}`,
          description:
            "المعهد يراجع الطلب. يظهر القرار في الطلب، ولا توجد تنبيهات بالبريد الإلكتروني بعد.",
          cta: "شوف الطلب",
          href: applicationHref(step.application.id),
          subject: other ? `طلب ${personName(step.application)}` : null,
        };
      case "enrolled":
        return {
          title: `تم تأكيد الالتحاق في ${step.application.school.name}`,
          description: "افتح الطلب لترى مسار الطلب والرسائل.",
          cta: "افتح الطلب",
          href: applicationHref(step.application.id),
          subject: other ? `طلب ${personName(step.application)}` : null,
        };
      case "link_student":
        return step.target === "family"
          ? {
              title: "اربط حساب ولدك أو بنتك",
              description: "أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم.",
              cta: "اربط حساب",
              href: "#family",
              subject: null,
            }
          : {
              title: "اطلب من طالب الموافقة على تمثيلك له",
              description:
                "يقدّم المستشار التعليمي طلبًا عن طالب وافق عليه فقط. أرسل طلبًا من القسم أدناه.",
              cta: "أضف طالب",
              href: "#representation",
              subject: null,
            };
      case "find_school":
        return step.forLinked
          ? {
              title: "ابحث عن معهد وقدّم عن طالب مربوط معك",
              description: "افتح صفحة دورة واختر الطالب من «التقديم عن».",
              cta: "تصفح المعاهد",
              href: "/schools",
              subject: null,
            }
          : {
              title: "ابحث عن معهد وابدأ طلبك",
              description: "تبدأه بدقيقة، وتقدر تخليه مسودة.",
              cta: "تصفح المعاهد",
              href: "/schools",
              subject: null,
            };
    }
  },
};

export const DASHBOARD_COPY: Record<Locale, DashboardCopy> = {
  en: EN,
  ar: AR,
};
