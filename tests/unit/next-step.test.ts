import { describe, expect, it } from "vitest";

import {
  nextStepFor,
  type NextStepApplication,
} from "@/components/dashboard/next-step";
import type { ApplicationStatus } from "@/server/domain/enums";

function app(
  id: string,
  status: ApplicationStatus,
  school = "Sliema English School",
): NextStepApplication {
  return {
    id,
    status,
    school: { name: school },
    student: { firstName: "Layla", lastName: "Family" },
  };
}

const none = new Map<string, number>();

function step(
  applications: NextStepApplication[],
  overrides: Partial<Parameters<typeof nextStepFor>[0]> = {},
) {
  return nextStepFor({
    role: "student",
    applications,
    unread: none,
    pendingRequests: { family: 0, representation: 0 },
    activeLinks: 0,
    ...overrides,
  });
}

describe("nextStepFor", () => {
  it("sends a student with nothing yet to find a school", () => {
    expect(step([])).toEqual({ kind: "find_school", forLinked: false });
  });

  it("sends a student whose only applications are closed to find a school", () => {
    expect(step([app("a", "withdrawn"), app("b", "rejected")]).kind).toBe(
      "find_school",
    );
  });

  it("asks a parent with no linked child to link one first", () => {
    expect(step([], { role: "parent", activeLinks: 0 })).toEqual({
      kind: "link_student",
      target: "family",
    });
  });

  it("sends a parent with a linked child on to find a school for them", () => {
    expect(step([], { role: "parent", activeLinks: 1 })).toEqual({
      kind: "find_school",
      forLinked: true,
    });
  });

  it("asks an agent with nobody linked to ask a student first", () => {
    expect(step([], { role: "agent", activeLinks: 0 })).toEqual({
      kind: "link_student",
      target: "representation",
    });
  });

  it("sends an agent with a linked student to a school's page", () => {
    expect(step([], { role: "agent", activeLinks: 2 })).toEqual({
      kind: "find_school",
      forLinked: true,
    });
  });

  it("names a draft as the thing to submit", () => {
    const result = step([app("a", "draft")]);
    expect(result.kind).toBe("submit_draft");
  });

  it("puts an offer to accept above everything else", () => {
    const result = step(
      [app("d", "draft"), app("m", "submitted"), app("o", "offer_issued")],
      {
        unread: new Map([["m", 3]]),
        pendingRequests: { family: 1, representation: 0 },
      },
    );
    expect(result).toMatchObject({
      kind: "accept_offer",
      application: { id: "o" },
    });
  });

  it("puts a request for documents above a new message and a draft", () => {
    const result = step([app("d", "draft"), app("w", "awaiting_documents")], {
      unread: new Map([["d", 1]]),
    });
    expect(result).toMatchObject({
      kind: "documents",
      application: { id: "w" },
    });
  });

  it("puts a new message above a draft and says how many", () => {
    const result = step([app("d", "draft"), app("m", "under_review")], {
      unread: new Map([["m", 2]]),
    });
    expect(result).toMatchObject({
      kind: "read_messages",
      unread: 2,
      application: { id: "m" },
    });
  });

  it("puts a link request to answer above a draft but below a message", () => {
    expect(
      step([app("d", "draft")], {
        pendingRequests: { family: 0, representation: 1 },
      }),
    ).toEqual({ kind: "answer_request", target: "representation" });
    expect(
      step([app("d", "draft")], {
        pendingRequests: { family: 1, representation: 1 },
      }),
    ).toEqual({ kind: "answer_request", target: "family" });
    expect(
      step([app("m", "submitted")], {
        pendingRequests: { family: 1, representation: 0 },
        unread: new Map([["m", 1]]),
      }).kind,
    ).toBe("read_messages");
  });

  it("uses an accepted offer, payment and confirmation as the journey to continue", () => {
    for (const status of [
      "offer_accepted",
      "payment_pending",
      "confirmed",
    ] as const) {
      expect(step([app("a", status)]).kind).toBe("continue_journey");
    }
  });

  it("waits, with no demand, while the school reviews", () => {
    expect(step([app("a", "submitted")]).kind).toBe("waiting");
    expect(step([app("a", "under_review")]).kind).toBe("waiting");
    expect(step([app("a", "conditional_offer")]).kind).toBe(
      "conditional_offer",
    );
  });

  it("notes an enrolment when it is all there is", () => {
    expect(step([app("a", "enrolled")]).kind).toBe("enrolled");
  });

  it("takes the first of two applications of the same weight", () => {
    const result = step([app("first", "draft"), app("second", "draft")]);
    expect(result).toMatchObject({ application: { id: "first" } });
  });

  it("counts a message on a closed application too", () => {
    const result = step([app("w", "withdrawn")], {
      unread: new Map([["w", 1]]),
    });
    expect(result.kind).toBe("read_messages");
  });
});
