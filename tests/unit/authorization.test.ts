import { describe, expect, it } from "vitest";

import {
  type ApplicationAccessSubject,
  canAccessApplication,
} from "@/server/auth/application-access";
import {
  type Actor,
  anonymousActor,
  canAccessStudent,
  canAdministerSchool,
  requireRole,
  requireUser,
  systemActor,
} from "@/server/auth/context";
import { AppError } from "@/server/errors";

const STUDENT_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_STUDENT_ID = "22222222-2222-2222-2222-222222222222";
const PARENT_ID = "33333333-3333-3333-3333-333333333333";
const AGENT_ID = "44444444-4444-4444-4444-444444444444";
const OTHER_AGENT_ID = "55555555-5555-5555-5555-555555555555";
const SCHOOL_USER_ID = "66666666-6666-6666-6666-666666666666";
const SCHOOL_ID = "77777777-7777-7777-7777-777777777777";
const OTHER_SCHOOL_ID = "88888888-8888-8888-8888-888888888888";

function user(overrides: Partial<Extract<Actor, { kind: "user" }>>): Actor {
  return {
    kind: "user",
    userId: STUDENT_ID,
    role: "student",
    schoolIds: [],
    guardedStudentIds: [],
    ...overrides,
  };
}

const student = user({ userId: STUDENT_ID, role: "student" });
const otherStudent = user({ userId: OTHER_STUDENT_ID, role: "student" });
const guardianParent = user({
  userId: PARENT_ID,
  role: "parent",
  guardedStudentIds: [STUDENT_ID],
});
const unrelatedParent = user({
  userId: PARENT_ID,
  role: "parent",
  guardedStudentIds: [],
});
const assignedAgent = user({ userId: AGENT_ID, role: "agent" });
const otherAgent = user({ userId: OTHER_AGENT_ID, role: "agent" });
const schoolStaff = user({
  userId: SCHOOL_USER_ID,
  role: "school",
  schoolIds: [SCHOOL_ID],
});
const admin = user({
  userId: "99999999-9999-9999-9999-999999999999",
  role: "admin",
});

const application: ApplicationAccessSubject = {
  studentUserId: STUDENT_ID,
  parentUserId: null,
  assignedAgentUserId: AGENT_ID,
  schoolId: SCHOOL_ID,
  submittedAt: new Date("2026-09-01T00:00:00Z"),
};

describe("requireUser / requireRole", () => {
  it("rejects anonymous callers", () => {
    expect(() => requireUser(anonymousActor)).toThrow(AppError);
    try {
      requireUser(anonymousActor);
    } catch (error) {
      expect((error as AppError).code).toBe("unauthenticated");
    }
  });

  it("rejects a user whose role is not permitted", () => {
    try {
      requireRole(student, "admin");
      throw new Error("expected requireRole to throw");
    } catch (error) {
      expect((error as AppError).code).toBe("forbidden");
    }
  });

  it("accepts a permitted role", () => {
    expect(requireRole(schoolStaff, "school", "admin").userId).toBe(
      SCHOOL_USER_ID,
    );
  });

  it("does not treat a system actor as an authenticated user", () => {
    // A background job has no user identity and must not satisfy requireUser.
    expect(() => requireUser(systemActor("seed"))).toThrow(AppError);
  });
});

describe("canAccessStudent", () => {
  it("lets a student read their own record", () => {
    expect(canAccessStudent(student, STUDENT_ID)).toBe(true);
  });

  it("blocks a student from reading another student", () => {
    expect(canAccessStudent(student, OTHER_STUDENT_ID)).toBe(false);
  });

  it("lets a verified guardian read their child", () => {
    expect(canAccessStudent(guardianParent, STUDENT_ID)).toBe(true);
  });

  it("blocks a parent with no active guardianship", () => {
    // The critical case: being a parent is not itself authorisation.
    expect(canAccessStudent(unrelatedParent, STUDENT_ID)).toBe(false);
  });

  it("blocks anonymous callers", () => {
    expect(canAccessStudent(anonymousActor, STUDENT_ID)).toBe(false);
  });
});

describe("canAdministerSchool", () => {
  it("allows a member of that school", () => {
    expect(canAdministerSchool(schoolStaff, SCHOOL_ID)).toBe(true);
  });

  it("blocks a school user for a school they do not belong to", () => {
    expect(canAdministerSchool(schoolStaff, OTHER_SCHOOL_ID)).toBe(false);
  });

  it("blocks a student", () => {
    expect(canAdministerSchool(student, SCHOOL_ID)).toBe(false);
  });
});

describe("canAccessApplication", () => {
  it("lets the applicant read and update", () => {
    expect(canAccessApplication(student, application, "read")).toBe(true);
    expect(canAccessApplication(student, application, "update")).toBe(true);
  });

  it("blocks an unrelated student entirely", () => {
    for (const action of ["read", "update", "transition_status"] as const) {
      expect(canAccessApplication(otherStudent, application, action)).toBe(
        false,
      );
    }
  });

  it("lets the receiving school read but never edit the applicant's details", () => {
    expect(canAccessApplication(schoolStaff, application, "read")).toBe(true);
    expect(canAccessApplication(schoolStaff, application, "update")).toBe(
      false,
    );
    expect(
      canAccessApplication(schoolStaff, application, "transition_status"),
    ).toBe(true);
  });

  it("blocks a school that is not the receiving school", () => {
    const foreignSchoolStaff = user({
      userId: SCHOOL_USER_ID,
      role: "school",
      schoolIds: [OTHER_SCHOOL_ID],
    });
    expect(canAccessApplication(foreignSchoolStaff, application, "read")).toBe(
      false,
    );
  });

  it("lets only the assigned agent in", () => {
    expect(canAccessApplication(assignedAgent, application, "read")).toBe(true);
    expect(canAccessApplication(otherAgent, application, "read")).toBe(false);
  });

  it("lets the assigned agent act for the student, as the state machine allows", () => {
    // An agent's job is to apply and follow through on a student's behalf,
    // and `application-status.ts` lets an agent submit, accept an offer,
    // withdraw and cancel. So the assigned agent may update and transition.
    // (Nothing assigns agents yet; this pins the rule for when it ships.)
    expect(canAccessApplication(assignedAgent, application, "update")).toBe(
      true,
    );
    expect(
      canAccessApplication(assignedAgent, application, "transition_status"),
    ).toBe(true);
    expect(
      canAccessApplication(otherAgent, application, "transition_status"),
    ).toBe(false);
  });

  it("keeps a never-submitted application from the school, even cancelled", () => {
    const cancelledDraft: ApplicationAccessSubject = {
      ...application,
      submittedAt: null,
    };
    expect(canAccessApplication(schoolStaff, cancelledDraft, "read")).toBe(
      false,
    );
    // Cancelled AFTER submission is the school's to see: it was sent to them.
    const cancelledLater: ApplicationAccessSubject = {
      ...application,
      submittedAt: new Date(),
    };
    expect(canAccessApplication(schoolStaff, cancelledLater, "read")).toBe(
      true,
    );
  });

  it("keeps a draft from the school until it is submitted", () => {
    // A draft has not been sent to anyone. The school sees an application
    // from the moment it is submitted, not while the student is still
    // deciding whether to apply at all.
    const draft: ApplicationAccessSubject = {
      ...application,
      submittedAt: null,
    };
    expect(canAccessApplication(schoolStaff, draft, "read")).toBe(false);
    expect(canAccessApplication(schoolStaff, draft, "transition_status")).toBe(
      false,
    );
    // The student's own draft is theirs.
    expect(canAccessApplication(student, draft, "update")).toBe(true);

    const submitted: ApplicationAccessSubject = {
      ...application,
      submittedAt: new Date(),
    };
    expect(canAccessApplication(schoolStaff, submitted, "read")).toBe(true);
  });

  it("gives agent powers only to an agent account", () => {
    // Being named in `assigned_agent_user_id` is not enough on its own: a
    // school or student account that ended up there by mistake must not
    // gain the agent's access through it.
    const notAnAgent = user({ userId: AGENT_ID, role: "school" });
    expect(canAccessApplication(notAnAgent, application, "read")).toBe(false);
    expect(canAccessApplication(notAnAgent, application, "update")).toBe(false);
  });

  it("lets a verified guardian act for their child", () => {
    expect(canAccessApplication(guardianParent, application, "update")).toBe(
      true,
    );
  });

  it("blocks a parent who is neither named nor a verified guardian", () => {
    expect(canAccessApplication(unrelatedParent, application, "read")).toBe(
      false,
    );
  });

  it("does not let a parent in on being named, once the link is gone", () => {
    // A parent is recorded on every application they start for a child.
    // Being recorded is not consent: after the student revokes the link,
    // the name stays on the row and must grant nothing (found in review).
    const namedParentApplication: ApplicationAccessSubject = {
      ...application,
      parentUserId: PARENT_ID,
    };
    for (const action of ["read", "update", "transition_status"] as const) {
      expect(
        canAccessApplication(unrelatedParent, namedParentApplication, action),
        action,
      ).toBe(false);
    }
  });

  it("allows admin and system actors", () => {
    expect(canAccessApplication(admin, application, "update")).toBe(true);
    expect(
      canAccessApplication(systemActor("migration"), application, "update"),
    ).toBe(true);
  });

  it("blocks anonymous callers", () => {
    expect(canAccessApplication(anonymousActor, application, "read")).toBe(
      false,
    );
  });
});
