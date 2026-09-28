import { describe, expect, it } from "vitest";

import { safeReturnPath } from "@/lib/safe-return-path";
import { resolveLocale } from "@/server/domain/locale";

describe("resolveLocale", () => {
  it("honours an explicit cookie over the browser", () => {
    expect(resolveLocale("en", "ar-SA,ar;q=0.9")).toBe("en");
    expect(resolveLocale("ar", "en-US,en;q=0.9")).toBe("ar");
  });

  it("gives Arabic to a browser whose first preference is Arabic", () => {
    expect(resolveLocale(undefined, "ar")).toBe("ar");
    expect(resolveLocale(undefined, "ar-SA,en;q=0.8")).toBe("ar");
    expect(resolveLocale(undefined, "ar;q=0.9")).toBe("ar");
  });

  it("does not switch to Arabic when Arabic is only a fallback", () => {
    expect(resolveLocale(undefined, "en-GB,ar;q=0.8")).toBe("en");
  });

  it("falls back to English for anything unrecognised", () => {
    expect(resolveLocale(undefined, undefined)).toBe("en");
    expect(resolveLocale("fr", "fr-FR")).toBe("en");
    // A made-up tag that merely begins with the letters "ar".
    expect(resolveLocale(undefined, "arn")).toBe("en");
  });
});

describe("safeReturnPath", () => {
  it("keeps an internal path", () => {
    expect(safeReturnPath("/schools?country=gb")).toBe("/schools?country=gb");
  });

  it("refuses anything that leaves the site", () => {
    for (const hostile of [
      "https://evil.example",
      "//evil.example",
      // Browsers read a backslash as a slash, so this is "//evil.example".
      "/\\evil.example",
      "evil.example",
      "",
    ]) {
      expect(safeReturnPath(hostile, "/fallback"), hostile).toBe("/fallback");
    }
  });
});
