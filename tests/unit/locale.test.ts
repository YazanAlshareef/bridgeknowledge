import { describe, expect, it } from "vitest";

import { safeReturnPath } from "@/lib/safe-return-path";
import { intlLocale } from "@/lib/locale";
import { resolveLocale, resolveRequestLocale } from "@/server/domain/locale";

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
      // Dot segments. The parser's clean-up of "/.." can turn ONE leading
      // slash into two, so the input's origin is ours but the returned path
      // is "//evil.example". Found in the second review, and introduced by
      // the fix for the tab case: the output has to be checked, not only
      // the input.
      "/..//evil.example",
      "/.//evil.example",
      "/%2e%2e//evil.example",
      "/..\\\\evil.example",
      "/a/../..//evil.example",
    ]) {
      expect(
        safeReturnPath(hostile, "/fallback"),
        JSON.stringify(hostile),
      ).toBe("/fallback");
    }
  });

  it("only ever returns a path that stays on this site", () => {
    // Whatever comes back is followed by a browser, so check it the way a
    // browser would read it.
    for (const candidate of [
      "/..//evil.example",
      "/./../.././/evil.example",
      "/schools/../dashboard",
      "/%2F%2Fevil.example",
    ]) {
      const result = safeReturnPath(candidate, "/fallback");
      expect(
        new URL(result, "https://bk.example").origin,
        JSON.stringify(candidate),
      ).toBe("https://bk.example");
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

describe("intlLocale", () => {
  it("pins Arabic to the Gregorian calendar and Western digits", () => {
    // Asserted on the tag, not on formatted output, on purpose: Node's ICU
    // resolves plain ar-SA to Gregorian while Chromium resolves it to the
    // Hijri calendar, so a Node test passes either way. The behaviour is
    // checked in a real browser by tests/e2e/messaging.spec.ts. See D-0019.
    const tag = new Intl.Locale(intlLocale("ar"));
    expect(tag.calendar).toBe("gregory");
    expect(tag.numberingSystem).toBe("latn");
  });
});

describe("resolveRequestLocale (D-0057)", () => {
  const ask = (
    fromAddress: string | null,
    cookieValue?: string,
    acceptLanguage: string | null = null,
  ) => resolveRequestLocale({ fromAddress, cookieValue, acceptLanguage });

  it("lets the address win over the cookie and the browser", () => {
    expect(ask("ar", "en", "en-US")).toBe("ar");
    expect(ask("en", "ar", "ar-SA")).toBe("en");
  });

  it("falls back to the cookie, then the browser, without an address", () => {
    expect(ask(null, "ar", "en-US")).toBe("ar");
    expect(ask(null, "en", "ar-SA")).toBe("en");
    expect(ask(null, undefined, "ar-SA,en;q=0.5")).toBe("ar");
    expect(ask(null, undefined, "en-US")).toBe("en");
    expect(ask(null)).toBe("en");
  });

  it("ignores a header value that is not a locale", () => {
    expect(ask("fr", "ar")).toBe("ar");
    expect(ask("AR", undefined, "en")).toBe("en");
    expect(ask("", "ar")).toBe("ar");
  });

  it("leaves resolveLocale, which the mobile API uses, as it was", () => {
    expect(resolveLocale("ar", "en")).toBe("ar");
    expect(resolveLocale(undefined, "ar-SA")).toBe("ar");
  });
});
