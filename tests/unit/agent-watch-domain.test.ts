import { describe, expect, it } from "vitest";

import {
  WATCH_LIMITS,
  assessAgentWatch,
  countOverdueSchedules,
  watchHttpStatus,
  type WatchInput,
} from "@/server/domain/agent-watch";

const healthy: WatchInput = {
  agentsEnabled: true,
  modelConfigured: true,
  paused: false,
  worker: "healthy",
  expiredLeases: 0,
  oldestDueAgeSeconds: null,
  overdueSchedules: 0,
  highFindings: 0,
};

const codes = (input: Partial<WatchInput>) =>
  assessAgentWatch({ ...healthy, ...input }).reasons.map((r) => r.code);

describe("assessAgentWatch (D-0074)", () => {
  it("is ok only when nothing is wrong", () => {
    expect(assessAgentWatch(healthy)).toEqual({ level: "ok", reasons: [] });
  });

  it("is down when the agents are on and the worker has stopped or never run", () => {
    for (const worker of ["stopped", "never_run"] as const) {
      const verdict = assessAgentWatch({ ...healthy, worker });
      expect(verdict.level).toBe("down");
      expect(verdict.reasons[0]?.code).toBe(
        worker === "stopped" ? "worker_stopped" : "worker_never_run",
      );
    }
  });

  it("stays down when attention reasons come with a stopped worker", () => {
    const verdict = assessAgentWatch({
      ...healthy,
      worker: "stopped",
      paused: true,
      highFindings: 2,
    });
    expect(verdict.level).toBe("down");
    expect(verdict.reasons.map((r) => r.code)).toEqual([
      "worker_stopped",
      "paused",
      "high_findings",
    ]);
  });

  it("needs attention for each lesser problem, with its count", () => {
    expect(codes({ worker: "delayed" })).toEqual(["worker_delayed"]);
    expect(codes({ paused: true })).toEqual(["paused"]);
    expect(codes({ modelConfigured: false })).toEqual(["model_missing"]);
    const stuck = assessAgentWatch({ ...healthy, expiredLeases: 3 });
    expect(stuck.level).toBe("attention");
    expect(stuck.reasons).toEqual([
      { code: "jobs_stuck", level: "attention", count: 3 },
    ]);
    expect(
      assessAgentWatch({ ...healthy, overdueSchedules: 1 }).reasons[0],
    ).toEqual({ code: "schedules_overdue", level: "attention", count: 1 });
  });

  it("flags a backlog only past the limit", () => {
    expect(codes({ oldestDueAgeSeconds: WATCH_LIMITS.backlogSeconds })).toEqual(
      [],
    );
    expect(
      codes({ oldestDueAgeSeconds: WATCH_LIMITS.backlogSeconds + 1 }),
    ).toEqual(["backlog"]);
  });

  it("is off when the deployment has the agents switched off, and still lists the rest", () => {
    const verdict = assessAgentWatch({
      ...healthy,
      agentsEnabled: false,
      worker: "stopped",
    });
    expect(verdict.level).toBe("off");
    expect(verdict.reasons.map((r) => r.code)).toEqual([
      "agents_off",
      "worker_stopped",
    ]);
  });
});

describe("countOverdueSchedules", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  const ago = (s: number) => new Date(now.getTime() - s * 1000);

  it("counts enabled schedules past the grace period only", () => {
    const grace = WATCH_LIMITS.scheduleGraceSeconds;
    expect(
      countOverdueSchedules(
        [
          { enabled: true, nextRunAt: ago(grace + 1) },
          { enabled: true, nextRunAt: ago(grace - 1) },
          { enabled: false, nextRunAt: ago(grace * 10) },
          { enabled: true, nextRunAt: new Date(now.getTime() + 60_000) },
        ],
        now,
      ),
    ).toBe(1);
  });
});

describe("watchHttpStatus", () => {
  it("answers 503 for down and nothing else", () => {
    expect(watchHttpStatus("down")).toBe(503);
    expect(watchHttpStatus("ok")).toBe(200);
    expect(watchHttpStatus("attention")).toBe(200);
    expect(watchHttpStatus("off")).toBe(200);
  });
});
