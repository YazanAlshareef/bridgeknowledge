import { describe, expect, it, vi } from "vitest";

import { describeFailure, settle } from "@/lib/settle";

const ok = <T>(value: T): PromiseSettledResult<T> => ({
  status: "fulfilled",
  value,
});
const failed = (reason: unknown): PromiseSettledResult<never> => ({
  status: "rejected",
  reason,
});

describe("settle", () => {
  it("returns the value of a promise that resolved, and logs nothing", () => {
    const log = vi.fn();
    expect(settle(ok(4), 0, "saved count", log)).toBe(4);
    expect(settle(ok(false), true, "unread flag", log)).toBe(false);
    expect(log).not.toHaveBeenCalled();
  });

  it("falls back, and says what failed, when the promise rejected", () => {
    const log = vi.fn();
    expect(settle(failed(new Error("boom")), 0, "saved count", log)).toBe(0);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain("saved count");
    expect(log.mock.calls[0][0]).toContain("Error");
  });

  it("keeps a null fallback (a missing catalogue) distinct from a value", () => {
    expect(settle(failed(new Error("x")), null, "catalogue", () => {})).toBe(
      null,
    );
  });

  it("does not put the error's message in the log", () => {
    const log = vi.fn();
    const secret = "user 6f1c0f0e-1111-2222-3333-444455556666";
    settle(
      failed(new Error(`Failed query: select ... params: ${secret}`)),
      0,
      "unread flag",
      log,
    );
    expect(log.mock.calls[0][0]).not.toContain(secret);
    expect(log.mock.calls[0][0]).not.toContain("Failed query");
  });
});

describe("describeFailure", () => {
  it("finds the SQLSTATE on the cause chain, as Drizzle wraps the driver", () => {
    const driver = Object.assign(new Error("relation does not exist"), {
      code: "42P01",
    });
    const wrapped = new Error("Failed query: ...", { cause: driver });
    expect(describeFailure(wrapped)).toBe("Error 42P01");
  });

  it("names the class alone when there is no code", () => {
    expect(describeFailure(new TypeError("nope"))).toBe("TypeError");
  });

  it("copes with a thrown non-error", () => {
    expect(describeFailure("a string")).toBe("string");
    expect(describeFailure(undefined)).toBe("undefined");
  });

  it("ignores a code that is not a short string", () => {
    const odd = Object.assign(new Error("x"), { code: 500 });
    expect(describeFailure(odd)).toBe("Error");
  });
});
