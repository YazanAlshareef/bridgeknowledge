import { describe, expect, it } from "vitest";

import {
  BLOCKER_BLOCKS,
  BLOCKER_CATEGORIES,
  BLOCKER_STATUSES,
  canRetry,
  deriveWorkerStatus,
  isOpenBlocker,
  isTerminalJob,
  nextRetryAt,
  nextScheduleRun,
  retryDelaySeconds,
  safeEqual,
  scheduleSlot,
  startableSlots,
} from "@/server/domain/agent-runtime";
import { KNOWN_BLOCKERS } from "@/server/domain/blockers";

describe("retry timing", () => {
  it("backs off exponentially from 30 seconds and stops at 15 minutes", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(retryDelaySeconds)).toEqual([
      30, 60, 120, 240, 480, 900, 900,
    ]);
  });

  it("treats a nonsense attempt count as the first", () => {
    expect(retryDelaySeconds(0)).toBe(30);
    expect(retryDelaySeconds(-5)).toBe(30);
    expect(retryDelaySeconds(1.9)).toBe(30);
  });

  it("schedules the next attempt in the future by that delay", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    expect(nextRetryAt(now, 2).getTime() - now.getTime()).toBe(60_000);
  });

  it("allows a retry only while attempts remain", () => {
    expect(canRetry(1, 3)).toBe(true);
    expect(canRetry(2, 3)).toBe(true);
    expect(canRetry(3, 3)).toBe(false);
    expect(canRetry(4, 3)).toBe(false);
  });

  it("knows which job states are final", () => {
    expect(isTerminalJob("succeeded")).toBe(true);
    expect(isTerminalJob("failed")).toBe(true);
    expect(isTerminalJob("cancelled")).toBe(true);
    expect(isTerminalJob("queued")).toBe(false);
    expect(isTerminalJob("running")).toBe(false);
  });
});

describe("schedule slots", () => {
  const due = new Date("2026-03-01T10:00:00Z");

  it("names a slot by its due second, the same for every caller", () => {
    expect(scheduleSlot("a.b", due)).toBe(scheduleSlot("a.b", new Date(due)));
    expect(scheduleSlot("a.b", due)).not.toBe(scheduleSlot("a.c", due));
    expect(scheduleSlot("a.b", due)).not.toBe(
      scheduleSlot("a.b", new Date(due.getTime() + 1000)),
    );
  });

  it("ignores sub-second differences so two workers agree", () => {
    expect(scheduleSlot("a.b", new Date(due.getTime() + 400))).toBe(
      scheduleSlot("a.b", due),
    );
  });

  it("advances one interval from the slot that ran, not from now", () => {
    const next = nextScheduleRun(due, 3600, new Date(due.getTime() + 5000));
    expect(next.getTime()).toBe(due.getTime() + 3600_000);
  });

  it("after an outage skips ahead once and never into the past", () => {
    const now = new Date(due.getTime() + 10 * 3600_000 + 120_000);
    const next = nextScheduleRun(due, 3600, now);
    expect(next.getTime()).toBeGreaterThan(now.getTime());
    // On the original cadence: a whole number of intervals after the slot.
    expect((next.getTime() - due.getTime()) % 3600_000).toBe(0);
    expect(next.getTime() - now.getTime()).toBeLessThanOrEqual(3600_000);
  });

  it("when called early still moves exactly one interval", () => {
    const next = nextScheduleRun(due, 600, new Date(due.getTime() - 5000));
    expect(next.getTime()).toBe(due.getTime() + 600_000);
  });
});

describe("concurrency slots", () => {
  const base = {
    running: 0,
    runningForAgent: 0,
    maxConcurrent: 2,
    maxConcurrentPerAgent: 1,
    agentScoped: true,
  };

  it("allows work while both caps have room", () => {
    expect(startableSlots(base)).toBe(1);
  });

  it("stops at the per-agent cap even if the global cap has room", () => {
    expect(startableSlots({ ...base, running: 1, runningForAgent: 1 })).toBe(0);
  });

  it("stops at the global cap even if the agent has room", () => {
    expect(startableSlots({ ...base, running: 2 })).toBe(0);
  });

  it("a system job ignores the per-agent cap", () => {
    expect(
      startableSlots({
        ...base,
        running: 1,
        runningForAgent: 5,
        agentScoped: false,
      }),
    ).toBe(1);
  });

  it("never reports a negative number", () => {
    expect(startableSlots({ ...base, running: 9, runningForAgent: 9 })).toBe(0);
  });
});

describe("safeEqual", () => {
  it("is true only for identical strings", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("abcd", "abc")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
    expect(safeEqual("", "a")).toBe(false);
  });

  it("does not treat an empty bearer as a match for a real secret", () => {
    expect(safeEqual("", "x".repeat(40))).toBe(false);
  });
});

describe("blocker states", () => {
  it("only resolved and not-applicable count as closed", () => {
    for (const status of BLOCKER_STATUSES) {
      expect(isOpenBlocker(status)).toBe(
        status !== "resolved" && status !== "not_applicable",
      );
    }
  });
});

describe("the known blockers fit the database and hold no secret", () => {
  it("have unique, ordered BLK keys", () => {
    const keys = KNOWN_BLOCKERS.map((b) => b.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(key).toMatch(/^BLK-\d{3,4}$/);
    expect([...keys].sort()).toEqual(keys);
  });

  it("satisfy every length and enum check the table enforces", () => {
    for (const b of KNOWN_BLOCKERS) {
      expect(b.title.length).toBeGreaterThan(0);
      expect(b.title.length).toBeLessThanOrEqual(200);
      expect(b.description.length).toBeLessThanOrEqual(2000);
      expect(b.affected.length).toBeLessThanOrEqual(500);
      expect(b.missing.length).toBeLessThanOrEqual(1000);
      expect(b.whyNeeded.length).toBeLessThanOrEqual(1000);
      expect(b.canContinue.length).toBeLessThanOrEqual(1000);
      expect(b.ownerAction.length).toBeLessThanOrEqual(1000);
      expect(b.proposedResolution.length).toBeLessThanOrEqual(1000);
      expect(BLOCKER_CATEGORIES).toContain(b.category);
      expect(BLOCKER_STATUSES).toContain(b.status);
      for (const blocks of b.blocks) expect(BLOCKER_BLOCKS).toContain(blocks);
      // Seeded as open work, so none may start out "resolved".
      expect(isOpenBlocker(b.status)).toBe(true);
    }
  });

  it("state what is missing, what continues and who acts", () => {
    for (const b of KNOWN_BLOCKERS) {
      for (const field of [b.missing, b.canContinue, b.ownerAction]) {
        expect(field.trim().length).toBeGreaterThan(10);
      }
    }
  });

  it("contain no key, token or connection string", () => {
    const text = JSON.stringify(KNOWN_BLOCKERS);
    expect(text).not.toMatch(/AQ\.[A-Za-z0-9_-]{20,}/);
    expect(text).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
    expect(text).not.toMatch(/postgres(ql)?:\/\//i);
    expect(text).not.toMatch(/sk-[A-Za-z0-9]{20,}/);
  });
});

describe("worker status", () => {
  const now = new Date("2026-06-01T12:00:00Z");
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

  it("is never_run until a tick has happened", () => {
    expect(deriveWorkerStatus(null, now)).toBe("never_run");
  });

  it("is healthy within 15 minutes, delayed within 2 hours, then stopped", () => {
    expect(deriveWorkerStatus(ago(0), now)).toBe("healthy");
    expect(deriveWorkerStatus(ago(15), now)).toBe("healthy");
    expect(deriveWorkerStatus(ago(16), now)).toBe("delayed");
    expect(deriveWorkerStatus(ago(120), now)).toBe("delayed");
    expect(deriveWorkerStatus(ago(121), now)).toBe("stopped");
  });

  it("a once-a-day scheduler reads as stopped for most of the day", () => {
    expect(deriveWorkerStatus(ago(6 * 60), now)).toBe("stopped");
  });
});
