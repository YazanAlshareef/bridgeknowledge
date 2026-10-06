import { describe, expect, it } from "vitest";

import {
  currentJourneyStage,
  railStates,
} from "@/components/journey/journey-progress";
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

describe("railStates", () => {
  const states = (
    currentStage: JourneyStage,
    statuses: Partial<Record<JourneyStage, JourneyStepStatus>>,
  ) =>
    railStates({
      currentStage,
      journey: journey(statuses),
    });

  it("calls the current step current and an untouched later one upcoming", () => {
    const result = states("application", {
      discovery: "complete",
      application: "in_progress",
    });
    expect(result[0]).toBe("complete");
    expect(result[1]).toBe("current");
    expect(result[2]).toBe("upcoming");
  });

  it("does not let a step BEFORE the current one read In progress", () => {
    // After an offer is accepted the application step is still in_progress in
    // the data, while the offer step is the current one.
    const result = states("acceptance", {
      discovery: "complete",
      application: "in_progress",
      acceptance: "in_progress",
    });
    expect(result[1]).toBe("earlier");
    expect(result[2]).toBe("current");
    // Exactly one step is current, and only one reads as under way now.
    expect(result.filter((s) => s === "current")).toHaveLength(1);
  });

  it("keeps an in-progress step AFTER the current one in progress", () => {
    const result = states("application", {
      discovery: "complete",
      application: "in_progress",
      visa: "in_progress",
    });
    expect(result[1]).toBe("current");
    expect(result[3]).toBe("under_way");
  });

  it("keeps blocked and complete as they are, whatever the current step", () => {
    const result = states("acceptance", {
      discovery: "complete",
      application: "blocked",
      acceptance: "in_progress",
    });
    expect(result[0]).toBe("complete");
    expect(result[1]).toBe("blocked");
  });

  it("has no current step in a finished journey", () => {
    const all = Object.fromEntries(
      JOURNEY_STAGES.map((stage) => [stage, "complete"]),
    ) as Record<JourneyStage, JourneyStepStatus>;
    expect(states("study", all).every((s) => s === "complete")).toBe(true);
  });

  it("maps not applicable to upcoming", () => {
    expect(states("application", { visa: "not_applicable" })[3]).toBe(
      "upcoming",
    );
  });
});
