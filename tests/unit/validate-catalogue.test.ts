import { describe, expect, it } from "vitest";

import {
  arabicLineProblems,
  blockedReason,
  collectIssues,
  countByCountry,
  descriptionProblems,
  editorWordProblems,
  expiredPeriodProblems,
  summaryArProblems,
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
    feeYear: 2026,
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
    summaryAr: "مدرسة لغات في \u2068Dublin\u2069.",
    summaryArStatus: "machine-drafted, needs native read",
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

  it("fails when a 'from' price is not the lowest of its own recorded tiers", () => {
    const tiers = [
      { weeks: "1-4", priceMinor: 29500 },
      { weeks: "36+", priceMinor: 19500 },
    ];
    const notLowest = course({ priceIsFrom: true, priceTiers: tiers });
    expect(
      codes(validateRow(row({ courses: [notLowest] })), "error"),
    ).toContain("from-price-not-lowest");
    const lowest = course({
      priceIsFrom: true,
      priceAmountMinor: 19500,
      priceTiers: tiers,
    });
    expect(
      codes(validateRow(row({ courses: [lowest] })), "error"),
    ).not.toContain("from-price-not-lowest");
    const exact = course({ priceIsFrom: false, priceTiers: tiers });
    expect(
      codes(validateRow(row({ courses: [exact] })), "error"),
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

  it("fails a stored fee when its own note prints a newer year's fee, even with newerFeeYear unset", () => {
    const flagged = (priceCovers: string, feeYear = 2026) =>
      codes(
        validateRow(row({ courses: [course({ feeYear, priceCovers })] })),
        "error",
      );
    for (const text of [
      "AUD 630 a week in 2026 and AUD 655 a week in 2027.",
      "2026: AU$545 a week; the apply page also prints 2027 tuition of AU$565 a week.",
      "NZ$546 a week (2026) and NZ$564 a week (2027).",
      "2027: A$660 per week (2026: A$640).",
    ])
      expect(flagged(text), text).toContain("newer-fees-published");
    // The newest year, or no newer figure, is fine.
    expect(
      flagged("AUD 630 a week in 2026 and AUD 655 a week in 2027.", 2027),
    ).not.toContain("newer-fees-published");
    expect(
      flagged("Fees for 2027 start dates booked on or after 1 Nov 2026."),
    ).not.toContain("newer-fees-published");
    expect(flagged("Starts 4 January 2027. EUR 250 a week.")).not.toContain(
      "newer-fees-published",
    );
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

describe("Editor words in parent-facing notes", () => {
  const withNote = (over: Row) => row(over);
  it("accepts plain parent language", () => {
    const r = withNote({
      courses: [
        course({
          priceCovers:
            "Summer starts (1 June to 31 August) cost EUR 250 a week; the price shown is for the rest of the year.",
          intakeNote: "Starts every Monday.",
        }),
      ],
    });
    expect(editorWordProblems(r)).toEqual([]);
  });
  it.each([
    "The page's total, stored here, is USD 3,997.",
    "The year held in the data is a convention.",
    "Lowest tier stored as 'from'.",
    "This row has no fee.",
    "The importer reads this field.",
    "See priceNote for details.",
    "The price was recorded from the page.",
    "Currency inferred from the provider.",
  ])("rejects %s in a course note", (text) => {
    const r = withNote({ courses: [course({ priceCovers: text })] });
    expect(editorWordProblems(r).length).toBeGreaterThan(0);
  });
  it.each([
    "Students can use stored luggage rooms.",
    "Classes are held in the school's main building.",
    "Lockers are arranged in 3 rows of lockers.",
    "Fields of study include law and engineering.",
    "A data protection fee of EUR 20 applies.",
    "Every recorded lesson is available for a week.",
    "The campus has sports fields.",
    "Classes are held in the city centre.",
  ])("accepts ordinary wording: %s", (text) => {
    expect(
      editorWordProblems(
        withNote({ courses: [course({ priceCovers: text })] }),
      ),
    ).toEqual([]);
  });
  it.each([
    "The price list's room labels did not extract as text.",
    "The price was not read.",
    "Entry rules were not read here.",
  ])("rejects process wording: %s", (text) => {
    expect(
      editorWordProblems(withNote({ courses: [course({ priceCovers: text })] }))
        .length,
    ).toBeGreaterThan(0);
  });
  it("reads accommodation notes, intake notes and the English summary", () => {
    expect(
      editorWordProblems(
        withNote({
          accommodation: [{ name: "Homestay", priceCovers: "Price stored." }],
        }),
      ).length,
    ).toBeGreaterThan(0);
    expect(
      editorWordProblems(
        withNote({ courses: [course({ intakeNote: "Dates in the data." })] }),
      ).length,
    ).toBeGreaterThan(0);
    expect(
      editorWordProblems(withNote({ summaryEn: "A school; fields stored." }))
        .length,
    ).toBeGreaterThan(0);
  });
  it("is a dataset violation on a ready row only", () => {
    const bad = {
      courses: [course({ priceCovers: "Price stored as from." })],
    };
    expect(
      validateDataset([withNote(bad)] as never[]).violations.join(" "),
    ).toMatch(/editor word/);
    expect(
      validateDataset([
        withNote({
          ...bad,
          loadStatus: "needs-review",
          loadStatusReason: "held",
        }),
      ] as never[]).violations.join(" "),
    ).not.toMatch(/editor word/);
  });
});

describe("A price that applies only to a period that has already ended", () => {
  const acc = (priceCovers: string) => ({
    name: "Apartment",
    priceCovers,
    priceAmountMinor: 30000,
  });
  const forRow = (priceCovers: string, checkedOn = "2026-10-25") =>
    expiredPeriodProblems(
      row({ checkedOn, accommodation: [acc(priceCovers)] }),
    );
  it("flags a period that ended before the row was checked", () => {
    for (const text of [
      "Applies 24 May to 16 Aug 2026 only. Placement fee EUR 70.",
      "Applies 24 May - 16 Aug 2026 only.",
      "Available 24 May to 16 Aug 2026.",
      "Valid from 1 Jan to 30 Jun 2026.",
      "Applies May 24-Aug 16, 2026 only.",
      "Price valid until 31 August 2026.",
    ])
      expect(forRow(text).length, text).toBeGreaterThan(0);
  });
  it("accepts a period that has not ended, with or without 'only'", () => {
    for (const text of [
      "Available 9 May to 28 Aug 2027 only, plus EUR 110 placement fee.",
      "Applies 1 Jan to 23 May and 17 Aug to 31 Dec 2026.",
      "Price valid until 31 October 2027.",
      "A summer supplement of EUR 50 a week applies from 31 May to 30 Aug.",
      "High season (27 June to 29 August 2027) costs EUR 289 a week.",
      "Plain note with no dates.",
    ])
      expect(forRow(text), text).toEqual([]);
  });
  it("reads courses too, and is a dataset violation on a ready row only", () => {
    const r = row({
      checkedOn: "2026-10-25",
      courses: [course({ priceCovers: "Applies 1 Jan to 30 Jun 2026 only." })],
    });
    expect(expiredPeriodProblems(r).length).toBeGreaterThan(0);
    expect(validateDataset([r] as never[]).violations.join(" ")).toMatch(
      /period that ended/,
    );
    expect(
      validateDataset([
        { ...r, loadStatus: "needs-review", loadStatusReason: "held" },
      ] as never[]).violations.join(" "),
    ).not.toMatch(/period that ended/);
  });
  it("skips an item that shows no price, so it can explain the ended period", () => {
    expect(
      expiredPeriodProblems(
        row({
          checkedOn: "2026-10-25",
          accommodation: [
            {
              name: "Apartment",
              priceAmountMinor: null,
              priceCovers:
                "This price applied only 24 May to 16 Aug 2026, a period that has ended, so no price is shown here.",
            },
          ],
        }),
      ),
    ).toEqual([]);
  });
  it("does nothing without a checkedOn date", () => {
    expect(
      expiredPeriodProblems(
        row({
          checkedOn: undefined,
          accommodation: [acc("Applies 24 May to 16 Aug 2026 only.")],
        }),
      ),
    ).toEqual([]);
  });
});

describe("Arabic summary of a ready row", () => {
  const ar = (
    summaryAr: unknown,
    summaryEn = "A language school in Dublin, 20 hours a week.",
  ) => summaryArProblems({ summaryEn, summaryAr });

  it("accepts an Arabic line with the same numbers, Latin names and Western digits", () => {
    expect(
      ar("مدرسة لغات في \u2068Dublin\u2069 بمعدل 20 ساعة أسبوعيًا."),
    ).toEqual([]);
  });
  it("fails a missing or empty summaryAr", () => {
    expect(ar(undefined).join(" ")).toMatch(/missing/);
    expect(ar("   ").join(" ")).toMatch(/missing/);
  });
  it("fails a Latin-only or mostly Latin 'translation'", () => {
    expect(
      ar("A language school in Dublin, 20 hours a week.").join(" "),
    ).toMatch(/not Arabic/);
    expect(ar("مدرسة Language School Dublin Ireland 20").join(" ")).toMatch(
      /not Arabic/,
    );
  });
  it("fails Arabic-Indic digits", () => {
    expect(ar("مدرسة لغات في دبلن بمعدل ٢٠ ساعة أسبوعيًا.").join(" ")).toMatch(
      /Western digits/,
    );
  });
  it("fails numbers that differ from the English line, in either direction", () => {
    expect(
      ar("مدرسة لغات في \u2068Dublin\u2069 بمعدل 18 ساعة أسبوعيًا.").join(" "),
    ).toMatch(/numbers/);
    expect(
      ar("مدرسة لغات في \u2068Dublin\u2069 بمعدل 20 و30 ساعة أسبوعيًا.").join(
        " ",
      ),
    ).toMatch(/numbers/);
    expect(
      ar("مدرسة لغات في \u2068Dublin\u2069 بمعدل عشرين ساعة أسبوعيًا.").join(
        " ",
      ),
    ).toMatch(/numbers/);
  });
  it("fails an English hyphenated phrase or a quoted English title inside Arabic", () => {
    const en =
      "A school whose page is headed 'Pre-sessional courses' for 20 students.";
    expect(
      ar(
        "مدرسة عنوان صفحتها \u2068Pre-sessional courses\u2069 لـ20 طالبًا.",
        en,
      ).join(" "),
    ).toMatch(/English phrase/);
    expect(
      ar(
        "مدرسة عنوان صفحتها '\u2068Our courses for applicants\u2069' لـ20 طالبًا.",
        en,
      ).join(" "),
    ).toMatch(/English phrase/);
    // A name or a numeric range stays fine.
    expect(
      ar(
        "مدرسة في \u2068277-281 Oxford Street\u2069 لـ20 طالبًا.",
        "A school at 277-281 Oxford Street for 20 students.",
      ),
    ).toEqual([]);
    expect(
      ar(
        "مدرسة لغات تقدّم دورات تؤدي إلى برنامج \u2068La Trobe English for further studies\u2069 لـ20 طالبًا في المدينة.",
        "La Trobe English for further studies, for 20 students.",
      ),
    ).toEqual([]);
  });
  it("fails a claim word the English line does not make", () => {
    const en = "A language school in Dublin, 20 hours a week.";
    const bad = [
      "مدرسة لغات رسمية في \u2068Dublin\u2069 بمعدل 20 ساعة أسبوعيًا.",
      "مدرسة لغات معتمدة في \u2068Dublin\u2069 بمعدل 20 ساعة أسبوعيًا.",
      "أفضل مدرسة لغات في \u2068Dublin\u2069 بمعدل 20 ساعة أسبوعيًا.",
      "مدرسة لغات رائدة في \u2068Dublin\u2069 بمعدل 20 ساعة أسبوعيًا.",
      "المدرسة الأولى في \u2068Dublin\u2069 بمعدل 20 ساعة أسبوعيًا.",
    ];
    for (const line of bad)
      expect(ar(line, en).join(" "), line).toMatch(/claim word/);
    // The same word is fine when the English line makes the claim.
    expect(
      ar(
        "مدرسة لغات معتمدة في \u2068Dublin\u2069 بمعدل 20 ساعة أسبوعيًا.",
        "An accredited language school in Dublin, 20 hours a week.",
      ),
    ).toEqual([]);
    // "first" in "first-visa applicants" is in the English line.
    expect(
      ar(
        "مقدّمو طلب التأشيرة الأولى في \u2068Dublin\u2069 بمعدل 20 ساعة أسبوعيًا.",
        "First-visa applicants in Dublin, 20 hours a week.",
      ),
    ).toEqual([]);
  });
  it("requires summaryArStatus on a ready row", () => {
    const ready = row({ summaryArStatus: undefined });
    expect(validateDataset([ready] as never[]).violations.join(" ")).toMatch(
      /summaryArStatus/,
    );
    const blank = row({ summaryArStatus: "  " });
    expect(validateDataset([blank] as never[]).violations.join(" ")).toMatch(
      /summaryArStatus/,
    );
  });
  it("is a dataset violation on a ready row only", () => {
    const ready = row({ summaryAr: undefined });
    expect(validateDataset([ready] as never[]).violations.join(" ")).toMatch(
      /summaryAr/,
    );
    const held = row({
      summaryAr: undefined,
      loadStatus: "needs-review",
      loadStatusReason: "held",
    });
    expect(validateDataset([held] as never[]).violations.join(" ")).not.toMatch(
      /summaryAr/,
    );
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

describe("fresh-review rules", () => {
  const claimRow = (over: Row) =>
    row({
      accreditations: [
        { body: "British Council", kind: "claim_unverified", ...over },
      ],
    });

  it("fails ranking wording in any exported string of a claim", () => {
    for (const text of [
      "Site says it was judged no. 1 in Central London",
      "School says it is the number 1 school",
      "School calls itself top-rated by students",
      "The school says it is the best in town",
    ]) {
      expect(
        codes(validateRow(claimRow({ registerShows: text })), "error"),
      ).toContain("ranking-claim");
    }
    expect(
      codes(
        validateRow(claimRow({ claimText: "judged no. 1 in London" })),
        "error",
      ),
    ).toContain("ranking-claim");
    expect(
      codes(
        validateRow(claimRow({ body: "Award-winning British Council" })),
        "error",
      ),
    ).toContain("ranking-claim");
  });

  it("fails a stray ranking boast kept in the importer view's original-text field", () => {
    expect(
      codes(
        validateRow(
          claimRow({
            registerShows: "Not checked.",
            registerShowsOriginal: "top marks",
          }),
        ),
        "error",
      ),
    ).toContain("ranking-claim");
  });

  it("fails a priced course whose text publishes a ladder it does not store", () => {
    const text =
      "Weekly price: 1-3 weeks £290; 4-11 weeks £275; 12+ weeks £260.";
    const flat = course({ priceCovers: text });
    expect(codes(validateRow(row({ courses: [flat] })), "error")).toContain(
      "ladder-not-structured",
    );
    const tiered = course({
      priceCovers: text,
      priceTiers: [
        { weeks: "1-3", priceMinor: 29000 },
        { weeks: "4-11", priceMinor: 27500 },
        { weeks: "12+", priceMinor: 26000 },
      ],
    });
    expect(
      codes(validateRow(row({ courses: [tiered] })), "error"),
    ).not.toContain("ladder-not-structured");
    const from = course({
      priceCovers: text,
      priceIsFrom: true,
      priceAmountMinor: 26000,
    });
    expect(codes(validateRow(row({ courses: [from] })), "error")).not.toContain(
      "ladder-not-structured",
    );
  });

  it("fails an enrolment fee that the course's own text states but the row stores as null", () => {
    const text = "Tuition per week. Registration fee £100 is separate.";
    expect(
      codes(
        validateRow(
          row({
            courses: [course({ priceCovers: text, enrolmentFeeMinor: null })],
          }),
        ),
        "error",
      ),
    ).toContain("enrolment-fee-in-text-not-stored");
    expect(
      codes(
        validateRow(
          row({
            courses: [course({ priceCovers: text, enrolmentFeeMinor: 10000 })],
          }),
        ),
        "error",
      ),
    ).not.toContain("enrolment-fee-in-text-not-stored");
    expect(
      codes(
        validateRow(
          row({
            courses: [
              course({
                priceCovers: "Tuition per week. No enrolment fee text.",
                enrolmentFeeMinor: null,
              }),
            ],
          }),
        ),
        "error",
      ),
    ).not.toContain("enrolment-fee-in-text-not-stored");
  });

  describe("importer-view accreditation evidence", () => {
    it("fails a registration with no register URL", () => {
      const r = row({
        accreditations: [
          {
            body: "CRICOS",
            kind: "registration",
            registrationNumber: "03030K",
            registerUrl: null,
            checkedOn: "2026-10-28",
          },
        ],
      });
      expect(codes(validateRow(r), "error")).toContain(
        "registration-without-register",
      );
    });
    it("fails a quality entry with no register URL or check date", () => {
      for (const over of [{ registerUrl: null }, { checkedOn: null }]) {
        const r = row({
          accreditations: [
            {
              body: "Eaquals",
              kind: "quality",
              registerUrl: "https://www.eaquals.org/members/",
              registerShows: "Listed",
              checkedOn: "2026-10-28",
              confidence: "VERIFIED",
              ...over,
            },
          ],
        });
        expect(codes(validateRow(r), "error")).toContain(
          "quality-without-evidence",
        );
      }
    });
    it("fails an official-sounding label on a claim in the importer view", () => {
      expect(
        codes(
          validateRow(
            claimRow({
              body: "State-recognised school",
              registerShows: "x",
            }),
          ),
          "error",
        ),
      ).toContain("claim-labelled-official");
    });
    it("accepts a register-backed quality entry and registration", () => {
      const r = row({
        accreditations: [
          {
            body: "Eaquals",
            kind: "quality",
            registerUrl: "https://www.eaquals.org/members/",
            registerShows: "Listed",
            checkedOn: "2026-10-28",
            confidence: "VERIFIED",
          },
          {
            body: "CRICOS",
            kind: "registration",
            registrationNumber: "03030K",
            registerUrl: "https://cricos.education.gov.au/x",
            checkedOn: "2026-10-28",
          },
        ],
      });
      const errs = codes(validateRow(r), "error");
      expect(errs).not.toContain("quality-without-evidence");
      expect(errs).not.toContain("registration-without-register");
    });
  });

  describe("a price that varies by season is a from price", () => {
    const errs = (r: Row) => codes(validateRow(r), "error");
    const withText = (priceCovers: string, over: Row = {}) =>
      row({ courses: [course({ priceCovers, ...over })] });

    it("fails an exact low-season price whose text prints a higher high-season figure", () => {
      expect(
        errs(
          withText(
            "Weekly price (low season; EUR 340 per week if the start date is in high season, 1 June to 31 August).",
            { priceAmountMinor: 29000 },
          ),
        ),
      ).toContain("seasonal-price-not-from");
      expect(
        errs(
          withText(
            "Per person per week (high season, 28 June to 27 August 2027: EUR 240 per week).",
            { priceAmountMinor: 19000 },
          ),
        ),
      ).toContain("seasonal-price-not-from");
    });
    it("accepts the same text when the price is marked from", () => {
      expect(
        errs(
          withText("High season: EUR 340 per week.", {
            priceAmountMinor: 29000,
            priceIsFrom: true,
          }),
        ),
      ).not.toContain("seasonal-price-not-from");
    });
    it("accepts a high-season figure equal to the price, and a supplement smaller than it", () => {
      expect(
        errs(
          withText("High season: EUR 155 per week.", {
            priceAmountMinor: 15500,
          }),
        ),
      ).not.toContain("seasonal-price-not-from");
      expect(
        errs(
          withText(
            "High Season Supplement of EUR 50 per week from 22/06/2026.",
            {
              priceAmountMinor: 23400,
            },
          ),
        ),
      ).not.toContain("seasonal-price-not-from");
    });
    it("also asks a seasonal price to carry priceVariesBySeason", () => {
      const text = "High season: EUR 340 per week.";
      expect(
        errs(withText(text, { priceAmountMinor: 29000, priceIsFrom: true })),
      ).toContain("seasonal-price-not-flagged");
      expect(
        errs(
          withText(text, {
            priceAmountMinor: 29000,
            priceIsFrom: true,
            priceVariesBySeason: true,
          }),
        ),
      ).not.toContain("seasonal-price-not-flagged");
      expect(
        errs(
          withText("High season: EUR 155 per week.", {
            priceAmountMinor: 15500,
          }),
        ),
      ).not.toContain("seasonal-price-not-flagged");
    });
    it("asks for the flag on wordings the figure-after-symbol rule misses", () => {
      const flagged = (text: string) =>
        errs(withText(text, { priceAmountMinor: 19000, priceIsFrom: true }));
      const cases = [
        "Per week; the low-season price is stored.",
        "High season 22 Jun to 2 Aug: 210/230/256/276 per week.",
        "EUR 310 per week (high season, 5 Jun to 26 Sep).",
        "Summer rate EUR 340 per week from 1 Jun.",
        "Winter supplement NZD 35/week 1 May to 31 Aug 2027.",
        "Summer Host Family Supplement EUR 50/week 31 May to 30 Aug.",
        "Christmas supplement NZD 90/week.",
        "A 10% surcharge applies to accommodation bookings made in 2027.",
      ];
      for (const text of cases) {
        expect(flagged(text), text).toContain("seasonal-price-not-flagged");
        expect(
          errs(
            withText(text, {
              priceAmountMinor: 19000,
              priceIsFrom: true,
              priceVariesBySeason: true,
            }),
          ),
          text,
        ).not.toContain("seasonal-price-not-flagged");
      }
      expect(flagged("Per week, single room, half board.")).not.toContain(
        "seasonal-price-not-flagged",
      );
      expect(
        flagged("Low season runs 1 Oct to 10 May; one price all year."),
      ).not.toContain("seasonal-price-not-flagged");
    });
    it("reads peak wording the same way as high season", () => {
      expect(
        errs(
          withText(
            "Standard rate NZD 455 per week; peak rate NZD 495 per week from 5 Jan to 26 Mar.",
            { priceAmountMinor: 45500 },
          ),
        ),
      ).toContain("seasonal-price-not-from");
      expect(
        errs(
          withText(
            "1 Oct to 10 May; EUR 350 a week in the summer peak (10 May to 28 Aug 2027).",
            { priceAmountMinor: 29400 },
          ),
        ),
      ).toContain("seasonal-price-not-from");
      expect(
        errs(
          withText("Peak rate NZD 495 per week.", {
            priceAmountMinor: 45500,
            priceIsFrom: true,
          }),
        ),
      ).not.toContain("seasonal-price-not-from");
    });
    it("applies to accommodation too", () => {
      const stay = (over: Row) =>
        row({
          accommodation: [
            {
              name: "Residence, twin",
              accommodationType: "student_residence",
              priceAmountMinor: 19900,
              currency: "EUR",
              priceUnit: "per_week",
              priceIsFrom: false,
              priceCovers: "High season rate EUR 289 per week.",
              feeYear: 2026,
              sourceUrl: SRC,
              checkedOn: "2026-10-28",
              confidence: "VERIFIED",
              ...over,
            },
          ],
        });
      expect(errs(stay({}))).toContain("seasonal-price-not-from");
      expect(errs(stay({ priceIsFrom: true }))).not.toContain(
        "seasonal-price-not-from",
      );
    });
  });

  describe("accommodation fee year", () => {
    const stay = (over: Row = {}): Row => ({
      name: "Homestay",
      accommodationType: "homestay",
      priceAmountMinor: 40000,
      currency: "EUR",
      priceUnit: "per_week",
      priceIsFrom: false,
      sourceUrl: SRC,
      checkedOn: "2026-10-28",
      confidence: "VERIFIED",
      ...over,
    });
    const errs = (r: Row) => codes(validateRow(r), "error");

    it("fails a priced accommodation item with no fee year on a row whose courses have one", () => {
      expect(errs(row({ accommodation: [stay()] }))).toContain(
        "accommodation-fee-year-missing",
      );
    });
    it("accepts one whose fee year equals the courses' fee year", () => {
      const e = errs(row({ accommodation: [stay({ feeYear: 2026 })] }));
      expect(e).not.toContain("accommodation-fee-year-missing");
      expect(e).not.toContain("accommodation-fee-year-mismatch");
    });
    it("fails a 2026 accommodation price beside 2027 courses (the ILSC case)", () => {
      const r = row({
        courses: [course({ feeYear: 2027 })],
        accommodation: [stay({ feeYear: 2026 })],
      });
      expect(errs(r)).toContain("accommodation-fee-year-mismatch");
      expect(
        validateRow(r).find((i) => i.code === "accommodation-fee-year-mismatch")
          ?.message,
      ).toMatch(/2026.*2027/);
    });
    it("accepts a year that matches any of several course years", () => {
      const r = row({
        courses: [course({ feeYear: 2026 }), course({ feeYear: 2027 })],
        accommodation: [stay({ feeYear: 2027 })],
      });
      expect(errs(r)).not.toContain("accommodation-fee-year-mismatch");
    });
    it("ignores an item with no price, and a row with no priced course year", () => {
      expect(
        errs(row({ accommodation: [stay({ priceAmountMinor: null })] })),
      ).not.toContain("accommodation-fee-year-missing");
      expect(
        errs(
          row({
            courses: [course({ priceAmountMinor: null, feeYear: null })],
            accommodation: [stay()],
          }),
        ),
      ).not.toContain("accommodation-fee-year-missing");
    });
  });

  describe("fee year and dates", () => {
    it("fails a priced course with no fee year", () => {
      expect(
        codes(
          validateRow(row({ courses: [course({ feeYear: null })] })),
          "error",
        ),
      ).toContain("fee-year-missing");
      expect(
        codes(
          validateRow(
            row({
              courses: [course({ feeYear: undefined, priceAmountMinor: null })],
            }),
          ),
          "error",
        ),
      ).not.toContain("fee-year-missing");
    });
    it("fails a newer fee year with no fee year", () => {
      const r = row({
        courses: [course({ feeYear: null, newerFeeYear: 2027 })],
      });
      expect(codes(validateRow(r), "error")).toContain(
        "newer-fee-year-without-fee-year",
      );
    });
    it("fails a fee year written as a string", () => {
      expect(
        codes(
          validateRow(row({ courses: [course({ feeYear: "2026" })] })),
          "error",
        ),
      ).toContain("schema");
    });
    it("fails a check date in the future, on the row, a course or an accreditation", () => {
      expect(
        codes(validateRow(row({ checkedOn: "2999-01-01" })), "error"),
      ).toContain("checked-on-future");
      expect(
        codes(
          validateRow(row({ courses: [course({ checkedOn: "2999-01-01" })] })),
          "error",
        ),
      ).toContain("checked-on-future");
      expect(
        codes(
          validateRow(
            row({
              accreditationEntries: [accred({ checkedOn: "2999-01-01" })],
            }),
          ),
          "error",
        ),
      ).toContain("checked-on-future");
    });
  });

  describe("denylist", () => {
    it.each([
      ["a name", { name: "ELS Language Centers Toronto", slug: "toronto-1" }],
      ["a slug substring", { slug: "study-at-embassy-london" }],
      ["an els slug segment", { slug: "toronto-els-centre" }],
      ["a host label", { websiteUrl: "https://toronto.els.example.org/" }],
      ["a source URL host", { sourceUrls: ["https://www.bellerbys.com/fees"] }],
    ])("blocks %s", (_label, over) => {
      expect(blockedReason(row(over))).toBeTruthy();
    });
    it("does not block look-alikes", () => {
      expect(
        blockedReason(
          row({ name: "Excels Academy", websiteUrl: "https://excels.ie/" }),
        ),
      ).toBeNull();
    });
  });

  describe("price sanity", () => {
    it("fails a zero price", () => {
      expect(
        codes(
          validateRow(row({ courses: [course({ priceAmountMinor: 0 })] })),
          "error",
        ),
      ).toContain("price-zero");
    });
    it("fails implausibly small whole-course, nightly and accommodation prices", () => {
      expect(
        codes(
          validateRow(
            row({
              courses: [
                course({ priceUnit: "per_course", priceAmountMinor: 900 }),
              ],
            }),
          ),
          "error",
        ),
      ).toContain("price-looks-like-major-units");
      const acc = (over: Row) =>
        row({
          accommodation: [
            {
              name: "Homestay",
              accommodationType: "homestay",
              priceAmountMinor: 250,
              currency: "EUR",
              priceUnit: "per_week",
              priceIsFrom: false,
              sourceUrl: SRC,
              checkedOn: "2026-10-28",
              confidence: "VERIFIED",
              ...over,
            },
          ],
        });
      expect(codes(validateRow(acc({})), "error")).toContain(
        "price-looks-like-major-units",
      );
      expect(
        codes(
          validateRow(acc({ priceUnit: "per_night", priceAmountMinor: 90 })),
          "error",
        ),
      ).toContain("price-looks-like-major-units");
      expect(
        codes(validateRow(acc({ priceAmountMinor: 25000 })), "error"),
      ).not.toContain("price-looks-like-major-units");
    });
  });
});

describe("feeYearUnstated: a re-read page that prints no fee year", () => {
  const daysAgo = (n: number): string =>
    new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const unstated = (over: Row = {}) =>
    course({
      feeYear: undefined,
      feeYearUnstated: true,
      feeYearUnstatedReason:
        "The full page and linked sheets re-read today: one price line, no year, season, date range, second table or tab; only the footer copyright year.",
      feeYearUnstatedCheckedOn: daysAgo(1),
      ...over,
    });
  const errs = (c: Row) => codes(validateRow(row({ courses: [c] })), "error");

  it("accepts a priced course with the flag, a reason and a recent re-read", () => {
    expect(errs(unstated())).toEqual([]);
  });

  it("still fails a priced course with no fee year and no flag", () => {
    expect(errs(course({ feeYear: undefined }))).toContain("fee-year-missing");
  });

  it("rejects the flag without a reason", () => {
    for (const reason of [undefined, null, "", "   "]) {
      expect(errs(unstated({ feeYearUnstatedReason: reason }))).toContain(
        "fee-year-unstated-without-reason",
      );
    }
  });

  it("rejects the flag beside a newer fee year", () => {
    expect(errs(unstated({ newerFeeYear: 2027 }))).toContain(
      "fee-year-unstated-with-newer-year",
    );
  });

  it("rejects the flag beside a stated fee year (the two contradict)", () => {
    expect(errs(unstated({ feeYear: 2026 }))).toContain(
      "fee-year-unstated-with-fee-year",
    );
  });

  it("rejects a re-read older than 60 days, a missing date and a future date", () => {
    expect(errs(unstated({ feeYearUnstatedCheckedOn: daysAgo(61) }))).toContain(
      "fee-year-unstated-stale",
    );
    expect(
      errs(unstated({ feeYearUnstatedCheckedOn: daysAgo(60) })),
    ).not.toContain("fee-year-unstated-stale");
    expect(errs(unstated({ feeYearUnstatedCheckedOn: undefined }))).toContain(
      "fee-year-unstated-stale",
    );
    expect(
      errs(unstated({ feeYearUnstatedCheckedOn: "2999-01-01" })),
    ).toContain("fee-year-unstated-stale");
  });

  it("does not take a non-boolean flag as the flag", () => {
    const e = errs(unstated({ feeYearUnstated: "yes" }));
    expect(e).toContain("schema");
    expect(e).toContain("fee-year-missing");
  });

  it("cannot make an otherwise broken row ready", () => {
    const rows = [
      row({
        courses: [unstated({ feeYearUnstatedCheckedOn: daysAgo(90) })],
      }),
    ];
    expect(validateDataset(rows as never[]).violations.join("\n")).toMatch(
      /fee-year-unstated-stale/,
    );
  });
});

describe("delta-review rules", () => {
  const claimRow = (over: Row) =>
    row({
      accreditations: [
        { body: "British Council", kind: "claim_unverified", ...over },
      ],
    });
  const errs = (r: Row) => codes(validateRow(r), "error");

  it.each([
    "School says it is the top school in town",
    "School says it is the largest in Ireland",
    "School says it was the first to be accredited",
    "School says it is the only accredited centre",
    "School says it is a leading school",
    "School says it is the best school",
  ])("fails bare ranking wording on a claim: %s", (text) => {
    expect(errs(claimRow({ registerShows: text }))).toContain("ranking-claim");
  });

  it("fails ranking wording in the summary, but not 'only' used as a plain adverb", () => {
    expect(
      errs(row({ summaryEn: "The largest English school in Dublin." })),
    ).toContain("ranking-claim");
    expect(
      errs(row({ summaryEn: "The only school with a campus in Cork." })),
    ).toContain("ranking-claim");
    expect(
      errs(
        row({
          summaryEn: "The page says only Level 3 and higher is offered.",
        }),
      ),
    ).not.toContain("ranking-claim");
  });

  it("blocks E.L.S. and E L S names", () => {
    for (const name of ["E.L.S. Language Centers", "E L S Boston"]) {
      expect(blockedReason(row({ name, slug: "a-school-1" }))).toBeTruthy();
    }
  });

  it("requires an enrolment fee stated as applying to all enrolments on every priced course", () => {
    const text = "Tuition per week. Enrolment fee (all enrolments): GBP 85.";
    const withFee = course({ priceCovers: text, enrolmentFeeMinor: 8500 });
    const without = course({
      priceCovers: "Tuition.",
      enrolmentFeeMinor: null,
    });
    expect(errs(row({ courses: [withFee, without] }))).toContain(
      "enrolment-fee-not-on-all-courses",
    );
    expect(
      errs(
        row({
          courses: [
            withFee,
            course({ priceCovers: "Tuition.", enrolmentFeeMinor: 8500 }),
          ],
        }),
      ),
    ).not.toContain("enrolment-fee-not-on-all-courses");
    expect(
      errs(row({ courses: [course({ enrolmentFeeMinor: null }), without] })),
    ).not.toContain("enrolment-fee-not-on-all-courses");
  });

  it("fails cumulative totals by length stored as one exact weekly price", () => {
    const text =
      "EUR 205 for 1 week, 410 for 2, 615 for 3, 820 for 4, 995 for 5.";
    expect(errs(row({ courses: [course({ priceCovers: text })] }))).toContain(
      "ladder-not-structured",
    );
  });

  it("counts a week range once however it is written", () => {
    const text =
      "NZD 460/week for 1-12 weeks. Price printed for 1 to 12 weeks; the NZD 460 is the base.";
    expect(
      errs(row({ courses: [course({ priceCovers: text })] })),
    ).not.toContain("ladder-not-structured");
  });

  it("reads 'costs' and 'charge' as well as 'fee' for the enrolment fee", () => {
    for (const text of [
      "Tuition. Registration costs GBP 100 once.",
      "Tuition. An enrolment charge of EUR 70 applies.",
    ]) {
      expect(
        errs(
          row({
            courses: [course({ priceCovers: text, enrolmentFeeMinor: null })],
          }),
        ),
      ).toContain("enrolment-fee-in-text-not-stored");
    }
  });

  it("fails a fee year more than one year after the check date", () => {
    expect(errs(row({ courses: [course({ feeYear: 2028 })] }))).toContain(
      "fee-year-future",
    );
    expect(errs(row({ courses: [course({ feeYear: 2027 })] }))).not.toContain(
      "fee-year-future",
    );
  });

  it("rejects a search-engine results page as a source", () => {
    const bad = "https://www.google.com/search?q=example+school+fees";
    expect(errs(row({ sourceUrls: [SRC, bad] }))).toContain(
      "source-is-search-page",
    );
    expect(errs(row({ courses: [course({ sourceUrl: bad })] }))).toContain(
      "source-is-search-page",
    );
    expect(errs(row())).not.toContain("source-is-search-page");
  });
});

describe("third delta pass", () => {
  const daysAgo = (n: number): string =>
    new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const unstated = (over: Row = {}) =>
    course({
      feeYear: undefined,
      feeYearUnstated: true,
      feeYearUnstatedReason:
        "Re-read today (full page and linked sheets re-read): one price line, no year, season or date; only a footer copyright.",
      feeYearUnstatedCheckedOn: daysAgo(1),
      ...over,
    });
  const errs = (r: Row) => codes(validateRow(r), "error");
  const oneCourse = (c: Row) => errs(row({ courses: [c] }));

  describe("feeYearUnstated hardening", () => {
    it("accepts a clean flagged course", () => {
      expect(oneCourse(unstated())).toEqual([]);
    });
    it("rejects the flag when the course's own text contains a year", () => {
      expect(
        oneCourse(unstated({ priceCovers: "Weekly fee, list of 2026." })),
      ).toContain("fee-year-unstated-with-year-in-text");
      expect(oneCourse(unstated({ priceNote: "Valid to 2027-01" }))).toContain(
        "fee-year-unstated-with-year-in-text",
      );
    });
    it("requires the literal re-read phrase in the reason", () => {
      expect(
        oneCourse(
          unstated({ feeYearUnstatedReason: "Looked at the page, no year." }),
        ),
      ).toContain("fee-year-unstated-reason-malformed");
    });
    it("rejects a reason that admits something was not read", () => {
      expect(
        oneCourse(
          unstated({
            feeYearUnstatedReason:
              "Full page and linked sheets re-read; the offers page was not read.",
          }),
        ),
      ).toContain("fee-year-unstated-reason-malformed");
    });
    it("allows at most one priced course (one price table) on a flagged row", () => {
      const r = row({
        courses: [unstated(), unstated({ title: "Second course" })],
      });
      expect(errs(r)).toContain("fee-year-unstated-multiple-tables");
      expect(errs(row({ courses: [unstated()] }))).not.toContain(
        "fee-year-unstated-multiple-tables",
      );
    });
  });

  describe("ranking scan", () => {
    it("fails 'most popular' and 'best value' on a claim and in a course title", () => {
      for (const t of [
        "The most popular school in town",
        "Best value in Dublin",
      ]) {
        expect(
          errs(
            row({
              accreditations: [
                { body: "X", kind: "claim_unverified", registerShows: t },
              ],
            }),
          ),
        ).toContain("ranking-claim");
      }
      expect(
        oneCourse(course({ title: "Best value General English" })),
      ).toContain("ranking-claim");
      expect(
        oneCourse(course({ title: "Cambridge First Certificate" })),
      ).not.toContain("ranking-claim");
    });
  });

  describe("price ladders and fees in text", () => {
    it("fails a single-week ladder ('1 week EUR 200, 5 weeks EUR 995')", () => {
      expect(
        oneCourse(
          course({ priceCovers: "Prices: 1 week EUR 200, 5 weeks EUR 995." }),
        ),
      ).toContain("ladder-not-structured");
    });
    it("does not read totals by length as a ladder when the stored price is itself a total for one length", () => {
      expect(
        oneCourse(
          course({
            priceUnit: "per_course",
            minWeeks: 4,
            priceAmountMinor: 202500,
            priceCovers: "4 weeks CAD 2,025; 5 weeks CAD 2,125.",
          }),
        ),
      ).not.toContain("ladder-not-structured");
    });
    it("reads 'one-off registration of GBP 100' as an enrolment fee", () => {
      expect(
        oneCourse(
          course({
            priceCovers: "Tuition. One-off registration of GBP 100.",
            enrolmentFeeMinor: null,
          }),
        ),
      ).toContain("enrolment-fee-in-text-not-stored");
    });
  });

  describe("old check dates", () => {
    it("fails a row, course or accommodation checked more than 18 months ago", () => {
      const old = daysAgo(560);
      expect(errs(row({ checkedOn: old }))).toContain("checked-on-old");
      expect(oneCourse(course({ checkedOn: old }))).toContain("checked-on-old");
      expect(errs(row({ checkedOn: daysAgo(500) }))).not.toContain(
        "checked-on-old",
      );
    });
  });
});

describe("fourth review", () => {
  const daysAgo = (n: number): string =>
    new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const today = daysAgo(0);
  const unstated = (over: Row = {}) =>
    course({
      feeYear: undefined,
      feeYearUnstated: true,
      feeYearUnstatedReason: `The full page and linked sheets re-read today, ${today}: one price line, no year, season or date; the footer copyright '© 2026' is not a fee year.`,
      feeYearUnstatedCheckedOn: today,
      ...over,
    });
  const errs = (r: Row) => codes(validateRow(r), "error");
  const oneCourse = (c: Row) => errs(row({ courses: [c] }));

  describe("feeYearUnstated reason gate", () => {
    it("accepts a clean reason that names the re-read date and the footer copyright", () => {
      expect(oneCourse(unstated())).toEqual([]);
    });
    it.each([
      "skipped",
      "unread",
      "did not open",
      "not opened",
      "unable to load",
      "unchecked",
    ])("rejects a reason that admits something was %s", (word) => {
      expect(
        oneCourse(
          unstated({
            feeYearUnstatedReason: `The full page and linked sheets re-read; the handbook was ${word}.`,
          }),
        ),
      ).toContain("fee-year-unstated-reason-malformed");
    });
    it("rejects a reason that itself contains a year other than the footer copyright and the re-read date", () => {
      expect(
        oneCourse(
          unstated({
            feeYearUnstatedReason:
              "The full page and linked sheets re-read; the offers list says 2027 starts.",
          }),
        ),
      ).toContain("fee-year-unstated-reason-malformed");
    });
    it.each([
      "Seasonal supplement applies",
      "Effective from March",
      "Valid until further notice",
      "Prices may vary",
      "Price by region",
    ])("rejects the flag when the price text says: %s", (text) => {
      expect(oneCourse(unstated({ priceNote: text }))).toContain(
        "fee-year-unstated-with-qualifier-in-text",
      );
    });
  });

  describe("more boast words", () => {
    it.each([
      "premium",
      "elite",
      "unrivalled",
      "number-one choice",
      "number one choice",
      "top-notch",
      "finest",
      "famous",
    ])("fails %s in a summary, a claim and a course title", (word) => {
      expect(errs(row({ summaryEn: `A ${word} school in Dublin.` }))).toContain(
        "ranking-claim",
      );
      expect(
        errs(
          row({
            accreditations: [
              {
                body: "X",
                kind: "claim_unverified",
                registerShows: `A ${word} school`,
              },
            ],
          }),
        ),
      ).toContain("ranking-claim");
      expect(oneCourse(course({ title: `${word} General English` }))).toContain(
        "ranking-claim",
      );
    });
  });

  describe("enrolment fee phrasing", () => {
    it.each([
      "Tuition. Registration: 100 EUR once.",
      "Tuition. A sign-up fee of EUR 100 applies.",
      "Tuition. Sign up fee: GBP 90.",
      "Tuition. A one-time application fee of CAD 200 applies.",
    ])("reads %s as an enrolment fee", (text) => {
      expect(
        oneCourse(course({ priceCovers: text, enrolmentFeeMinor: null })),
      ).toContain("enrolment-fee-in-text-not-stored");
    });
  });

  describe("a processing fee printed for another year is not read as the enrolment fee", () => {
    // "processing fee" is deliberately not a fee noun: UTS prints A$300 only under "Non-tuition fees in 2026"
    // beside a 2027 course, so the course leaves it unstored and says why in its text.
    it("leaves the UTS-style note alone", () => {
      expect(
        codes(
          validateRow(
            row({
              courses: [
                course({
                  priceCovers:
                    "The page lists a one-time international student processing fee of A$300 only under 'Non-tuition fees in 2026', so it is not stored for 2027.",
                  enrolmentFeeMinor: null,
                }),
              ],
            }),
          ),
          "error",
        ),
      ).not.toContain("enrolment-fee-in-text-not-stored");
    });
  });

  describe("a fee for a student category is not the enrolment fee", () => {
    it("does not read 'a CAD 100 admission fee for a student category' as the standard fee", () => {
      expect(
        codes(
          validateRow(
            row({
              courses: [
                course({
                  priceCovers:
                    "A second table shows a 10% discounted fee and a CAD 100 admission fee for a student category whose conditions were not captured.",
                  enrolmentFeeMinor: null,
                }),
              ],
            }),
          ),
          "error",
        ),
      ).not.toContain("enrolment-fee-in-text-not-stored");
    });
  });

  describe("old check dates", () => {
    it("fails an accreditation or accreditation entry checked more than 18 months ago", () => {
      const old = daysAgo(560);
      expect(
        errs(row({ accreditationEntries: [accred({ checkedOn: old })] })),
      ).toContain("checked-on-old");
      expect(
        errs(
          row({
            accreditations: [
              {
                body: "Eaquals",
                kind: "quality",
                registerUrl: "https://www.eaquals.org/x",
                checkedOn: old,
              },
            ],
          }),
        ),
      ).toContain("checked-on-old");
    });
  });
});

describe("About story of a ready row", () => {
  const story = (over: Row = {}): Row =>
    row({
      descriptionEn: "A language school in Dublin, 20 hours a week.",
      descriptionAr: "مدرسة لغات في ⁨Dublin⁩ بمعدل 20 ساعة أسبوعيًا.",
      descriptionArStatus: "awaiting native read",
      descriptionCheckedOn: "2026-11-24",
      descriptionSourceUrls: ["https://www.example-school.ie/about-us/"],
      ...over,
    });
  const TODAY = "2026-12-01";
  const problems = (over: Row = {}) =>
    descriptionProblems(story(over), TODAY).join(" | ");

  it("accepts a complete story, and a row with none", () => {
    expect(descriptionProblems(story(), TODAY)).toEqual([]);
    expect(descriptionProblems(row(), TODAY)).toEqual([]);
    expect(validateDataset([story()] as never[]).violations).toEqual([]);
  });

  it("fails a number the Arabic drops or adds", () => {
    expect(
      problems({
        descriptionAr: "مدرسة لغات في ⁨Dublin⁩ أسبوعيًا.",
      }),
    ).toMatch(/descriptionAr numbers/);
  });

  it("fails Latin letters outside the isolates, and unbalanced isolates", () => {
    expect(
      problems({
        descriptionAr: "مدرسة لغات في Dublin بمعدل 20 ساعة أسبوعيًا.",
      }),
    ).toMatch(/Latin letters outside/);
    expect(
      problems({
        descriptionAr:
          "مدرسة لغات في ⁨Dublin بمعدل 20 ساعة أسبوعيًا ومعها كلمات كثيرة.",
      }),
    ).toMatch(/unbalanced isolates/);
    expect(
      problems({
        descriptionAr:
          "مدرسة لغات في Dublin⁩ بمعدل 20 ساعة أسبوعيًا ومعها كلمات كثيرة.",
      }),
    ).toMatch(/unbalanced isolates/);
  });

  it("fails a source address that is not on the school's own site, or not https", () => {
    expect(
      problems({ descriptionSourceUrls: ["https://other-site.com/about"] }),
    ).toMatch(/not on the school's own site/);
    expect(
      problems({ descriptionSourceUrls: ["http://www.example-school.ie/a"] }),
    ).toMatch(/not an https address/);
    // www. is ignored in both directions.
    expect(
      problems({ descriptionSourceUrls: ["https://example-school.ie/a"] }),
    ).toBe("");
  });

  it("fails a date in the future, or one that is not a real ISO date", () => {
    expect(problems({ descriptionCheckedOn: "2026-12-02" })).toMatch(/future/);
    expect(problems({ descriptionCheckedOn: "2026-02-30" })).toMatch(
      /not an ISO date/,
    );
    expect(problems({ descriptionCheckedOn: "24/11/2026" })).toMatch(
      /not an ISO date/,
    );
    expect(problems({ descriptionCheckedOn: TODAY })).toBe("");
  });

  it("fails a partial set: all five fields come together", () => {
    for (const key of [
      "descriptionEn",
      "descriptionAr",
      "descriptionArStatus",
      "descriptionCheckedOn",
      "descriptionSourceUrls",
    ])
      expect(problems({ [key]: undefined }), key).toMatch(
        new RegExp(`all five.*${key}`),
      );
    expect(problems({ descriptionSourceUrls: [] })).toMatch(
      /descriptionSourceUrls/,
    );
  });

  it("fails a missing or blank descriptionArStatus", () => {
    expect(problems({ descriptionArStatus: undefined })).toMatch(
      /descriptionArStatus/,
    );
    expect(problems({ descriptionArStatus: "  " })).toMatch(
      /descriptionArStatus/,
    );
  });

  it("is a dataset violation on a ready row, and a claim word needs the English to make it", () => {
    const bad = story({ descriptionCheckedOn: "2999-01-01" });
    expect(validateDataset([bad] as never[]).violations.join(" ")).toMatch(
      /descriptionCheckedOn/,
    );
    expect(
      problems({
        descriptionAr: "مدرسة لغات رسمية في ⁨Dublin⁩ بمعدل 20 ساعة أسبوعيًا.",
      }),
    ).toMatch(/claim word/);
  });

  it("reads descriptionEn for editor words", () => {
    expect(
      editorWordProblems(
        story({ descriptionEn: "A school; the dataset was extracted." }),
      ).join(" "),
    ).toMatch(/descriptionEn uses editor word/);
  });
});

describe("arabicLineProblems", () => {
  it("names the field it checks, and summaryArProblems is the same check on summaryAr", () => {
    expect(arabicLineProblems("", "x", "descriptionAr")).toEqual([
      "descriptionAr is missing or empty",
    ]);
    expect(summaryArProblems({ summaryAr: "", summaryEn: "x" })).toEqual([
      "summaryAr is missing or empty",
    ]);
  });
});

describe("About story: stricter checks", () => {
  const story = (over: Row = {}): Row =>
    row({
      descriptionEn: "A language school in Dublin, 20 hours a week.",
      descriptionAr: "مدرسة لغات في ⁨Dublin⁩ بمعدل 20 ساعة أسبوعيًا.",
      descriptionArStatus: "awaiting native read",
      descriptionCheckedOn: "2026-11-24",
      descriptionSourceUrls: ["https://www.example-school.ie/about-us/"],
      ...over,
    });
  const TODAY = "2026-12-01";
  const problems = (over: Row = {}) =>
    descriptionProblems(story(over), TODAY).join(" | ");

  describe("numbers are whole tokens, compared as a multiset", () => {
    const ar = (arText: string, en: string) =>
      arabicLineProblems(arText, en, "descriptionAr").join(" | ");

    it("fails '2.5' against '5 and 2', and '1,200' against '200 and 1'", () => {
      expect(ar("مدة 5 و2 أسبوعًا.", "A course of 2.5 weeks.")).toMatch(
        /numbers \(2 5\) differ.*\(2\.5\)/,
      );
      expect(ar("رسوم 200 و1.", "A fee of 1,200.")).toMatch(
        /numbers \(1 200\) differ.*\(1,200\)/,
      );
    });
    it("accepts the same decimals and thousands, and Arabic-Indic digits are mapped", () => {
      expect(
        ar("مدة 2.5 أسبوعًا و1,200.", "A course of 2.5 weeks, 1,200."),
      ).toBe("");
      expect(ar("مدة ٢٠ أسبوعًا.", "A course of 20 weeks.")).not.toMatch(
        /differ from/,
      );
    });
    it("rejects the Arabic decimal and thousands signs", () => {
      expect(ar("مدة 2٫5 أسبوعًا.", "A course of 2.5 weeks.")).toMatch(
        /decimal or thousands sign/,
      );
      expect(ar("رسوم 1٬200.", "A fee of 1,200.")).toMatch(
        /decimal or thousands sign/,
      );
    });
    it("leaves order to the native read: swapped numbers still compare equal", () => {
      expect(
        ar("مدة 20 أسبوعًا و6 ساعات.", "6 weeks and 20 hours."),
      ).not.toMatch(/numbers/);
    });
    it("keeps the summaryAr messages", () => {
      expect(
        summaryArProblems({
          summaryEn: "Open 20 hours.",
          summaryAr: "مفتوح 18 ساعة.",
        }).join(" "),
      ).toMatch(/summaryAr numbers \(18\) differ from the English text \(20\)/);
    });
  });

  describe("hyphen rule on descriptionAr", () => {
    const withName = (name: string) =>
      problems({
        descriptionAr: `مدرسة لغات في ⁨${name}⁩ بمعدل 20 ساعة أسبوعيًا.`,
      });
    it("catches a hyphen, a non-breaking hyphen and dashes between Latin letters inside an isolate", () => {
      for (const dash of ["-", "‑", "–", "—"])
        expect(withName(`Wi${dash}Fi`), JSON.stringify(dash)).toMatch(/hyphen/);
    });
    it("leaves a name with no hyphen, and a numeric range, alone", () => {
      expect(withName("Dublin City")).toBe("");
      expect(
        problems({
          descriptionEn:
            "A language school at 277-281 Oxford Street, 20 hours a week.",
          descriptionAr:
            "مدرسة لغات في \u2068277-281 Oxford Street\u2069 بمعدل 20 ساعة أسبوعيًا.",
        }),
      ).toBe("");
    });
  });

  describe("bidi controls and Latin letters", () => {
    it("rejects bidi controls other than balanced U+2068/2069 isolates", () => {
      for (const ch of ["‪", "‫", "‬", "‭", "‮", "⁦", "⁧"])
        expect(
          problems({
            descriptionAr: `مدرسة لغات ${ch} في ⁨Dublin⁩ بمعدل 20 ساعة أسبوعيًا.`,
          }),
          JSON.stringify(ch),
        ).toMatch(/bidi control/);
    });
    it("rejects any Latin-script letter outside the isolates, accented ones included", () => {
      expect(
        problems({
          descriptionAr: "مدرسة لغات في Café بمعدل 20 ساعة أسبوعيًا.",
        }),
      ).toMatch(/Latin letters outside/);
    });
  });

  describe("descriptionArStatus", () => {
    it("accepts the ARABIC_REVIEW values and refuses anything else", () => {
      for (const ok of [
        "awaiting native read",
        "machine-drafted, needs native read",
        "OK",
        "edited",
      ])
        expect(problems({ descriptionArStatus: ok }), ok).toBe("");
      expect(problems({ descriptionArStatus: "reviewed" })).toMatch(
        /not one of/,
      );
      expect(problems({ descriptionArStatus: "ok" })).toMatch(/not one of/);
    });
  });

  describe("descriptionCheckedOn", () => {
    it("has a floor, and today (the UTC date) is allowed", () => {
      expect(problems({ descriptionCheckedOn: "2025-12-31" })).toMatch(
        /before 2026-01-01/,
      );
      expect(problems({ descriptionCheckedOn: "2026-01-01" })).toBe("");
      expect(problems({ descriptionCheckedOn: TODAY })).toBe("");
    });
  });

  describe("source addresses", () => {
    it("treats www. as the same host in either direction", () => {
      expect(
        problems({
          websiteUrl: "https://example-school.ie/",
          descriptionSourceUrls: ["https://www.example-school.ie/about"],
        }),
      ).toBe("");
      expect(
        problems({
          websiteUrl: "https://www.example-school.ie/",
          descriptionSourceUrls: ["https://example-school.ie/about"],
        }),
      ).toBe("");
    });
    it("rejects a subdomain, a user name, a password and a port", () => {
      expect(
        problems({
          descriptionSourceUrls: ["https://apply.example-school.ie/about"],
        }),
      ).toMatch(/not on the school's own site/);
      for (const u of [
        "https://user@www.example-school.ie/about",
        "https://user:pw@www.example-school.ie/about",
        "https://www.example-school.ie:8443/about",
      ])
        expect(problems({ descriptionSourceUrls: [u] }), u).toMatch(
          /user name, password or port/,
        );
    });
  });
});
