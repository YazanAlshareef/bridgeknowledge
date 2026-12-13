import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Actor } from "@/server/auth/context";

// The services are replaced so this test exercises only the rule in
// `linked-students.ts`: which links a form may OFFER. No database is needed.
const guardianLinks = vi.hoisted(() => vi.fn());
const agentLinks = vi.hoisted(() => vi.fn());

vi.mock("@/server/services/guardianship.service", () => ({
  GuardianshipService: class {
    listForActor = guardianLinks;
  },
}));
vi.mock("@/server/services/agent-links.service", () => ({
  AgentLinksService: class {
    listForActor = agentLinks;
  },
}));

import { applyViewer, linkedStudentsFor } from "@/lib/linked-students";

function user(role: string): Actor {
  return {
    kind: "user",
    userId: "u1",
    role,
    schoolIds: [],
    guardedStudentIds: [],
  } as Actor;
}

function link(
  viewerIs: string,
  status: string,
  userId: string | null,
  name: string | null = "Sam",
  email = "sam@example.test",
) {
  return { viewerIs, status, otherParty: { userId, name, email } };
}

beforeEach(() => {
  guardianLinks.mockReset();
  agentLinks.mockReset();
});

describe("linkedStudentsFor", () => {
  it("offers nothing to an anonymous visitor or a system caller, and does not look anything up", async () => {
    expect(await linkedStudentsFor({ kind: "anonymous" })).toEqual([]);
    expect(await linkedStudentsFor({ kind: "system", reason: "job" })).toEqual(
      [],
    );
    expect(guardianLinks).not.toHaveBeenCalled();
    expect(agentLinks).not.toHaveBeenCalled();
  });

  it("offers a parent only ACTIVE links where the parent is the guardian", async () => {
    guardianLinks.mockResolvedValue([
      link("guardian", "active", "s1", "Amal"),
      link("guardian", "pending", "s2", "Pending"),
      link("guardian", "revoked", "s3", "Revoked"),
      link("student", "active", "s4", "Wrong side"),
    ]);
    expect(await linkedStudentsFor(user("parent"))).toEqual([
      { id: "s1", name: "Amal" },
    ]);
    expect(agentLinks).not.toHaveBeenCalled();
  });

  it("offers an agent only ACTIVE links where the viewer is the agent", async () => {
    agentLinks.mockResolvedValue([
      link("agent", "active", "s1", "Omar"),
      link("agent", "pending", "s2"),
      link("student", "active", "s3"),
    ]);
    expect(await linkedStudentsFor(user("agent"))).toEqual([
      { id: "s1", name: "Omar" },
    ]);
    expect(guardianLinks).not.toHaveBeenCalled();
  });

  it("falls back to the email when the student has no name, and skips a link with no user id", async () => {
    guardianLinks.mockResolvedValue([
      link("guardian", "active", "s1", null, "noname@example.test"),
      link("guardian", "active", null, "Ghost"),
    ]);
    expect(await linkedStudentsFor(user("parent"))).toEqual([
      { id: "s1", name: "noname@example.test" },
    ]);
  });

  it("offers nothing to other roles", async () => {
    for (const role of ["student", "school", "admin"]) {
      expect(await linkedStudentsFor(user(role)), role).toEqual([]);
    }
    expect(guardianLinks).not.toHaveBeenCalled();
    expect(agentLinks).not.toHaveBeenCalled();
  });
});

describe("applyViewer", () => {
  it("classifies each kind of viewer", () => {
    expect(applyViewer({ kind: "anonymous" })).toBe("anonymous");
    expect(applyViewer({ kind: "system", reason: "job" })).toBe("anonymous");
    expect(applyViewer(user("student"))).toBe("applicant");
    expect(applyViewer(user("parent"))).toBe("applicant");
    expect(applyViewer(user("agent"))).toBe("agent");
    expect(applyViewer(user("school"))).toBe("other");
  });
});
