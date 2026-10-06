import { describe, expect, it } from "vitest";

import { currentJourneyStage } from "@/components/journey/journey-progress";
import {
  JOURNEY_STAGES,
  type JourneyStage,
  type JourneyStepStatus,
} from "@/server/domain/enums";

function journey(
  statuses: Partial<Record<JourneyStage, JourneyStepStatus>>,
): { stage: JourneyStage; status: JourneyStepStatus }[] {
  return JOURNEY_STAGES.map((stage) => ({
    stage,
    status: statuses[stage] ?? "not_started",
  }));
}

describe("currentJourneyStage", () => {
  it("is the application stage of a new draft", () => {
    expect(
      currentJourneyStage({
        currentStage: "application",
        journey: journey({ discovery: "complete", application: "in_progress" }),
      }),
    ).toBe("application");
  });

  it("follows the server's current stage when that step is still open", () => {
    // The application step stays in progress after the offer: the stage the
    // server names wins over "the first step in progress".
    expect(
      currentJourneyStage({
        currentStage: "acceptance",
        journey: journey({
          discovery: "complete",
          application: "in_progress",
          acceptance: "in_progress",
        }),
      }),
    ).toBe("acceptance");
  });

  it("falls back to the first step under way when the named one is done", () => {
    expect(
      currentJourneyStage({
        currentStage: "visa",
        journey: journey({
          discovery: "complete",
          application: "in_progress",
          visa: "complete",
        }),
      }),
    ).toBe("application");
  });

  it("then to the first step not started", () => {
    expect(
      currentJourneyStage({
        currentStage: "discovery",
        journey: journey({ discovery: "complete", application: "complete" }),
      }),
    ).toBe("acceptance");
  });

  it("is nothing once every step is done", () => {
    const all = Object.fromEntries(
      JOURNEY_STAGES.map((stage) => [stage, "complete"]),
    ) as Record<JourneyStage, JourneyStepStatus>;
    expect(
      currentJourneyStage({ currentStage: "study", journey: journey(all) }),
    ).toBeNull();
  });

  it("does not pick a step marked not applicable", () => {
    expect(
      currentJourneyStage({
        currentStage: "visa",
        journey: journey({ visa: "not_applicable" }),
      }),
    ).not.toBe("visa");
  });
});
