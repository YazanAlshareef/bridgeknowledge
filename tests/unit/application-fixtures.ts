import type {
  ApplicationDetail,
  JourneyStep,
} from "@/server/services/application.service";
import {
  JOURNEY_STAGES,
  type JourneyStage,
  type JourneyStepStatus,
} from "@/server/domain/enums";

/** Journey steps from a status per stage; any stage not named is not started. */
export function journeySteps(
  statuses: Partial<Record<JourneyStage, JourneyStepStatus>>,
  notes: Partial<Record<JourneyStage, string>> = {},
): JourneyStep[] {
  return JOURNEY_STAGES.map((stage) => ({
    stage,
    status: statuses[stage] ?? "not_started",
    note: notes[stage] ?? null,
    completedAt: null,
  }));
}

/** An application detail; override only what a test is about. */
export function applicationDetail(
  overrides: Partial<ApplicationDetail> = {},
): ApplicationDetail {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    reference: "BK-7F3K9Q",
    status: "draft",
    currentStage: "application",
    intendedStartDate: null,
    durationWeeks: 4,
    quotedTotalMinor: 102000,
    quotedCurrency: "GBP",
    submittedAt: null,
    createdAt: new Date("2026-09-01T10:00:00Z"),
    school: {
      id: "22222222-2222-4222-8222-222222222222",
      slug: "sliema-english",
      name: "Sliema English School",
    },
    city: { nameEn: "Sliema", nameAr: "سليمة" },
    country: { nameEn: "Malta", nameAr: "مالطا" },
    course: {
      id: "33333333-3333-4333-8333-333333333333",
      name: "General English 20",
      slug: "general-20",
    },
    student: { firstName: "Layla", lastName: "Family" },
    accommodation: null,
    journey: journeySteps({
      discovery: "complete",
      application: "in_progress",
    }),
    history: [],
    ...overrides,
  };
}
