import type { JourneyStage, JourneyStepStatus } from "@/server/domain/enums";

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
