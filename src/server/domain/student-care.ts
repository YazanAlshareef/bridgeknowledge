import type { JourneyStage } from "./enums";

/**
 * Student Care rules (D-0048). Pure: no database, no clock, no model.
 *
 * Care looks at the journey steps that already exist for each application and
 * notices a student who may need a person: a step that has sat "in progress"
 * for a week, or a step that has been "blocked" for three days. It opens a
 * care task for staff with a suggested check-in message. Nothing is sent.
 */

export const CARE_TASK_KINDS = ["stalled_stage", "blocked_stage"] as const;
export type CareTaskKind = (typeof CARE_TASK_KINDS)[number];

export const CARE_TASK_STATUSES = ["open", "done", "dismissed"] as const;
export type CareTaskStatus = (typeof CARE_TASK_STATUSES)[number];

export const CARE_LIMITS = {
  stalledDays: 7,
  blockedDays: 3,
  note: 500,
  draft: 1000,
  /** Tasks one scan may open, so a bad day cannot flood staff. */
  perScan: 100,
  /** Stalled steps one scan looks at. A full page means it may have missed some. */
  scanRows: 1000,
} as const;

/** Applications in these states have a journey someone is walking. */
export const CARE_APPLICATION_STATUSES = [
  "submitted",
  "under_review",
  "awaiting_documents",
  "conditional_offer",
  "offer_issued",
  "offer_accepted",
  "payment_pending",
  "confirmed",
] as const;

const DAY = 24 * 60 * 60 * 1000;

/** The task a step deserves right now, or null. */
export function assessStep(input: {
  status: string;
  updatedAt: Date;
  now: Date;
}): CareTaskKind | null {
  const days = (input.now.getTime() - input.updatedAt.getTime()) / DAY;
  if (input.status === "blocked" && days >= CARE_LIMITS.blockedDays) {
    return "blocked_stage";
  }
  if (input.status === "in_progress" && days >= CARE_LIMITS.stalledDays) {
    return "stalled_stage";
  }
  return null;
}

/** Open is the only state with a way out; done and dismissed are final. */
export function canCloseCareTask(status: CareTaskStatus): boolean {
  return status === "open";
}

const STAGE_EN: Record<JourneyStage, string> = {
  discovery: "choosing a school",
  application: "the application",
  acceptance: "the offer",
  visa: "the visa",
  accommodation: "accommodation",
  flight: "travel",
  pre_departure: "getting ready to leave",
  arrival: "arriving",
  study: "starting to study",
};

const STAGE_AR: Record<JourneyStage, string> = {
  discovery: "البحث عن معهد",
  application: "الطلب",
  acceptance: "عرض القبول",
  visa: "التأشيرة",
  accommodation: "السكن",
  flight: "الرحلة الجوية",
  pre_departure: "قبل السفر",
  arrival: "الوصول",
  study: "الدراسة",
};

/**
 * A suggested check-in for staff to edit and send themselves. Fixed wording,
 * no name, no application details, so there is nothing personal for it to leak
 * and nothing it can promise: it never says a stage will be completed, only
 * that someone is asking.
 */
export function draftCheckIn(
  stage: JourneyStage,
  kind: CareTaskKind,
  locale: "en" | "ar",
): string {
  if (locale === "ar") {
    return kind === "blocked_stage"
      ? `مرحبًا، لاحظنا أن مرحلة «${STAGE_AR[stage]}» متوقفة. هل يمكننا مساعدتك في معرفة ما ينقص؟`
      : `مرحبًا، نتابع معك بخصوص «${STAGE_AR[stage]}». هل هناك ما يحتاج إلى مساعدة؟`;
  }
  return kind === "blocked_stage"
    ? `Hello, we noticed that ${STAGE_EN[stage]} looks stuck. Can we help you work out what is missing?`
    : `Hello, we are checking in about ${STAGE_EN[stage]}. Is there anything you need help with?`;
}
