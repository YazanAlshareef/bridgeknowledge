import type { StepState } from "@/components/ui/stepper";
import type { ApplicationStatus } from "@/server/domain/enums";

/** The six places an application can be on the way to a confirmed place. */
export const PROGRESS_STAGES = [
  "draft",
  "sent",
  "review",
  "offer",
  "accepted",
  "confirmed",
] as const;
export type ProgressStage = (typeof PROGRESS_STAGES)[number];

const STAGE_OF: Record<ApplicationStatus, ProgressStage | null> = {
  draft: "draft",
  submitted: "sent",
  under_review: "review",
  awaiting_documents: "review",
  conditional_offer: "offer",
  offer_issued: "offer",
  offer_accepted: "accepted",
  payment_pending: "accepted",
  confirmed: "confirmed",
  enrolled: "confirmed",
  // An ending, not a place on the way: the page says what happened instead.
  rejected: null,
  withdrawn: null,
  cancelled: null,
};

export interface ProgressStep {
  stage: ProgressStage;
  state: StepState;
}

/** The track for a status, or null when the application has ended. */
export function progressTrack(
  status: ApplicationStatus,
): ProgressStep[] | null {
  const stage = STAGE_OF[status];
  if (stage === null) return null;
  const at = PROGRESS_STAGES.indexOf(stage);
  return PROGRESS_STAGES.map((s, index) => ({
    stage: s,
    state: index < at ? "done" : index === at ? "current" : "upcoming",
  }));
}
