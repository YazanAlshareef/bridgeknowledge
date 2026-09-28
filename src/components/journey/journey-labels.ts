import type {
  ApplicationStatus,
  JourneyStage,
  JourneyStepStatus,
} from "@/server/domain/enums";

/**
 * Copy for the nine journey stages.
 *
 * Every description here was checked against `docs/SECURITY.md`: Bridge
 * Knowledge guides and tracks, it does not grant, secure or issue anything a
 * government or airline actually controls. "Guidance on the documents your
 * appointment will need" is true; "we'll get your visa" is a claim about an
 * authority this platform does not have.
 */
export const STAGE_LABEL: Record<JourneyStage, string> = {
  discovery: "Discovery",
  application: "Application",
  acceptance: "Offer",
  visa: "Visa",
  accommodation: "Accommodation",
  flight: "Flight",
  pre_departure: "Before you fly",
  arrival: "Arrival",
  study: "Study",
};

export const STAGE_DESCRIPTION: Record<JourneyStage, string> = {
  discovery: "You found the school and course.",
  application: "Your application is prepared and sent to the school.",
  acceptance: "The school reviews your application and makes a decision.",
  visa: "Guidance on the documents a visa appointment typically needs.",
  accommodation: "The housing option attached to your application.",
  flight: "Search illustrative flight options and record your choice.",
  pre_departure: "A checklist of what to carry and confirm before you fly.",
  arrival: "Confirm you have arrived and settled in.",
  study: "Your course, accommodation and dates, in one place.",
};

export const STEP_STATUS_LABEL: Record<JourneyStepStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  blocked: "Blocked",
  complete: "Complete",
  not_applicable: "Not applicable",
};

/**
 * An application's status in words, for each side of it.
 *
 * Two audiences, deliberately different: the applicant reads "Not
 * successful" where the school reads "Rejected", and the school's "New,
 * awaiting review" is the applicant's plain "Submitted". Typed over
 * `ApplicationStatus` rather than `string`, so adding a status to the
 * enum fails the typecheck here until both sides have a label, instead of
 * rendering the raw enum value on a dashboard.
 */
export const APPLICATION_STATUS_LABEL: Record<
  "applicant" | "school",
  Record<ApplicationStatus, string>
> = {
  applicant: {
    draft: "Draft — not yet submitted",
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
    submitted: "New — awaiting review",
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
};
