import type { Locale } from "@/lib/locale";
import type {
  ApplicationStatus,
  JourneyStage,
  JourneyStepStatus,
} from "@/server/domain/enums";

/**
 * Copy for the nine journey stages, in both product locales.
 *
 * Every description here was checked against `docs/SECURITY.md`: Bridge
 * Knowledge guides and tracks, it does not grant, secure or issue anything a
 * government or airline actually controls. "Guidance on the documents your
 * appointment will need" is true; "we'll get your visa" is a claim about an
 * authority this platform does not have. The Arabic says the same, no more.
 *
 * The Arabic stage names match the homepage's journey section
 * (`home-copy.ts`), so a stage is called the same thing everywhere.
 */
export const STAGE_LABEL: Record<Locale, Record<JourneyStage, string>> = {
  en: {
    discovery: "Discovery",
    application: "Application",
    acceptance: "Offer",
    visa: "Visa",
    accommodation: "Accommodation",
    flight: "Flight",
    pre_departure: "Before you fly",
    arrival: "Arrival",
    study: "Study",
  },
  ar: {
    discovery: "البحث عن معهد",
    application: "الطلب",
    acceptance: "عرض القبول",
    visa: "التأشيرة",
    accommodation: "السكن",
    flight: "الرحلة الجوية",
    pre_departure: "قبل السفر",
    arrival: "الوصول",
    study: "الدراسة",
  },
};

export const STAGE_DESCRIPTION: Record<Locale, Record<JourneyStage, string>> = {
  en: {
    discovery: "You found the school and course.",
    application: "Your application is prepared and sent to the school.",
    acceptance: "The school reviews your application and makes a decision.",
    visa: "Guidance on the documents a visa appointment typically needs.",
    accommodation: "The housing option attached to your application.",
    flight: "Search illustrative flight options and record your choice.",
    pre_departure: "A checklist of what to carry and confirm before you fly.",
    arrival: "Confirm you have arrived and settled in.",
    study: "Your course, accommodation and dates, in one place.",
  },
  ar: {
    discovery: "لقيت المعهد والدورة.",
    application: "طلبك يتجهز ويوصل للمعهد.",
    acceptance: "المعهد يراجع طلبك ويقرر.",
    visa: "إرشادات عن المستندات اللي يحتاجها موعد التأشيرة عادةً.",
    accommodation: "خيار السكن المرتبط بطلبك.",
    flight: "دوّر على رحلات توضيحية وسجّل اختيارك.",
    pre_departure: "قائمة باللي تحمله وتتأكد منه قبل ما تسافر.",
    arrival: "أكّد إنك وصلت واستقريت.",
    study: "دورتك وسكنك ومواعيدك، كلها في مكان واحد.",
  },
};

export const STEP_STATUS_LABEL: Record<
  Locale,
  Record<JourneyStepStatus, string>
> = {
  en: {
    not_started: "Not started",
    in_progress: "In progress",
    blocked: "Blocked",
    complete: "Complete",
    not_applicable: "Not applicable",
  },
  ar: {
    not_started: "ما بدأت",
    in_progress: "جارية",
    blocked: "متوقفة",
    complete: "مكتملة",
    not_applicable: "لا تنطبق",
  },
};

/**
 * The word for a step that is still `in_progress` in the data but sits before
 * the current step (see `railStates`): passed on, not finished, and not "In
 * progress" beside the step that is.
 */
export const EARLIER_STEP_LABEL: Record<Locale, string> = {
  en: "Earlier step",
  ar: "مرحلة سابقة",
};

/**
 * An application's status in words, for each side of it and each locale.
 *
 * Two audiences, deliberately different: the applicant reads "Not
 * successful" where the school reads "Rejected", and the school's "New,
 * awaiting review" is the applicant's plain "Submitted". Typed over
 * `ApplicationStatus` rather than `string`, so adding a status to the
 * enum fails the typecheck here until every side has a label, instead of
 * rendering the raw enum value on a dashboard.
 */
export const APPLICATION_STATUS_LABEL: Record<
  Locale,
  Record<"applicant" | "school", Record<ApplicationStatus, string>>
> = {
  en: {
    applicant: {
      draft: "Draft, not yet submitted",
      submitted: "Submitted",
      under_review: "Under review",
      awaiting_documents: "Awaiting documents",
      conditional_offer: "Conditional offer",
      offer_issued: "Offer issued",
      offer_accepted: "Offer accepted",
      payment_pending: "Payment pending",
      confirmed: "Confirmed",
      enrolled: "Enrolled",
      rejected: "Not successful",
      withdrawn: "Withdrawn",
      cancelled: "Cancelled",
    },
    school: {
      draft: "Draft",
      submitted: "New, awaiting review",
      under_review: "Under review",
      awaiting_documents: "Awaiting documents",
      conditional_offer: "Conditional offer made",
      offer_issued: "Offer issued",
      offer_accepted: "Offer accepted",
      payment_pending: "Payment pending",
      confirmed: "Confirmed",
      enrolled: "Enrolled",
      rejected: "Rejected",
      withdrawn: "Withdrawn",
      cancelled: "Cancelled",
    },
  },
  ar: {
    applicant: {
      draft: "مسودة، لم تُرسل",
      submitted: "تم الإرسال",
      under_review: "قيد المراجعة",
      awaiting_documents: "بانتظار المستندات",
      conditional_offer: "عرض قبول مشروط",
      offer_issued: "وصلك عرض قبول",
      offer_accepted: "قبلت العرض",
      payment_pending: "بانتظار الدفع",
      confirmed: "مؤكد",
      enrolled: "ملتحق",
      rejected: "لم يُقبل",
      withdrawn: "انسحبت",
      cancelled: "ملغى",
    },
    school: {
      draft: "مسودة",
      submitted: "جديد، بانتظار المراجعة",
      under_review: "قيد المراجعة",
      awaiting_documents: "بانتظار المستندات",
      conditional_offer: "صدر عرض قبول مشروط",
      offer_issued: "صدر عرض القبول",
      offer_accepted: "قبِل العرض",
      payment_pending: "بانتظار الدفع",
      confirmed: "مؤكد",
      enrolled: "ملتحق",
      rejected: "مرفوض",
      withdrawn: "انسحب",
      cancelled: "ملغى",
    },
  },
};
