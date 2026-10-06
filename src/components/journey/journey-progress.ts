import type { JourneyStage, JourneyStepStatus } from "@/server/domain/enums";

/**
 * Which of the nine steps is "the current one", for the timeline's accent.
 *
 * More than one step can be `in_progress` at once (the application stage stays
 * in progress after the school moves on to the offer), so the status alone
 * cannot name one. The application's own `currentStage` is the server's answer;
 * it is used while that step is not yet done, and otherwise the first step
 * that is under way, then the first not started. A finished journey has none.
 */
export function currentJourneyStage(application: {
  currentStage: JourneyStage;
  journey: readonly { stage: JourneyStage; status: JourneyStepStatus }[];
}): JourneyStage | null {
  const open = (status: JourneyStepStatus) =>
    status !== "complete" && status !== "not_applicable";

  const named = application.journey.find(
    (step) => step.stage === application.currentStage,
  );
  if (named && open(named.status)) return named.stage;

  return (
    application.journey.find((step) => step.status === "in_progress")?.stage ??
    application.journey.find((step) => step.status === "not_started")?.stage ??
    null
  );
}
