import { describe, expect, it } from "vitest";

import { arabicCount } from "@/lib/arabic-count";

const SCHOOLS = {
  one: "معهد واحد",
  two: "معهدان",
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
});
