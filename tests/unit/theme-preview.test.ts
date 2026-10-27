import { describe, expect, it } from "vitest";

import { themeFromCookie, themeFromQuery } from "@/lib/theme-preview";

describe("theme preview switch", () => {
  it("accepts only the two palettes from a cookie", () => {
    expect(themeFromCookie("a")).toBe("a");
    expect(themeFromCookie("b")).toBe("b");
    for (const bad of ["off", "A", "c", "", "a b", undefined, null]) {
      expect(themeFromCookie(bad)).toBeNull();
    }
  });

  it("lets the query clear the choice but never store it as 'off'", () => {
    expect(themeFromQuery("off")).toBe("off");
    expect(themeFromQuery("b")).toBe("b");
    expect(themeFromQuery("javascript:1")).toBeNull();
    expect(themeFromCookie("off")).toBeNull();
  });
});
