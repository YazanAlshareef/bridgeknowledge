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

/**
 * How a step is drawn on the rail.
 *
 * - `complete`, `blocked`: the server's own words for the step.
 * - `current`: the one step the accent marks.
 * - `earlier`: still `in_progress` in the data but BEFORE the current step.
 *   The application step stays in progress after the school moves on to the
 *   offer, so reading "In progress" beside it and again on the current step
 *   contradicted the accent. It is drawn as passed, not as done (the server
 *   never marked it complete), and is not called "In progress".
 * - `under_way`: in progress and AFTER the current step (the applicant started
 *   a later stage early); still reads "In progress".
 * - `upcoming`: not started, or not applicable.
 */
export type RailState =
  "complete" | "current" | "earlier" | "under_way" | "blocked" | "upcoming";

export function railStates(application: {
  currentStage: JourneyStage;
  journey: readonly { stage: JourneyStage; status: JourneyStepStatus }[];
}): RailState[] {
  const current = currentJourneyStage(application);
  const currentIndex = application.journey.findIndex(
    (step) => step.stage === current,
  );
  return application.journey.map((step, index): RailState => {
    if (step.status === "complete") return "complete";
    if (step.status === "blocked") return "blocked";
    if (step.stage === current) return "current";
    if (step.status === "in_progress") {
      return currentIndex !== -1 && index < currentIndex
        ? "earlier"
        : "under_way";
    }
    return "upcoming";
  });
}
