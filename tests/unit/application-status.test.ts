import { describe, expect, it } from "vitest";

import {
  allowedTransitionsFrom,
  applicantStageIsOpen,
  APPLICANT_STAGES,
  canTransition,
  checkTransition,
  isTerminalStatus,
  roleCanSetStatus,
} from "@/server/domain/application-status";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "@/server/domain/enums";

describe("application status transitions", () => {
  it("covers every declared status", () => {
    for (const status of APPLICATION_STATUSES) {
      expect(() => allowedTransitionsFrom(status)).not.toThrow();
    }
  });

  it("treats decided outcomes as terminal", () => {
    expect(isTerminalStatus("enrolled")).toBe(true);
    expect(isTerminalStatus("rejected")).toBe(true);
    expect(isTerminalStatus("withdrawn")).toBe(true);
    expect(isTerminalStatus("cancelled")).toBe(true);
  });

  it("never allows a transition out of a terminal status", () => {
    const terminal = APPLICATION_STATUSES.filter(isTerminalStatus);
    for (const from of terminal) {
      for (const to of APPLICATION_STATUSES) {
        expect(canTransition(from, to)).toBe(false);
      }
    }
  });

  it("rejects skipping the review stage", () => {
    // The whole point of the state machine: no jumping draft -> enrolled.
    expect(canTransition("draft", "enrolled")).toBe(false);
    expect(canTransition("draft", "offer_issued")).toBe(false);
    expect(canTransition("submitted", "confirmed")).toBe(false);
  });

  it("allows the happy path end to end", () => {
    const happyPath: ApplicationStatus[] = [
      "draft",
      "submitted",
      "under_review",
      "offer_issued",
      "offer_accepted",
      "payment_pending",
      "confirmed",
      "enrolled",
    ];

    for (let i = 0; i < happyPath.length - 1; i += 1) {
      expect(canTransition(happyPath[i]!, happyPath[i + 1]!)).toBe(true);
    }
  });

  it("never lists a status as its own successor", () => {
    for (const status of APPLICATION_STATUSES) {
      expect(allowedTransitionsFrom(status)).not.toContain(status);
    }
  });
});

describe("who may set a status", () => {
  it("does not let a student issue their own offer", () => {
    expect(roleCanSetStatus("student", "offer_issued")).toBe(false);
    expect(roleCanSetStatus("student", "confirmed")).toBe(false);
    expect(roleCanSetStatus("student", "enrolled")).toBe(false);
  });

  it("does not let a school accept an offer on the applicant's behalf", () => {
    expect(roleCanSetStatus("school", "offer_accepted")).toBe(false);
  });

  it("lets a school drive its own review decisions", () => {
    expect(roleCanSetStatus("school", "under_review")).toBe(true);
    expect(roleCanSetStatus("school", "offer_issued")).toBe(true);
    expect(roleCanSetStatus("school", "rejected")).toBe(true);
  });

  it("lets applicants submit and withdraw", () => {
    for (const role of ["student", "parent", "agent"] as const) {
      expect(roleCanSetStatus(role, "submitted")).toBe(true);
      expect(roleCanSetStatus(role, "withdrawn")).toBe(true);
    }
  });

  it("permits admin everywhere", () => {
    for (const status of APPLICATION_STATUSES) {
      expect(roleCanSetStatus("admin", status)).toBe(true);
    }
  });
});

describe("checkTransition", () => {
  it("reports an invalid transition before a role problem", () => {
    const result = checkTransition("draft", "enrolled", "student");
    expect(result).toEqual({ ok: false, reason: "invalid_transition" });
  });

  it("reports a role problem on an otherwise valid transition", () => {
    const result = checkTransition("under_review", "offer_issued", "student");
    expect(result).toEqual({ ok: false, reason: "role_not_permitted" });
  });

  it("accepts a valid transition by a permitted role", () => {
    expect(checkTransition("submitted", "under_review", "school")).toEqual({
      ok: true,
    });
  });
});

describe("when the applicant's own journey steps open", () => {
  it("names the six steps from the visa on", () => {
    expect([...APPLICANT_STAGES]).toEqual([
      "visa",
      "accommodation",
      "flight",
      "pre_departure",
      "arrival",
      "study",
    ]);
  });

  it("opens them from an accepted offer, and not before", () => {
    const open: ApplicationStatus[] = [
      "offer_accepted",
      "payment_pending",
      "confirmed",
      "enrolled",
    ];
    for (const status of APPLICATION_STATUSES) {
      expect(applicantStageIsOpen(status), status).toBe(open.includes(status));
    }
  });
});
