import { describe, expect, it } from "vitest";

import { MIN_HUMAN_MS, trapRefuses } from "@/server/domain/bot-trap";

describe("registration trap", () => {
  it("never refuses an empty trap, however fast", () => {
    expect(trapRefuses({ trap: "", elapsedMs: 10 })).toBe(false);
    expect(trapRefuses({ trap: "  ", elapsedMs: undefined })).toBe(false);
    expect(trapRefuses({ trap: undefined, elapsedMs: undefined })).toBe(false);
  });

  it("refuses a filled trap sent without any timing (a script)", () => {
    expect(trapRefuses({ trap: "https://spam.example" })).toBe(true);
  });

  it("refuses a filled trap submitted faster than a person can", () => {
    expect(trapRefuses({ trap: "x", elapsedMs: MIN_HUMAN_MS - 1 })).toBe(true);
    expect(trapRefuses({ trap: "x", elapsedMs: 0 })).toBe(true);
  });

  it("lets a filled trap through once the minimum time has passed (a password manager)", () => {
    expect(
      trapRefuses({ trap: "me@example.com", elapsedMs: MIN_HUMAN_MS }),
    ).toBe(false);
    expect(trapRefuses({ trap: "me@example.com", elapsedMs: 20_000 })).toBe(
      false,
    );
  });
});
