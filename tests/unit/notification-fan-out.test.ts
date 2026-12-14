import { describe, expect, it } from "vitest";

import { sendEachIndependently } from "@/server/services/notification.service";

/**
 * An application notice goes to several people. These tests pin the part
 * that decides how a failed send is counted: every recipient is attempted,
 * and one failure neither stops nor hides the others.
 */
describe("sendEachIndependently", () => {
  it("sends to every recipient and counts each success", async () => {
    const sent: string[] = [];
    const result = await sendEachIndependently(["a", "b", "c"], async (x) => {
      sent.push(x);
    });
    expect(sent.sort()).toEqual(["a", "b", "c"]);
    expect(result).toEqual({ handed: 3, failed: 0 });
  });

  it("does not let one failed send stop the rest", async () => {
    const sent: string[] = [];
    const result = await sendEachIndependently(["a", "b", "c"], async (x) => {
      if (x === "a") throw new Error("transport down for a");
      sent.push(x);
    });
    expect(sent.sort()).toEqual(["b", "c"]);
    expect(result).toEqual({ handed: 2, failed: 1 });
  });

  it("counts every failure when all sends fail, and never throws", async () => {
    const result = await sendEachIndependently([1, 2], async () => {
      throw new Error("down");
    });
    expect(result).toEqual({ handed: 0, failed: 2 });
  });

  it("starts all sends before any one finishes", async () => {
    const started: number[] = [];
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const run = sendEachIndependently([1, 2, 3], async (n) => {
      started.push(n);
      await gate;
    });
    // Let the synchronous part of each send run.
    await Promise.resolve();
    expect(started).toEqual([1, 2, 3]);
    release();
    await run;
  });

  it("handles an empty list", async () => {
    expect(await sendEachIndependently([], async () => {})).toEqual({
      handed: 0,
      failed: 0,
    });
  });

  it("reads the transport's resolved status, not just promise settlement", async () => {
    const results = [
      { status: "sent", id: null },
      { status: "failed", reason: "http_500" },
      { status: "skipped", reason: "not_configured" },
      { status: "logged" },
    ];
    const result = await sendEachIndependently(results, async (r) => r);
    expect(result).toEqual({ handed: 2, failed: 1 });
  });

  it("limits how many sends run at once", async () => {
    let inFlight = 0;
    let peak = 0;
    const result = await sendEachIndependently(
      Array.from({ length: 12 }, (_, n) => n),
      async () => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight -= 1;
        return { status: "sent", id: null };
      },
    );
    expect(result).toEqual({ handed: 12, failed: 0 });
    expect(peak).toBeLessThanOrEqual(5);
  });

  it("counts a skipped send as neither handed nor failed", async () => {
    const result = await sendEachIndependently([1], async () => ({
      status: "skipped",
      reason: "not_configured",
    }));
    expect(result).toEqual({ handed: 0, failed: 0 });
  });
});
