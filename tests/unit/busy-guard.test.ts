import { readFileSync } from "node:fs";
import { join } from "node:path";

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

describe("BusyGuard", () => {
  it("is mounted in the root layout, once, inside the toast provider", () => {
    const layout = readFileSync(
      join(process.cwd(), "src/app/layout.tsx"),
      "utf-8",
    );
    expect(layout).toContain(
      'import { BusyGuard } from "@/components/ui/busy-guard"',
    );
    expect(layout.match(/<BusyGuard \/>/g)).toHaveLength(1);
    expect(layout.indexOf("<ToastProvider")).toBeLessThan(
      layout.indexOf("<BusyGuard />"),
    );
  });
});
