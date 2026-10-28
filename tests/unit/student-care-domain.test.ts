import { describe, expect, it } from "vitest";

import { JOURNEY_STAGES } from "@/server/domain/enums";
import {
  CARE_LIMITS,
  CARE_TASK_KINDS,
  assessStep,
  canCloseCareTask,
  draftCheckIn,
} from "@/server/domain/student-care";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-10-12T12:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * DAY);

describe("assessStep", () => {
  it("flags a step blocked for three days, not two", () => {
    expect(assessStep({ status: "blocked", updatedAt: ago(3), now })).toBe(
      "blocked_stage",
    );
    expect(
      assessStep({ status: "blocked", updatedAt: ago(2.9), now }),
    ).toBeNull();
  });

  it("flags a step in progress for a week, not six days", () => {
    expect(assessStep({ status: "in_progress", updatedAt: ago(7), now })).toBe(
      "stalled_stage",
    );
    expect(
      assessStep({ status: "in_progress", updatedAt: ago(6.9), now }),
    ).toBeNull();
  });

  it("never flags a step that is finished, not started or not applicable", () => {
    for (const status of ["complete", "not_started", "not_applicable"]) {
      expect(assessStep({ status, updatedAt: ago(400), now })).toBeNull();
    }
  });

  it("checks a blocked step sooner than one that is merely in progress", () => {
    expect(CARE_LIMITS.blockedDays).toBeLessThan(CARE_LIMITS.stalledDays);
  });
});

describe("canCloseCareTask", () => {
  it("lets only an open task be closed", () => {
    expect(canCloseCareTask("open")).toBe(true);
    expect(canCloseCareTask("done")).toBe(false);
    expect(canCloseCareTask("dismissed")).toBe(false);
  });
});

describe("draftCheckIn", () => {
  it("writes a draft for every stage, kind and language, within the stored limit", () => {
    for (const stage of JOURNEY_STAGES) {
      for (const kind of CARE_TASK_KINDS) {
        for (const locale of ["en", "ar"] as const) {
          const text = draftCheckIn(stage, kind, locale);
          expect(text.length).toBeGreaterThan(10);
          expect(text.length).toBeLessThanOrEqual(CARE_LIMITS.draft);
        }
      }
    }
  });

  it("is Arabic for Arabic and English for English", () => {
    expect(draftCheckIn("visa", "blocked_stage", "ar")).toMatch(/[؀-ۿ]/);
    expect(draftCheckIn("visa", "blocked_stage", "en")).not.toMatch(/[؀-ۿ]/);
  });

  it("promises nothing about the outcome", () => {
    for (const stage of JOURNEY_STAGES) {
      for (const kind of CARE_TASK_KINDS) {
        expect(draftCheckIn(stage, kind, "en")).not.toMatch(
          /guarantee|will be approved|will be completed|refund|by tomorrow/i,
        );
      }
    }
  });
});
