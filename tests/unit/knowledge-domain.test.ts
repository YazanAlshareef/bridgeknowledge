import { describe, expect, it } from "vitest";

import {
  CONFIDENT_SCORE,
  canTransitionCase,
  excerpt,
  scoreArticle,
  searchTerms,
} from "@/server/domain/knowledge";

const article = {
  titleEn: "How to withdraw an application",
  titleAr: "كيف تسحب طلبك",
  bodyEn:
    "Open the application, choose Withdraw and confirm. Withdrawal is final.",
  bodyAr: "افتح الطلب ثم اختر سحب الطلب وأكّد.",
};

describe("searchTerms", () => {
  it("keeps meaningful words, drops filler and short words, and de-duplicates", () => {
    expect(searchTerms("How do I withdraw my application? Withdraw!")).toEqual([
      "withdraw",
      "application",
    ]);
  });

  it("handles Arabic, ignoring diacritics and filler", () => {
    expect(searchTerms("كيف أسحب الطلب؟")).toEqual(["أسحب", "الطلب"]);
    expect(searchTerms("سَحْب")).toEqual(["سحب"]);
  });

  it("returns nothing for nothing", () => {
    expect(searchTerms("")).toEqual([]);
    expect(searchTerms("a an to of")).toEqual([]);
  });

  it("caps the number of terms", () => {
    expect(
      searchTerms(Array.from({ length: 40 }, (_, i) => `word${i}x`).join(" ")),
    ).toHaveLength(12);
  });
});

describe("scoreArticle", () => {
  it("counts a title match three times a body match", () => {
    expect(scoreArticle(["withdraw"], article)).toBe(4);
    expect(scoreArticle(["confirm"], article)).toBe(1);
    expect(scoreArticle(["visa"], article)).toBe(0);
  });

  it("matches Arabic text", () => {
    expect(scoreArticle(["سحب"], article)).toBeGreaterThanOrEqual(1);
  });

  it("a confident answer needs a title hit, or several body hits", () => {
    expect(scoreArticle(["withdraw"], article)).toBeGreaterThanOrEqual(
      CONFIDENT_SCORE,
    );
    expect(scoreArticle(["confirm"], article)).toBeLessThan(CONFIDENT_SCORE);
  });
});

describe("excerpt and case transitions", () => {
  it("cuts at a word and marks the cut", () => {
    const long = "word ".repeat(200);
    const out = excerpt(long, 50);
    expect(out.endsWith("…")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(51);
    expect(excerpt("short")).toBe("short");
  });

  it("a closed case stays closed; a resolved one can be reopened", () => {
    expect(canTransitionCase("open", "in_progress")).toBe(true);
    expect(canTransitionCase("resolved", "open")).toBe(true);
    expect(canTransitionCase("closed", "open")).toBe(false);
    expect(canTransitionCase("open", "open")).toBe(false);
  });
});
