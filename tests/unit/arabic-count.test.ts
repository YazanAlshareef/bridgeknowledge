import { describe, expect, it } from "vitest";

import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";

const SCHOOLS = {
  one: "معهد واحد",
  two: "معهدان",
  twoOblique: "معهدين",
  few: "معاهد",
  many: "معهدًا",
  singular: "معهد",
};

describe("arabicCount", () => {
  it("uses whole phrases for one and two, where Arabic drops the number", () => {
    expect(arabicCount(1, SCHOOLS)).toBe("معهد واحد");
    expect(arabicCount(2, SCHOOLS)).toBe("معهدان");
  });

  it("uses the plural from 3 to 10", () => {
    expect(arabicCount(3, SCHOOLS)).toBe("3 معاهد");
    expect(arabicCount(10, SCHOOLS)).toBe("10 معاهد");
  });

  it("uses the accusative singular from 11 to 99", () => {
    expect(arabicCount(11, SCHOOLS)).toBe("11 معهدًا");
    expect(arabicCount(20, SCHOOLS)).toBe("20 معهدًا");
    expect(arabicCount(99, SCHOOLS)).toBe("99 معهدًا");
  });

  it("decides past 100 by the last two digits", () => {
    // 100–102 take the plain singular; 103 behaves like 3, 111 like 11.
    expect(arabicCount(100, SCHOOLS)).toBe("100 معهد");
    expect(arabicCount(102, SCHOOLS)).toBe("102 معهد");
    expect(arabicCount(103, SCHOOLS)).toBe("103 معاهد");
    expect(arabicCount(111, SCHOOLS)).toBe("111 معهدًا");
  });

  it("uses the plain singular for zero", () => {
    expect(arabicCount(0, SCHOOLS)).toBe("0 معهد");
  });

  it("takes the oblique dual after a preposition or as an object, and changes nothing else", () => {
    // "لمدة أسبوعين", "إلى أسبوعين", "اكتب أسبوعين": never the nominative
    // "أسبوعان" there.
    expect(arabicCount(2, SCHOOLS, { oblique: true })).toBe("معهدين");
    expect(arabicCount(2, SCHOOLS)).toBe("معهدان");
    for (const n of [0, 1, 3, 10, 11, 100, 103]) {
      expect(arabicCount(n, SCHOOLS, { oblique: true })).toBe(
        arabicCount(n, SCHOOLS),
      );
    }
  });

  it("falls back to the nominative dual when a noun has no oblique form given", () => {
    const { twoOblique: _unused, ...plain } = SCHOOLS;
    expect(arabicCount(2, plain, { oblique: true })).toBe("معهدان");
  });

  it("every noun the product counts has its oblique dual", () => {
    for (const [name, forms] of Object.entries(ARABIC_NOUNS)) {
      expect(forms.twoOblique, name).toMatch(/ين( جديدتين| عشريتين| للسكن)?$/);
      expect(forms.twoOblique, name).not.toBe(forms.two);
    }
    expect(ARABIC_NOUNS.week.twoOblique).toBe("أسبوعين");
  });
});

describe("arabicCount at the counts the style guide names (1, 2, 3, 10, 11, 99, 100, 101)", () => {
  // The five forms, one row per count: this is the table in docs/ARABIC_STYLE.md.
  const cases: [number, string, string][] = [
    [1, "معهد واحد", "أسبوع واحد"],
    [2, "معهدان", "أسبوعان"],
    [3, "3 معاهد", "3 أسابيع"],
    [10, "10 معاهد", "10 أسابيع"],
    [11, "11 معهدًا", "11 أسبوعًا"],
    [99, "99 معهدًا", "99 أسبوعًا"],
    [100, "100 معهد", "100 أسبوع"],
    [101, "101 معهد", "101 أسبوع"],
  ];

  it.each(cases)("%i -> schools and weeks", (n, schools, weeks) => {
    expect(arabicCount(n, ARABIC_NOUNS.school)).toBe(schools);
    expect(arabicCount(n, ARABIC_NOUNS.week)).toBe(weeks);
  });

  it("never writes the digit 1 or 2 next to the noun: those are whole phrases", () => {
    for (const noun of Object.values(ARABIC_NOUNS)) {
      expect(arabicCount(1, noun)).not.toMatch(/^1 /);
      expect(arabicCount(2, noun)).not.toMatch(/^2 /);
    }
  });

  it("changes the 11 to 99 form from the 3 to 10 form for every noun that has both", () => {
    // Where the two forms are the same word (دورة, رسالة جديدة) the table has
    // one form for both ranges, which is correct for those nouns.
    expect(arabicCount(11, ARABIC_NOUNS.application)).toBe("11 طلبًا");
    expect(arabicCount(5, ARABIC_NOUNS.application)).toBe("5 طلبات");
    expect(arabicCount(11, ARABIC_NOUNS.course)).toBe("11 دورة");
    expect(arabicCount(5, ARABIC_NOUNS.course)).toBe("5 دورات");
  });
});
