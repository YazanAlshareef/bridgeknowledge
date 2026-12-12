import { describe, expect, it } from "vitest";

import {
  canReadAgentMonitoring,
  requireAgentAdmin,
  requireAgentMonitoringReader,
  requireAgentRuntime,
} from "@/server/auth/ai-agent-access";
import {
  type Actor,
  anonymousActor,
  assertCanAccessStudent,
  assertCanAdministerSchool,
  systemActor,
} from "@/server/auth/context";
import { AppError, type AppErrorCode } from "@/server/errors";

const STUDENT_ID = "11111111-1111-1111-1111-111111111111";
const SCHOOL_ID = "77777777-7777-7777-7777-777777777777";
const OTHER_SCHOOL_ID = "88888888-8888-8888-8888-888888888888";

function userWith(
  role: Extract<Actor, { kind: "user" }>["role"],
  overrides: Partial<Extract<Actor, { kind: "user" }>> = {},
): Actor {
  return {
    kind: "user",
    userId: "99999999-9999-9999-9999-999999999999",
    role,
    schoolIds: [],
    guardedStudentIds: [],
    ...overrides,
  };
}

function codeOf(fn: () => unknown): AppErrorCode | "none" {
  try {
    fn();
    return "none";
  } catch (error) {
    if (error instanceof AppError) return error.code;
    throw error;
  }
}

const admin = userWith("admin");
const runtime = systemActor("agent-runtime");
const nonAdmins = ["student", "parent", "agent", "school"] as const;

describe("requireAgentAdmin (the approval decision is admin only)", () => {
  it("accepts an administrator", () => {
    expect(codeOf(() => requireAgentAdmin(admin))).toBe("none");
  });

  it("answers 401 for anonymous callers", () => {
    expect(codeOf(() => requireAgentAdmin(anonymousActor))).toBe(
      "unauthenticated",
    );
  });

  it.each(nonAdmins)("refuses a %s with 403", (role) => {
    expect(codeOf(() => requireAgentAdmin(userWith(role)))).toBe("forbidden");
  });

  it("refuses the runtime, so an agent cannot approve its own action", () => {
    expect(codeOf(() => requireAgentAdmin(runtime))).toBe("unauthenticated");
  });
});

describe("requireAgentRuntime (only the runtime reports agent activity)", () => {
  it("accepts a system actor", () => {
    expect(requireAgentRuntime(runtime)).toBe(runtime);
  });

  it("answers 401 for anonymous callers", () => {
    expect(codeOf(() => requireAgentRuntime(anonymousActor))).toBe(
      "unauthenticated",
    );
  });

  it("refuses an administrator, who cannot forge an agent's report", () => {
    expect(codeOf(() => requireAgentRuntime(admin))).toBe("forbidden");
  });

  it.each(nonAdmins)("refuses a %s with 403", (role) => {
    expect(codeOf(() => requireAgentRuntime(userWith(role)))).toBe("forbidden");
  });
});

describe("monitoring read access", () => {
  it("allows administrators and the runtime only", () => {
    expect(canReadAgentMonitoring(admin)).toBe(true);
    expect(canReadAgentMonitoring(runtime)).toBe(true);
    expect(canReadAgentMonitoring(anonymousActor)).toBe(false);
    for (const role of nonAdmins) {
      expect(canReadAgentMonitoring(userWith(role))).toBe(false);
    }
  });

  it("maps refusals to 401 for anonymous and 403 for signed-in users", () => {
    expect(codeOf(() => requireAgentMonitoringReader(admin))).toBe("none");
    expect(codeOf(() => requireAgentMonitoringReader(runtime))).toBe("none");
    expect(codeOf(() => requireAgentMonitoringReader(anonymousActor))).toBe(
      "unauthenticated",
    );
    expect(codeOf(() => requireAgentMonitoringReader(userWith("school")))).toBe(
      "forbidden",
    );
  });
});

describe("assert helpers throw a 403 where the predicate is false", () => {
  it("assertCanAccessStudent", () => {
    expect(
      codeOf(() => assertCanAccessStudent(userWith("student"), STUDENT_ID)),
    ).toBe("forbidden");
    expect(
      codeOf(() => assertCanAccessStudent(anonymousActor, STUDENT_ID)),
    ).toBe("forbidden");
    expect(
      codeOf(() =>
        assertCanAccessStudent(
          userWith("parent", { guardedStudentIds: [STUDENT_ID] }),
          STUDENT_ID,
        ),
      ),
    ).toBe("none");
  });

  it("assertCanAdministerSchool", () => {
    const staff = userWith("school", { schoolIds: [SCHOOL_ID] });
    expect(codeOf(() => assertCanAdministerSchool(staff, SCHOOL_ID))).toBe(
      "none",
    );
    expect(
      codeOf(() => assertCanAdministerSchool(staff, OTHER_SCHOOL_ID)),
    ).toBe("forbidden");
    expect(
      codeOf(() => assertCanAdministerSchool(anonymousActor, SCHOOL_ID)),
    ).toBe("forbidden");
  });
});
