import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  deriveCourseSlugs,
  IMPORT_DENYLIST,
  parseCatalogueFile,
  parseTierLadder,
} from "@/server/domain/catalogue-import";

// Test rows are deliberately malformed in many ways; they are not typed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

const fixture = () =>
  JSON.parse(
    readFileSync("tests/fixtures/catalogue/schools.fixture.json", "utf8"),
  );

/** A copy of the fixture's first school with `change` applied, wrapped in a file. */
function withSchool(change: (school: Loose) => void) {
  const file = fixture();
  const school = file.schools[0];
  change(school);
  return parseCatalogueFile({ ...file, schools: [school] });
}

describe("parseCatalogueFile on the fixture", () => {
  const parsed = parseCatalogueFile(fixture());

  it("loads only ready rows and reports every other row with its reason", () => {
    expect(parsed.rows.map((r) => r.slug)).toEqual([
      "itest-0024-fixture-alpha",
      "itest-0024-fixture-beta",
    ]);
    expect(parsed.skipped.map((s) => s.slug).sort()).toEqual([
      "els-language-centers",
      "itest-0024-fixture-gamma",
    ]);
    expect(parsed.invalid).toEqual([]);
    expect(parsed.fileProblems).toEqual([]);
  });

  it("never loads a denylisted school even when the file says ready", () => {
    expect(IMPORT_DENYLIST).toContain("els-language-centers");
    const els = parsed.skipped.find((s) => s.slug === "els-language-centers");
    expect(els?.reason).toMatch(/denylist/);
  });

  it("turns tiers into a from_weeks ladder", () => {
    const course = parsed.rows[0]!.courses[0]!;
    expect(course.tiers).toEqual([
      { fromWeeks: 1, priceMinor: 29500 },
      { fromWeeks: 5, priceMinor: 26000 },
      { fromWeeks: 12, priceMinor: 23000 },
    ]);
    expect(course.priceBasis).toBe("from");
    expect(course.promoPriceMinor).toBe(26550);
    expect(course.priceSourceUrl).toBe("https://alpha.example/fees/");
  });

  it("keeps a school's own claim out of the legacy accreditations list", () => {
    const alpha = parsed.rows[0]!;
    expect(alpha.verifiedAccreditationNames).toEqual(["Eaquals"]);
    expect(alpha.accreditations.map((a) => [a.body, a.kind])).toEqual([
      ["Eaquals", "quality"],
      ["ACELS", "claim_unverified"],
    ]);
  });

  it("keeps a registration out of the legacy list and carries its number", () => {
    const beta = parsed.rows[1]!;
    expect(beta.verifiedAccreditationNames).toEqual([]);
    expect(beta.accreditations[0]).toMatchObject({
      kind: "registration",
      registrationNumber: "03100G",
    });
  });

  it("marks an inferred currency as an estimate and says so", () => {
    const beta = parsed.rows[1]!;
    expect(beta.courses[0]!.priceBasis).toBe("estimate");
    expect(beta.warnings.join(" ")).toMatch(/currency inferred/);
    expect(beta.warnings.join(" ")).toMatch(/enrolment fee not published/);
    expect(beta.courses[0]!.enrolmentFeeMinor).toBe(0);
    expect(beta.courses[0]!.enrolmentFeePublished).toBe(false);
  });

  it("skips accommodation with no published price and warns", () => {
    const alpha = parsed.rows[0]!;
    expect(alpha.accommodations.map((a) => a.name)).toEqual(["Host family"]);
    expect(alpha.warnings.join(" ")).toMatch(/no price published/);
  });
});

describe("priceVariesBySeason", () => {
  it("makes a course and an accommodation an estimate, even with a 'from' price, and warns", () => {
    const parsed = withSchool((s) => {
      s.courses[0].priceVariesBySeason = true; // alpha's course 0 is priceIsFrom
      s.accommodation[0].priceVariesBySeason = true;
    });
    const row = parsed.rows[0]!;
    expect(row.courses[0]!.priceBasis).toBe("estimate");
    expect(row.accommodations[0]!.priceBasis).toBe("estimate");
    expect(
      row.warnings.filter((w) =>
        /price varies by season, basis estimate/.test(w),
      ),
    ).toHaveLength(2);
  });

  it("wins over 'from' on an accommodation too (priceIsFrom and priceVariesBySeason both true)", () => {
    const row = withSchool((s) => {
      s.accommodation[0].priceIsFrom = true;
      s.accommodation[0].priceVariesBySeason = true;
    }).rows[0]!;
    expect(row.accommodations[0]!.priceBasis).toBe("estimate");
  });

  it("is off by default, and a file without the field loads as before", () => {
    const row = withSchool(() => {}).rows[0]!;
    expect(row.courses[0]!.priceBasis).toBe("from");
    expect(row.warnings.join(" ")).not.toMatch(/varies by season/);
    const off = withSchool((s) => {
      s.courses[0].priceVariesBySeason = false;
    }).rows[0]!;
    expect(off.courses[0]!.priceBasis).toBe("from");
  });

  it("rejects a non-boolean", () => {
    const parsed = withSchool((s) => {
      s.courses[0].priceVariesBySeason = "yes";
    });
    expect(parsed.invalid.length).toBe(1);
  });
});

describe("parseCatalogueFile rejections", () => {
  const invalid = (change: (s: Loose) => void) =>
    withSchool(change).invalid[0]?.problems.join(" | ") ?? "";

  it("rejects float money", () => {
    expect(invalid((s) => (s.courses[0].priceAmountMinor = 295.5))).toMatch(
      /integer/,
    );
  });
  it("rejects negative money", () => {
    expect(invalid((s) => (s.courses[0].priceAmountMinor = -1))).toMatch(
      /negative/,
    );
  });
  it("rejects a bad currency", () => {
    expect(invalid((s) => (s.courses[0].currency = "euro"))).toMatch(
      /ISO 4217/,
    );
  });
  it("rejects a course with no price", () => {
    expect(invalid((s) => (s.courses[0].priceAmountMinor = null))).toMatch(
      /priceAmountMinor/,
    );
  });
  it("rejects a course with no unit", () => {
    expect(invalid((s) => delete s.courses[0].priceUnit)).toMatch(/priceUnit/);
  });
  it("rejects a missing source URL or checked date on a price", () => {
    expect(invalid((s) => delete s.courses[0].sourceUrl)).toMatch(/sourceUrl/);
    expect(invalid((s) => delete s.courses[0].checkedOn)).toMatch(/checkedOn/);
  });
  it("rejects a non-https source and a non-https website", () => {
    expect(
      invalid((s) => (s.courses[0].sourceUrl = "http://alpha.example")),
    ).toMatch(/https/);
    expect(invalid((s) => (s.websiteUrl = "javascript:alert(1)"))).toMatch(
      /https/,
    );
  });
  it("rejects an impossible date", () => {
    expect(invalid((s) => (s.checkedOn = "2026-02-30"))).toMatch(
      /real calendar date/,
    );
  });
  it("rejects a school claim marked verified", () => {
    expect(
      invalid(
        (s) =>
          (s.accreditations[1] = {
            body: "ACELS",
            kind: "claim_unverified",
            confidence: "VERIFIED",
            registerUrl: "https://r.example",
            checkedOn: "2026-11-01",
          }),
      ),
    ).toMatch(/own claim cannot be marked verified/);
  });
  it("rejects a registration without its number", () => {
    expect(
      invalid(
        (s) =>
          (s.accreditations[0] = {
            body: "CRICOS",
            kind: "registration",
            confidence: "UNVERIFIED",
          }),
      ),
    ).toMatch(/needs its number/);
  });
  it("rejects verified without a register page and date", () => {
    expect(
      invalid(
        (s) =>
          (s.accreditations[1] = {
            body: "X",
            kind: "quality",
            confidence: "VERIFIED",
          }),
      ),
    ).toMatch(/verified needs registerUrl/);
  });
  it("rejects overlapping, gapped or misplaced tiers", () => {
    const bad = (weeks: string[]) =>
      invalid(
        (s) =>
          (s.courses[0].priceTiers = weeks.map((w) => ({
            weeks: w,
            priceMinor: 1,
          }))),
      );
    expect(bad(["1-4", "4-8"])).toMatch(/does not follow on/);
    expect(bad(["1-4", "6-8"])).toMatch(/does not follow on/);
    expect(bad(["1+", "5-8"])).toMatch(/open tier/);
  });
  it("rejects a promotion with no end date or not below the price", () => {
    expect(invalid((s) => (s.courses[0].promo = { priceMinor: 100 }))).toMatch(
      /endsOn/,
    );
    expect(
      invalid(
        (s) =>
          (s.courses[0].promo = { priceMinor: 29500, endsOn: "2026-12-31" }),
      ),
    ).toMatch(/below the list price/);
  });
  it("rejects an unknown load status? no: it skips it", () => {
    const file = fixture();
    file.schools[0].loadStatus = "maybe";
    const parsed = parseCatalogueFile(file);
    expect(
      parsed.skipped.some((s) => s.slug === "itest-0024-fixture-alpha"),
    ).toBe(true);
  });
  it("rejects half a coordinate and a duplicate slug", () => {
    expect(invalid((s) => delete s.longitude)).toMatch(
      /latitude and longitude/,
    );
    const file = fixture();
    file.schools.push({ ...file.schools[0] });
    expect(parseCatalogueFile(file).invalid[0]?.problems[0]).toMatch(/twice/);
  });
  it("rejects an unsupported file version and a non-object file", () => {
    expect(
      parseCatalogueFile({ ...fixture(), version: 99 }).fileProblems[0],
    ).toMatch(/not supported/);
    expect(parseCatalogueFile("nope").fileProblems.length).toBeGreaterThan(0);
  });
  it("reports all problems in a row, not only the first", () => {
    const problems = withSchool((s) => {
      s.courses[0].priceAmountMinor = -1;
      s.courses[0].currency = "x";
    }).invalid[0]!.problems;
    expect(problems.length).toBeGreaterThanOrEqual(2);
  });
});

describe("pure helpers", () => {
  it("derives deterministic unique course slugs", () => {
    expect(
      deriveCourseSlugs([
        "General English (20 hours per week)",
        "General English (20 hours per week)",
        "Café & Co",
      ]),
    ).toEqual([
      "general-english-20-hours-per-week",
      "general-english-20-hours-per-week-2",
      "cafe-and-co",
    ]);
  });
  it("parses a ladder", () => {
    expect(
      parseTierLadder([
        { weeks: "1-4", priceMinor: 5 },
        { weeks: "5+", priceMinor: 4 },
      ]),
    ).toEqual({
      tiers: [
        { fromWeeks: 1, priceMinor: 5 },
        { fromWeeks: 5, priceMinor: 4 },
      ],
      problems: [],
    });
  });
});

describe("countries block", () => {
  const withCountries = (countries: unknown) =>
    parseCatalogueFile({ ...fixture(), countries });

  it("is optional and parsed when present", () => {
    expect(parseCatalogueFile(fixture()).countries).toEqual([]);
    const parsed = withCountries([
      {
        code: "sg",
        slug: "singapore",
        nameEn: "Singapore",
        nameAr: "سنغافورة",
      },
      { code: "ph", slug: "philippines", nameEn: "Philippines" },
    ]);
    expect(parsed.fileProblems).toEqual([]);
    expect(parsed.countries).toEqual([
      {
        code: "sg",
        slug: "singapore",
        nameEn: "Singapore",
        nameAr: "سنغافورة",
      },
      { code: "ph", slug: "philippines", nameEn: "Philippines", nameAr: null },
    ]);
  });

  it.each([
    [
      "an upper-case code",
      [{ code: "SG", slug: "singapore", nameEn: "Singapore" }],
    ],
    [
      "a three-letter code",
      [{ code: "sgp", slug: "singapore", nameEn: "Singapore" }],
    ],
    ["a bad slug", [{ code: "sg", slug: "Singa pore", nameEn: "Singapore" }]],
    ["a blank name", [{ code: "sg", slug: "singapore", nameEn: " " }]],
    [
      "a repeated code",
      [
        { code: "sg", slug: "singapore", nameEn: "Singapore" },
        { code: "sg", slug: "singapore-2", nameEn: "Singapore" },
      ],
    ],
  ])("rejects %s", (_name, countries) => {
    expect(withCountries(countries).fileProblems.length).toBeGreaterThan(0);
  });
});

describe("denylist: ELS, ILAC, Bellerbys, Embassy", () => {
  const row = (over: Loose) => ({
    ...fixture().schools[0],
    slug: "totally-ordinary-slug",
    name: "Ordinary Language School",
    websiteUrl: "https://ordinary.example/",
    ...over,
  });
  const parse = (over: Loose) =>
    parseCatalogueFile({ ...fixture(), schools: [row(over)] });

  it("lets an ordinary ready row through", () => {
    expect(parse({}).rows).toHaveLength(1);
  });

  it.each([
    ["ELS by name", { name: "ELS Language Centers" }],
    ["ELS by name, lower case", { name: "els language centres, boston" }],
    ["ILAC by name", { name: "ILAC International College" }],
    ["Bellerbys by name", { name: "Bellerbys Global" }],
    [
      "Bellerbys inside a longer name",
      { name: "The Bellerbys College London" },
    ],
    ["Embassy by name", { name: "Embassy English Brighton" }],
    ["Embassy, upper case", { name: "EMBASSY CES" }],
    ["ELS by slug", { slug: "els-language-centers" }],
    ["ILAC by slug", { slug: "ilac-toronto" }],
    ["Bellerbys by slug", { slug: "bellerbys-global" }],
    ["Embassy by slug", { slug: "embassy-english-brighton" }],
    ["ELS by website", { websiteUrl: "https://www.els.edu/en/" }],
    ["ILAC by website", { websiteUrl: "https://ilac.com/toronto" }],
    [
      "Bellerbys by website",
      { websiteUrl: "https://www.bellerbysglobal.com/" },
    ],
    ["Embassy by website", { websiteUrl: "https://www.embassyenglish.com/" }],
    ["ELS by name with dots (E.L.S.)", { name: "E.L.S. Language Centers" }],
    ["ELS by name with spaced letters", { name: "E L S Language Centers" }],
    ["ILAC by name with dots", { name: "I.L.A.C. Toronto" }],
    ["ILAC as a slug segment anywhere", { slug: "toronto-ilac" }],
    ["ELS as a slug segment anywhere", { slug: "boston-els-centre" }],
    ["Embassy as a slug segment", { slug: "brighton-embassy-english" }],
    ["Bellerbys as a slug segment", { slug: "london-bellerbys-college" }],
    ["a host with a trailing dot", { websiteUrl: "https://www.els.edu./en/" }],
    [
      "a host with a trailing dot, upper case",
      { websiteUrl: "https://WWW.ILAC.COM./" },
    ],
    [
      "a denylisted host only in sourceUrls",
      { sourceUrls: ["https://bellerbys.com/x"] },
    ],
  ])("rejects %s even though loadStatus is ready", (_label, over) => {
    const parsed = parse(over);
    expect(parsed.rows).toEqual([]);
    expect(parsed.skipped).toHaveLength(1);
    expect(parsed.skipped[0]!.reason).toMatch(/denylist/);
  });

  it("does not catch innocent slugs that merely contain the letters", () => {
    for (const slug of [
      "angels-school",
      "wells-college",
      "excels-english",
      "pilacy-institute",
    ]) {
      expect(parse({ slug }).rows, slug).toHaveLength(1);
    }
  });

  it("does not catch innocent names that merely contain the letters", () => {
    for (const slug of [
      "angels-school",
      "wells-college",
      "excels-english",
      "pilacy-institute",
    ]) {
      expect(parse({ slug }).rows, slug).toHaveLength(1);
    }
    for (const name of [
      "Excels English",
      "Angels Language Centre",
      "Wells College of English",
      "Pilacy Institute",
    ]) {
      expect(parse({ name }).rows, name).toHaveLength(1);
    }
  });

  it("does not catch a host that merely ends in the same letters", () => {
    expect(parse({ websiteUrl: "https://notels.edu/" }).rows).toHaveLength(1);
    expect(parse({ websiteUrl: "https://pels.edu/" }).rows).toHaveLength(1);
  });
});

describe("enrolment fee: absent is not free", () => {
  const course = (over: Loose) =>
    parseCatalogueFile({
      ...fixture(),
      schools: [
        {
          ...fixture().schools[0],
          courses: [{ ...fixture().schools[0].courses[1], ...over }],
        },
      ],
    }).rows[0]!.courses[0]!;

  it("an absent or null fee is stored as 0 but flagged not published", () => {
    for (const over of [
      { enrolmentFeeMinor: null },
      { enrolmentFeeMinor: undefined },
    ]) {
      const c = course(over);
      expect(c.enrolmentFeeMinor).toBe(0);
      expect(c.enrolmentFeePublished).toBe(false);
    }
  });

  it("a genuine 0 stays 0 and is published (a free enrolment)", () => {
    const c = course({ enrolmentFeeMinor: 0 });
    expect(c.enrolmentFeeMinor).toBe(0);
    expect(c.enrolmentFeePublished).toBe(true);
    expect(c.priceNote ?? "").not.toMatch(/not published/i);
  });

  it("a stated fee is published", () => {
    const c = course({ enrolmentFeeMinor: 7500 });
    expect(c.enrolmentFeeMinor).toBe(7500);
    expect(c.enrolmentFeePublished).toBe(true);
  });
});
