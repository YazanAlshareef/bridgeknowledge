import { describe, expect, it } from "vitest";

import { busyControl } from "@/components/ui/busy-guard";

/** The DOM is not available here: a stand-in that answers `closest` for the selectors it is given. */
function target(matches: string | null) {
  return {
    closest(selector: string) {
      return matches !== null && selector.includes(matches)
        ? { busy: true }
        : null;
    },
  };
}

describe("busyControl", () => {
  it("finds a busy button, role=button or link", () => {
    expect(busyControl(target('button[aria-busy="true"]'))).not.toBeNull();
    expect(
      busyControl(target('[role="button"][aria-busy="true"]')),
    ).not.toBeNull();
    expect(busyControl(target('a[aria-busy="true"]'))).not.toBeNull();
  });

  it("ignores a target that is not inside a busy control", () => {
    expect(busyControl(target(null))).toBeNull();
  });

  it("ignores a target that is not an element", () => {
    expect(busyControl(null)).toBeNull();
    expect(busyControl({})).toBeNull();
  });

  it("does not take over a busy select: choosing an option is not a click on a button", () => {
    expect(busyControl(target('select[aria-busy="true"]'))).toBeNull();
  });
});
