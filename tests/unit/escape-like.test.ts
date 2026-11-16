import { describe, expect, it } from "vitest";

import { escapeLike } from "@/server/services/ai-agent-shared";

/**
 * `escapeLike` sits in front of every user-supplied ILIKE pattern, so its
 * output is pinned: `%`, `_` and `\` each gain a leading backslash.
 */
describe("escapeLike", () => {
  it.each([
    ["%", "\\%"],
    ["_", "\\_"],
    ["\\", "\\\\"],
    ["50%_off", "50\\%\\_off"],
    ["a\\%b", "a\\\\\\%b"],
    ["\\\\", "\\\\\\\\"],
  ])("escapes %j as %j", (input, expected) => {
    expect(escapeLike(input)).toBe(expected);
  });

  it.each(["", "plain text", "London", "مدرسة اللغات", "école d'été"])(
    "leaves %j unchanged",
    (input) => {
      expect(escapeLike(input)).toBe(input);
    },
  );
});
