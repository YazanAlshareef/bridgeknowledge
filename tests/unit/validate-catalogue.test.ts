import { describe, expect, it } from "vitest";

import {
  blockedReason,
  collectIssues,
  countByCountry,
  validateDataset,
  validateImporterContract,
  validateRow,
  type Issue,
} from "../../scripts/validate-catalogue";

type Row = Record<string, unknown>;

const SRC = "https://www.example-school.ie/fees";

function course(over: Row = {}): Row {
  return {
    title: "General English 20",
    courseType: "general_english",
    cefrLevel: null,
    hoursPerWeek: 15,
    lessonsPerWeek: 20,
    minWeeks: 1,
    maxWeeks: 48,
    priceAmountMinor: 29000,
    currency: "EUR",
    priceUnit: "per_week",
    priceIsFrom: false,
    priceCovers: "Tuition per week",
    enrolmentFeeMinor: 7000,
    sourceUrl: SRC,
    checkedOn: "2026-10-28",
    confidence: "VERIFIED",
    ...over,
  };
}

function accred(over: Row = {}): Row {
  return {
    kind: "verified",
    body: "Eaquals",
    sourceUrl: "https://www.eaquals.org/our-members/accredited-members/",
    registerUrl: "https://www.eaquals.org/our-members/accredited-members/",
    registerShows: "Listed under Ireland",
    claimText: null,
    checkedOn: "2026-10-28",
    confidence: "VERIFIED",
    ...over,
  };
}

function row(over: Row = {}): Row {
  return {
    id: "example-school-dublin",
    slug: "example-school-dublin",
    name: "Example School Dublin",
    type: "language_school",
    city: "Dublin",
    country: "ie",
    websiteUrl: "https://www.example-school.ie/",
    summaryEn: "A language school in Dublin.",
    yearFounded: 2003,
    courses: [course()],
    accommodation: [],
    accreditationEntries: [accred()],
    sourceUrls: [SRC],
    checkedOn: "2026-10-28",
    confidence: { identity: "VERIFIED", courses: "VERIFIED" },
    provenance: {
      branch: "claude/catalogue-research-a",
      commit: "d38511b",
      file: "data/catalogue/schools.a.json",
      originalSlug: "example-school-dublin",
      originalIndex: 0,
    },
    loadStatus: "ready",
    loadStatusReason: "Priced from the school's own fees page.",
    ...over,
  };
}

const codes = (issues: Issue[], severity?: Issue["severity"]) =>
  issues.filter((i) => !severity || i.severity === severity).map((i) => i.code);

describe("validateRow: a well-formed row", () => {
  it("has no errors", () => {
    expect(codes(validateRow(row()), "error")).toEqual([]);
  });
});

describe("validateRow: required fields", () => {
  it.each(["slug", "name", "type", "websiteUrl", "checkedOn", "loadStatus"])(
    "flags a missing %s",
    (field) => {
      const r = row();
      delete r[field];
      expect(codes(validateRow(r), "error")).toContain("schema");
    },
  );

  it("flags a missing reason for the load status", () => {
    expect(
      codes(validateRow(row({ loadStatusReason: "" })), "error"),
    ).toContain("schema");
  });

  it("flags an upper-case or long country code", () => {
    expect(codes(validateRow(row({ country: "IE" })), "error")).toContain(
      "schema",
    );
    expect(codes(validateRow(row({ country: "irl" })), "error")).toContain(
      "schema",
    );
  });

  it("flags a row with no city or country as unplaceable", () => {
    expect(codes(validateRow(row({ city: null })), "error")).toContain(
      "unplaceable",
    );
    expect(codes(validateRow(row({ country: null })), "error")).toContain(
      "unplaceable",
    );
  });

  it("flags an unknown load status", () => {
    expect(
      codes(validateRow(row({ loadStatus: "approved" })), "error"),
    ).toContain("schema");
  });
});

describe("validateRow: sources and dates on every fact group", () => {
  it("requires an https sourceUrl on a course", () => {
    const http = row({
      courses: [course({ sourceUrl: "http://www.example-school.ie/fees" })],
    });
    expect(codes(validateRow(http), "error")).toContain("source-not-https");
    const none = row({ courses: [course({ sourceUrl: null })] });
    expect(codes(validateRow(none), "error")).toContain("schema");
  });

  it("requires a real checkedOn date on a course", () => {
    expect(
      codes(
        validateRow(row({ courses: [course({ checkedOn: "yesterday" })] })),
        "error",
      ),
    ).toContain("schema");
    expect(
      codes(
        validateRow(row({ courses: [course({ checkedOn: "2026-13-40" })] })),
        "error",
      ),
    ).toContain("schema");
  });

  it("requires sourceUrl and checkedOn on accommodation", () => {
    const acc = {
      name: "Homestay",
      accommodationType: "homestay",
      priceAmountMinor: 25000,
      currency: "EUR",
      priceUnit: "per_week",
      priceIsFrom: false,
      priceCovers: "Half board",
      sourceUrl: null,
      checkedOn: null,
      confidence: "VERIFIED",
    };
    expect(
      codes(validateRow(row({ accommodation: [acc] })), "error"),
    ).toContain("schema");
  });

  it("flags an http website and an http row source", () => {
    expect(
      codes(
        validateRow(row({ websiteUrl: "http://www.example-school.ie/" })),
        "error",
      ),
    ).toContain("source-not-https");
    expect(
      codes(validateRow(row({ sourceUrls: ["http://x.ie/"] })), "error"),
    ).toContain("source-not-https");
  });

  it("flags a website that is an accreditor's register page, not the school's site", () => {
    expect(
      codes(
        validateRow(row({ websiteUrl: "https://www.feltom.com/members/x" })),
        "error",
      ),
    ).toContain("website-is-registry");
  });
});

describe("validateRow: prices", () => {
  it("accepts a null price (unpriced course)", () => {
    const unpriced = course({
      priceAmountMinor: null,
      currency: null,
      priceUnit: null,
      priceIsFrom: null,
    });
    expect(codes(validateRow(row({ courses: [unpriced] })), "error")).toEqual(
      [],
    );
  });

  it("rejects a decimal amount", () => {
    expect(
      codes(
        validateRow(row({ courses: [course({ priceAmountMinor: 290.5 })] })),
        "error",
      ),
    ).toContain("schema");
  });

  it("rejects a string amount", () => {
    expect(
      codes(
        validateRow(row({ courses: [course({ priceAmountMinor: "29000" })] })),
        "error",
      ),
    ).toContain("schema");
  });

  it("requires a currency, a unit and a from flag once an amount is present", () => {
    expect(
      codes(
        validateRow(row({ courses: [course({ currency: null })] })),
        "error",
      ),
    ).toContain("price-basis-incomplete");
    expect(
      codes(
        validateRow(row({ courses: [course({ priceUnit: null })] })),
        "error",
      ),
    ).toContain("price-basis-incomplete");
    expect(
      codes(
        validateRow(row({ courses: [course({ priceIsFrom: null })] })),
        "error",
      ),
    ).toContain("price-basis-incomplete");
  });

  it("rejects a malformed currency", () => {
    expect(
      codes(
        validateRow(row({ courses: [course({ currency: "euro" })] })),
        "error",
      ),
    ).toContain("schema");
  });

  it("requires minimum weeks for a whole-course price, warns for a weekly one", () => {
    const total = course({ priceUnit: "per_course", minWeeks: null });
    expect(codes(validateRow(row({ courses: [total] })), "error")).toContain(
      "price-basis-incomplete",
    );
    const weekly = course({ minWeeks: null });
    const issues = validateRow(row({ courses: [weekly] }));
    expect(codes(issues, "error")).toEqual([]);
    expect(codes(issues, "warning")).toContain("min-weeks-missing");
  });

  it("flags an amount that looks like major units (EUR 290 stored as 290)", () => {
    expect(
      codes(
        validateRow(row({ courses: [course({ priceAmountMinor: 290 })] })),
        "error",
      ),
    ).toContain("price-looks-like-major-units");
  });

  it("flags a unit the database cannot store (per_month)", () => {
    expect(
      codes(
        validateRow(row({ courses: [course({ priceUnit: "per_month" })] })),
        "error",
      ),
    ).toContain("unit-not-importable");
  });

  it("flags a course with no course type", () => {
    expect(
      codes(
        validateRow(row({ courses: [course({ courseType: null })] })),
        "error",
      ),
    ).toContain("course-type-missing");
  });

  it("warns about an inferred basis and about promotional wording", () => {
    const issues = validateRow(
      row({
        courses: [
          course({
            currencyInferred: true,
            priceCovers: "2026 promotion price",
          }),
        ],
      }),
    );
    expect(codes(issues, "warning")).toEqual(
      expect.arrayContaining(["inferred-price-basis", "promotional-price"]),
    );
  });

  it("warns when a 'from' price is not the lowest of its own recorded tiers", () => {
    const tiers = [
      { weeks: "1-4", priceMinor: 29500 },
      { weeks: "36+", priceMinor: 19500 },
    ];
    const notLowest = course({ priceIsFrom: true, priceTiers: tiers });
    expect(
      codes(validateRow(row({ courses: [notLowest] })), "warning"),
    ).toContain("from-price-not-lowest");
    const lowest = course({
      priceIsFrom: true,
      priceAmountMinor: 19500,
      priceTiers: tiers,
    });
    expect(
      codes(validateRow(row({ courses: [lowest] })), "warning"),
    ).not.toContain("from-price-not-lowest");
    const exact = course({ priceIsFrom: false, priceTiers: tiers });
    expect(
      codes(validateRow(row({ courses: [exact] })), "warning"),
    ).not.toContain("from-price-not-lowest");
  });

  it("warns when the currency is unusual for the country", () => {
    expect(
      codes(
        validateRow(row({ courses: [course({ currency: "AUD" })] })),
        "warning",
      ),
    ).toContain("currency-unexpected");
  });
});

describe("validateRow: accreditation typing", () => {
  it("accepts claim, verified and registration entries", () => {
    const entries = [
      accred(),
      accred({
        kind: "claim",
        body: "ACELS",
        registerUrl: null,
        registerShows: null,
        claimText: "School says so",
        confidence: "UNVERIFIED",
      }),
      accred({
        kind: "registration",
        body: "CRICOS provider code",
        confidence: "REPORTED",
        registerUrl: null,
        registerShows: null,
      }),
    ];
    expect(
      codes(validateRow(row({ accreditationEntries: entries })), "error"),
    ).toEqual([]);
  });

  it("rejects an unknown kind such as 'state-recognised' or 'official'", () => {
    expect(
      codes(
        validateRow(
          row({ accreditationEntries: [accred({ kind: "state-recognised" })] }),
        ),
        "error",
      ),
    ).toContain("schema");
    expect(
      codes(
        validateRow(
          row({ accreditationEntries: [accred({ kind: "official" })] }),
        ),
        "error",
      ),
    ).toContain("schema");
  });

  it("rejects 'official' or 'state-recognised' wording on a claim", () => {
    for (const body of [
      "State-recognised by ACELS",
      "Official accreditation (ACELS)",
      "Government-approved accreditation",
      "Officially recognised",
    ]) {
      const claim = accred({
        kind: "claim",
        body,
        registerUrl: null,
        registerShows: null,
        confidence: "UNVERIFIED",
      });
      expect(
        codes(validateRow(row({ accreditationEntries: [claim] })), "error"),
      ).toContain("claim-labelled-official");
    }
  });

  it("requires register evidence on a verified entry", () => {
    expect(
      codes(
        validateRow(
          row({ accreditationEntries: [accred({ registerUrl: null })] }),
        ),
        "error",
      ),
    ).toContain("verified-without-evidence");
    expect(
      codes(
        validateRow(
          row({ accreditationEntries: [accred({ registerShows: "" })] }),
        ),
        "error",
      ),
    ).toContain("verified-without-evidence");
    expect(
      codes(
        validateRow(
          row({ accreditationEntries: [accred({ confidence: "UNVERIFIED" })] }),
        ),
        "error",
      ),
    ).toContain("verified-without-evidence");
  });

  it("does not let a claim carry VERIFIED confidence", () => {
    const claim = accred({ kind: "claim", confidence: "VERIFIED" });
    expect(
      codes(validateRow(row({ accreditationEntries: [claim] })), "error"),
    ).toContain("claim-marked-verified");
  });

  it("requires a source and date on every entry", () => {
    expect(
      codes(
        validateRow(
          row({ accreditationEntries: [accred({ sourceUrl: null })] }),
        ),
        "error",
      ),
    ).toContain("accreditation-source-missing");
    expect(
      codes(
        validateRow(
          row({ accreditationEntries: [accred({ checkedOn: null })] }),
        ),
        "error",
      ),
    ).toContain("schema");
  });
});

describe("audit rules", () => {
  it("fails an enrolment fee of 0: an unknown fee is null, never 0", () => {
    expect(
      codes(
        validateRow(row({ courses: [course({ enrolmentFeeMinor: 0 })] })),
        "error",
      ),
    ).toContain("enrolment-fee-zero");
    expect(
      codes(
        validateRow(row({ courses: [course({ enrolmentFeeMinor: null })] })),
        "error",
      ),
    ).not.toContain("enrolment-fee-zero");
    expect(
      codes(
        validateRow(row({ courses: [course({ enrolmentFeeMinor: 7000 })] })),
        "error",
      ),
    ).not.toContain("enrolment-fee-zero");
  });

  it("fails a stored fee when a newer year's fee is published beside it", () => {
    const stale = course({ feeYear: 2026, newerFeeYear: 2027 });
    expect(codes(validateRow(row({ courses: [stale] })), "error")).toContain(
      "newer-fees-published",
    );
    const current = course({ feeYear: 2027 });
    expect(
      codes(validateRow(row({ courses: [current] })), "error"),
    ).not.toContain("newer-fees-published");
  });

  it("fails a fee year older than the year the row was checked", () => {
    const old = course({ feeYear: 2025 });
    expect(codes(validateRow(row({ courses: [old] })), "error")).toContain(
      "fee-year-stale",
    );
    expect(
      codes(
        validateRow(row({ courses: [course({ feeYear: 2026 })] })),
        "error",
      ),
    ).not.toContain("fee-year-stale");
  });

  it("fails ranking or superlative wording on a claim, but not an ordinal in a register's own listing", () => {
    const claim = (registerShows: string) =>
      row({
        accreditations: [
          {
            body: "British Council",
            kind: "claim_unverified",
            registerShows,
            confidence: "UNVERIFIED",
          },
        ],
      });
    expect(
      codes(
        validateRow(
          claim("School says its courses got top marks in two inspections"),
        ),
        "error",
      ),
    ).toContain("ranking-claim");
    expect(
      codes(
        validateRow(
          claim("School says it was the second language school accredited"),
        ),
        "error",
      ),
    ).toContain("ranking-claim");
    expect(
      codes(
        validateRow(
          claim("School says it holds this; not checked against a register."),
        ),
        "error",
      ),
    ).not.toContain("ranking-claim");
    const register = row({
      accreditations: [
        {
          body: "TrustEd Ireland",
          kind: "quality",
          registerShows:
            "Named among the first five providers authorised (QQI news item)",
          confidence: "VERIFIED",
        },
      ],
    });
    expect(codes(validateRow(register), "error")).not.toContain(
      "ranking-claim",
    );
  });

  it("warns when campuses of one school carry an identical priced course set", () => {
    const a = row({ slug: "a", id: "a", city: "Dublin" });
    const b = row({ slug: "b", id: "b", city: "Cork" });
    const issues = collectIssues([a, b] as never[]);
    expect(codes(issues.get("a") ?? [], "warning")).toContain("campus-clone");
    const c = row({
      slug: "c",
      id: "c",
      city: "Cork",
      courses: [course({ priceAmountMinor: 31000 })],
    });
    expect(
      codes(collectIssues([a, c] as never[]).get("a") ?? [], "warning"),
    ).not.toContain("campus-clone");
  });
});

describe("blocked and excluded schools", () => {
  it.each([
    ["els-language-centers", "https://www.els.edu/"],
    ["ilac", "https://www.ilac.com/"],
    ["bellerbys", "https://www.bellerbys.com/"],
    ["embassy-english", "https://www.embassyenglish.com/"],
  ])("recognises %s", (slug, websiteUrl) => {
    expect(blockedReason(row({ slug, websiteUrl }))).toBeTruthy();
  });

  it("recognises a research flag that says the school is closed or unreachable", () => {
    expect(blockedReason(row({ excluded: true }))).toBeTruthy();
    expect(blockedReason(row({ blocked: true }))).toBeTruthy();
  });

  it("does not block an ordinary school", () => {
    expect(blockedReason(row())).toBeNull();
  });

  it("can never be loadStatus ready", () => {
    const rows = [
      row({
        slug: "ilac",
        id: "ilac",
        websiteUrl: "https://www.ilac.com/",
        city: "Toronto",
        country: "ca",
      }),
    ];
    const report = validateDataset(rows as never[]);
    expect(report.violations.join("\n")).toMatch(/ilac.*blocked|excluded/i);
  });

  it("allows them as excluded or waiting-for-price-list", () => {
    const rows = [
      row({
        slug: "ilac",
        id: "ilac",
        websiteUrl: "https://www.ilac.com/",
        loadStatus: "excluded",
        loadStatusReason: "Ceased operations.",
      }),
      row({
        slug: "embassy-english",
        id: "embassy-english",
        websiteUrl: "https://www.embassyenglish.com/",
        city: "London",
        country: "gb",
        loadStatus: "waiting-for-price-list",
        loadStatusReason: "Site blocks automated fetch.",
      }),
    ];
    expect(validateDataset(rows as never[]).violations).toEqual([]);
  });

  it("treats a site that could not be fetched as unverified, so it cannot be ready", () => {
    const r = row({
      officialSiteFetch:
        "BLOCKED: HTTP 403 to automated fetch; not worked around",
    });
    expect(codes(validateRow(r), "error")).toContain("own-site-unverified");
  });

  it("requires VERIFIED identity", () => {
    expect(
      codes(
        validateRow(row({ confidence: { identity: "UNVERIFIED" } })),
        "error",
      ),
    ).toContain("identity-unverified");
  });
});

describe("validateDataset", () => {
  it("rejects a duplicate slug or id", () => {
    const report = validateDataset([row(), row()] as never[]);
    expect(report.violations.join("\n")).toMatch(/duplicate (slug|id)/i);
  });

  it("flags the same website host in the same city as a duplicate school", () => {
    const a = row({
      slug: "a",
      id: "a",
      loadStatus: "needs-review",
      loadStatusReason: "dup",
    });
    const b = row({
      slug: "b",
      id: "b",
      websiteUrl: "https://example-school.ie/about",
      loadStatus: "needs-review",
      loadStatusReason: "dup",
    });
    const issues = collectIssues([a, b] as never[]);
    expect(codes(issues.get("a") ?? [], "error")).toContain("duplicate-school");
    expect(codes(issues.get("b") ?? [], "error")).toContain("duplicate-school");
  });

  it("does not call a chain with one host and different cities a duplicate", () => {
    const a = row({ slug: "a", id: "a", city: "Dublin" });
    const b = row({ slug: "b", id: "b", city: "Cork" });
    const issues = collectIssues([a, b] as never[]);
    expect(codes(issues.get("a") ?? [], "error")).not.toContain(
      "duplicate-school",
    );
  });

  it("flags rows of one chain that disagree on the founding year", () => {
    const a = row({ slug: "a", id: "a", city: "Dublin", yearFounded: 1991 });
    const b = row({ slug: "b", id: "b", city: "Cork", yearFounded: 1999 });
    const issues = collectIssues([a, b] as never[]);
    expect(codes(issues.get("a") ?? [], "error")).toContain("batches-disagree");
  });

  it("rejects a ready row that has validation errors", () => {
    const bad = row({ courses: [course({ currency: null })] });
    const report = validateDataset([bad] as never[]);
    expect(report.violations.join("\n")).toMatch(/ready.*error/i);
  });

  it("rejects a ready row with no priced, verified course", () => {
    const unpriced = course({
      priceAmountMinor: null,
      currency: null,
      priceUnit: null,
      priceIsFrom: null,
    });
    const report = validateDataset([row({ courses: [unpriced] })] as never[]);
    expect(report.violations.join("\n")).toMatch(/ready.*priced/i);
  });

  it("accepts a clean dataset", () => {
    expect(validateDataset([row()] as never[]).violations).toEqual([]);
  });

  it("counts rows per country and status", () => {
    const rows = [
      row(),
      row({
        slug: "b",
        id: "b",
        city: "Cork",
        loadStatus: "needs-review",
        loadStatusReason: "x",
      }),
      row({
        slug: "c",
        id: "c",
        city: "Toronto",
        country: "ca",
        loadStatus: "waiting-for-price-list",
        loadStatusReason: "x",
      }),
    ];
    const counts = countByCountry(rows as never[]);
    expect(counts.ie).toMatchObject({ total: 2, ready: 1, "needs-review": 1 });
    expect(counts.ca).toMatchObject({ total: 1, "waiting-for-price-list": 1 });
  });
});

describe("validateImporterContract", () => {
  const importerReady = (over: Row = {}) =>
    row({
      accreditations: [],
      citySlug: "dublin",
      loadStatus: "ready",
      ...over,
    });
  const file = (schools: Row[], over: Row = {}) => ({
    version: 1,
    countries: [{ code: "ie", slug: "ireland", nameEn: "Ireland" }],
    cities: [
      { countryCode: "ie", slug: "dublin", nameEn: "Dublin", nameAr: null },
    ],
    schools,
    ...over,
  });

  it("accepts a ready row the importer can load", () => {
    expect(validateImporterContract(file([importerReady()]))).toEqual([]);
  });

  it("rejects a version the importer does not read", () => {
    expect(
      validateImporterContract(file([importerReady()], { version: 2 })).join(
        "\n",
      ),
    ).toMatch(/version 2/);
  });

  it("rejects a bare array, which is not the importer's file", () => {
    expect(validateImporterContract([importerReady()]).length).toBeGreaterThan(
      0,
    );
  });

  it("rejects a ready row with an unpriced course", () => {
    const unpriced = course({
      priceAmountMinor: null,
      currency: null,
      priceUnit: null,
      priceIsFrom: null,
    });
    const problems = validateImporterContract(
      file([importerReady({ courses: [course(), unpriced] })]),
    );
    expect(problems.join("\n")).toMatch(/example-school-dublin.*courses\.1/);
  });

  it("rejects a numbered-registration claim without its number", () => {
    const bad = importerReady({
      accreditations: [
        { body: "CRICOS", kind: "registration", confidence: "REPORTED" },
      ],
    });
    expect(validateImporterContract(file([bad])).join("\n")).toMatch(
      /registration needs its number/,
    );
  });

  it("rejects a city the file does not declare", () => {
    expect(
      validateImporterContract(
        file([importerReady({ citySlug: "galway" })]),
      ).join("\n"),
    ).toMatch(/galway.*cities/);
  });

  it("rejects a ready row whose country the file does not declare", () => {
    const noCountries = file([importerReady()], {
      countries: [{ code: "au", slug: "australia", nameEn: "Australia" }],
    });
    expect(validateImporterContract(noCountries).join("\n")).toMatch(
      /country "ie".*countries block/,
    );
    const declared = file([importerReady()], {
      countries: [{ code: "ie", slug: "ireland", nameEn: "Ireland" }],
    });
    expect(validateImporterContract(declared)).toEqual([]);
  });

  it("does not look at rows that are not ready", () => {
    const notReady = importerReady({
      loadStatus: "needs-review",
      courses: [{ nonsense: true }],
    });
    expect(validateImporterContract(file([notReady]))).toEqual([]);
  });
});
