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
      // Browsers delete tab, CR and LF from a URL before reading it, so each
      // of these is "//evil.example" by the time it is followed. Found in
      // review: a prefix check let all three through.
      "/\t/evil.example",
      "/\n/evil.example",
      "/\r/evil.example",
      "/\t\\evil.example",
      "javascript:alert(1)",
    ]) {
      expect(
        safeReturnPath(hostile, "/fallback"),
        JSON.stringify(hostile),
      ).toBe("/fallback");
    }
  });

  it("never returns a character a Location header cannot carry", () => {
    // A raw newline in a redirect target made the header invalid and the
    // route answered 500. Whatever comes back must be safe to send as-is.
    const result = safeReturnPath("/schools\n?x=1\r");
    expect(result).not.toMatch(/[\u0000-\u001f\u007f]/);
    expect(result.startsWith("/schools")).toBe(true);
  });

  it("keeps the query and fragment of an internal path", () => {
    expect(safeReturnPath("/?destination=gb#destinations")).toBe(
      "/?destination=gb#destinations",
    );
  });
});
