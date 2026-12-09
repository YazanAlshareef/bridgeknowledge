import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import {
  aboutStoryFixes,
  assertAboutStoriesMatch,
  buildFile,
  cli,
  mergeSources,
  normalizeAccreditations,
  readAboutStories,
  toImporterAccreditation,
  type Fixes,
  type Override,
  type SourceInput,
} from "../../scripts/merge-catalogue";
import {
  validateDataset,
  validateImporterContract,
} from "../../scripts/validate-catalogue";
import { parseCatalogueFile } from "@/server/domain/catalogue-import";

type Row = Record<string, unknown>;

const SRC = "https://www.example-school.ie/fees";

function course(over: Row = {}): Row {
  return {
    title: "General English",
    courseType: "general_english",
    minWeeks: 1,
    maxWeeks: 48,
    priceAmountMinor: 29000,
    currency: "EUR",
    priceUnit: "per_week",
    priceIsFrom: false,
    priceCovers: "Tuition",
    enrolmentFeeMinor: null,
    feeYear: 2026,
    sourceUrl: SRC,
    checkedOn: "2026-10-28",
    confidence: "VERIFIED",
    ...over,
  };
}

function school(over: Row = {}): Row {
  return {
    slug: "example-school",
    name: "Example School",
    type: "language_school",
    city: "Dublin",
    country: "ie",
    summaryEn: "A school.",
    summaryAr: "مدرسة.",
    summaryArStatus: "machine-drafted, needs native read",
    websiteUrl: "https://www.example-school.ie/",
    yearFounded: 2003,
    accreditations: [],
    courses: [course()],
    accommodation: [],
    sourceUrls: [SRC],
    checkedOn: "2026-10-28",
    confidence: { identity: "VERIFIED", courses: "VERIFIED" },
    media: [],
    ...over,
  };
}

function source(key: string, schools: Row[]): SourceInput {
  return {
    key,
    branch: `claude/catalogue-research-${key}`,
    commit: `${key}${key}${key}1234`,
    originalPath: `data/catalogue/schools.${key}.json`,
    json: { schools },
  };
}

describe("normalizeAccreditations", () => {
  it("types a register-checked entry as verified and keeps its evidence", () => {
    const [e] = normalizeAccreditations(
      school({
        accreditations: [
          {
            body: "Languages Canada",
            claimedBySchool: "Accredited by Languages Canada",
            claimSourceUrl: "https://school.ca/about",
            registerUrl: "https://www.languagescanada.ca/list.pdf",
            registerShows: "Full member",
            checkedOn: "2026-10-28",
            confidence: "VERIFIED",
          },
        ],
      }),
    );
    expect(e).toMatchObject({
      kind: "verified",
      body: "Languages Canada",
      registerUrl: "https://www.languagescanada.ca/list.pdf",
      sourceUrl: "https://www.languagescanada.ca/list.pdf",
      claimText: "Accredited by Languages Canada",
      confidence: "VERIFIED",
    });
  });

  it("types an unchecked entry as a claim, sourced to the school's page", () => {
    const [e] = normalizeAccreditations(
      school({
        accreditations: [
          {
            body: "ACELS",
            claimedBySchool: true,
            schoolClaimUrl: "https://school.ie/acc",
            registerUrl: null,
            registerShows: "not checked",
            checkedOn: "2026-10-28",
            confidence: "UNVERIFIED",
          },
        ],
      }),
    );
    expect(e).toMatchObject({
      kind: "claim",
      sourceUrl: "https://school.ie/acc",
      confidence: "UNVERIFIED",
    });
  });

  it("types ILEP and CRICOS as registrations, not quality accreditation", () => {
    const entries = normalizeAccreditations(
      school({
        accreditations: [
          {
            body: "ILEP (Interim List of Eligible Programmes)",
            registerUrl: null,
            claimSourceUrl: "https://s.ie/x",
            checkedOn: "2026-10-28",
            confidence: "UNVERIFIED",
          },
        ],
        registrations: [
          {
            type: "CRICOS provider code",
            code: "02995B",
            statedBy: "school",
            registerUrl: "https://cricos.education.gov.au/x",
            registerShows: "not re-checkable",
            checkedOn: "2026-10-25",
            confidence: "REPORTED",
          },
        ],
      }),
    );
    expect(entries.map((e) => e.kind)).toEqual([
      "registration",
      "registration",
    ]);
    expect(entries[1]).toMatchObject({
      confidence: "REPORTED",
      body: "CRICOS provider code 02995B",
    });
  });

  it("collects batch C's separate claim list as claims", () => {
    const entries = normalizeAccreditations(
      school({
        accreditations: [],
        accreditationClaims: [
          {
            body: "NEAS",
            claimedBy: "school",
            claim: "NEAS sticker",
            sourceUrl: "https://s.au/a",
            registerUrl: null,
            registerShows: "not checked",
            checkedOn: "2026-10-28",
            confidence: "UNVERIFIED",
          },
        ],
      }),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      kind: "claim",
      claimText: "NEAS sticker",
      sourceUrl: "https://s.au/a",
    });
  });

  it("collects v0's claims-not-verified list as claims", () => {
    const entries = normalizeAccreditations(
      school({
        accreditationClaimsNotVerified: [
          {
            claim: "Recognised by ACELS (school site)",
            sourceUrl: "https://s.ie/acc",
            note: "No current QQI entry",
            confidence: "UNVERIFIED",
            checkedOn: "2026-10-25",
          },
        ],
      }),
    );
    expect(entries[0]).toMatchObject({
      kind: "claim",
      body: "Recognised by ACELS (school site)",
      sourceUrl: "https://s.ie/acc",
    });
  });

  it("never invents a source: an entry with none keeps sourceUrl null", () => {
    const [e] = normalizeAccreditations(
      school({
        accreditations: [
          {
            body: "Some body",
            registerUrl: null,
            registerShows: "claim only",
            checkedOn: "2026-11-01",
            confidence: "UNVERIFIED",
          },
        ],
      }),
    );
    expect(e?.sourceUrl).toBeNull();
  });

  it("never produces an official or state-recognised label", () => {
    const entries = normalizeAccreditations(
      school({
        accreditations: [
          {
            body: "Philippine government accreditation (body not named)",
            registerUrl: null,
            checkedOn: "2026-11-01",
            confidence: "UNVERIFIED",
          },
        ],
      }),
    );
    expect(entries[0]?.kind).toBe("claim");
  });
});

describe("mergeSources", () => {
  it("keeps every original fact byte-for-byte and adds provenance", () => {
    const original = school();
    const { rows } = mergeSources([source("a", [original])], {});
    const merged = rows[0]!;
    for (const [k, v] of Object.entries(original)) expect(merged[k]).toEqual(v);
    expect(merged.id).toBe("example-school");
    expect(merged.provenance).toMatchObject({
      branch: "claude/catalogue-research-a",
      commit: "aaa1234",
      file: "data/catalogue/schools.a.json",
      originalSlug: "example-school",
      originalIndex: 0,
    });
  });

  it("orders rows by source then position, so ids and order are stable", () => {
    const { rows } = mergeSources(
      [
        source("a", [
          school({ slug: "one", websiteUrl: "https://one.ie/" }),
          school({ slug: "two", websiteUrl: "https://two.ie/" }),
        ]),
        source("b", [
          school({ slug: "three", websiteUrl: "https://three.ie/" }),
        ]),
      ],
      {},
    );
    expect(rows.map((r) => r.slug)).toEqual(["one", "two", "three"]);
  });

  it("gives a priced, verified, clean school ready", () => {
    const { rows } = mergeSources([source("a", [school()])], {});
    expect(rows[0]).toMatchObject({ loadStatus: "ready" });
    expect(String(rows[0]?.loadStatusReason).length).toBeGreaterThan(10);
  });

  it("gives a school with no priced course waiting-for-price-list", () => {
    const unpriced = course({
      priceAmountMinor: null,
      currency: null,
      priceUnit: null,
      priceIsFrom: null,
    });
    const { rows } = mergeSources(
      [source("a", [school({ courses: [unpriced] })])],
      {},
    );
    expect(rows[0]).toMatchObject({ loadStatus: "waiting-for-price-list" });
  });

  it("says in words what is wrong when every error on a row is of one kind", () => {
    const stale = course({ feeYear: 2026, newerFeeYear: 2027 });
    const { rows } = mergeSources(
      [source("a", [school({ courses: [stale] })])],
      {},
    );
    expect(rows[0]?.loadStatus).toBe("needs-review");
    expect(String(rows[0]?.loadStatusReason)).toMatch(
      /newer-fees-published: .*2027 fees/,
    );
  });

  it("keeps a failing row but sets needs-review with the reason", () => {
    const bad = course({ currency: null });
    const { rows } = mergeSources(
      [source("a", [school({ courses: [bad] })])],
      {},
    );
    expect(rows[0]?.loadStatus).toBe("needs-review");
    expect(String(rows[0]?.loadStatusReason)).toMatch(/price-basis-incomplete/);
    expect((rows[0]?.issues as unknown[]).length).toBeGreaterThan(0);
  });

  it("never lets a blocked school be ready, and keeps the research session's own status", () => {
    const els = school({
      slug: "els-language-centers",
      websiteUrl: "https://www.els.edu/",
      loadStatus: "excluded",
      loadStatusReason: "Owner decision.",
      excluded: true,
    });
    const embassy = school({
      slug: "embassy-english",
      websiteUrl: "https://www.embassyenglish.com/",
      city: "London",
      country: "gb",
      loadStatus: "waiting-for-price-list",
      loadStatusReason: "403.",
      blocked: true,
    });
    const { rows } = mergeSources([source("v0", [els, embassy])], {});
    expect(rows.map((r) => r.loadStatus)).toEqual([
      "excluded",
      "waiting-for-price-list",
    ]);
    expect(rows[0]?.loadStatusReason).toBe("Owner decision.");
    expect((rows[0]?.provenance as Row).originalLoadStatus).toBe("excluded");
  });

  it("demotes a research 'ready' that fails validation and records the original", () => {
    const bad = course({ currency: null });
    const { rows } = mergeSources(
      [
        source("v0", [
          school({
            courses: [bad],
            loadStatus: "ready",
            loadStatusReason: "Looked fine.",
          }),
        ]),
      ],
      {},
    );
    expect(rows[0]?.loadStatus).toBe("needs-review");
    expect((rows[0]?.provenance as Row).originalLoadStatus).toBe("ready");
    expect(String(rows[0]?.loadStatusReason)).toMatch(
      /research marked it ready/i,
    );
  });

  it("applies a documented override and refuses an override for an unknown slug", () => {
    const overrides: Record<string, Override> = {
      "example-school": {
        loadStatus: "needs-review",
        reason: "Price list expired 31 Oct 2026.",
        source: "NOTES-A.md",
      },
    };
    const { rows } = mergeSources([source("a", [school()])], overrides);
    expect(rows[0]).toMatchObject({
      loadStatus: "needs-review",
      loadStatusReason: expect.stringContaining("expired"),
    });
    expect(() =>
      mergeSources([source("a", [school()])], {
        nope: { loadStatus: "needs-review", reason: "x", source: "y" },
      }),
    ).toThrow(/nope/);
  });

  it("an override cannot make a blocked school ready", () => {
    const els = school({
      slug: "els-language-centers",
      websiteUrl: "https://www.els.edu/",
      excluded: true,
    });
    const overrides: Record<string, Override> = {
      "els-language-centers": { loadStatus: "ready", reason: "x", source: "y" },
    };
    expect(() => mergeSources([source("v0", [els])], overrides)).toThrow(
      /blocked|ready/i,
    );
  });

  it("resolves batch B's reference row to the v0 row instead of duplicating it", () => {
    const ref = {
      slug: "example-school",
      ref: "schools.v0.json#example-school",
      note: "Already in v0.",
    };
    const { rows, skipped } = mergeSources(
      [source("v0", [school()]), source("b", [ref])],
      {},
    );
    expect(rows).toHaveLength(1);
    expect(skipped).toEqual([
      expect.objectContaining({
        slug: "example-school",
        reason: expect.stringContaining("v0"),
      }),
    ]);
  });

  it("flags a slug collision between batches instead of overwriting either", () => {
    const { rows } = mergeSources(
      [
        source("a", [school()]),
        source("b", [
          school({ websiteUrl: "https://another.ie/", city: "Cork" }),
        ]),
      ],
      {},
    );
    expect(rows.map((r) => r.slug)).toEqual([
      "example-school",
      "example-school-b",
    ]);
    expect(rows[1]?.loadStatus).toBe("needs-review");
    expect(String(rows[1]?.loadStatusReason)).toMatch(/slug/i);
  });

  it("marks both rows needs-review when two batches describe one school", () => {
    const dup = (slug: string) =>
      school({ slug, websiteUrl: "https://www.example-school.ie/en" });
    const { rows } = mergeSources(
      [source("a", [dup("one")]), source("b", [dup("two")])],
      {},
    );
    expect(rows.map((r) => r.loadStatus)).toEqual([
      "needs-review",
      "needs-review",
    ]);
    expect(String(rows[0]?.loadStatusReason)).toMatch(/duplicate-school/);
  });

  it("produces a dataset the validator accepts", () => {
    const { rows } = mergeSources(
      [
        source("a", [
          school(),
          school({
            slug: "other",
            websiteUrl: "https://other.ie/",
            courses: [course({ currency: null })],
          }),
        ]),
      ],
      {},
    );
    expect(validateDataset(rows).violations).toEqual([]);
  });
});

describe("importer shape", () => {
  const entry = (over: Row = {}) =>
    normalizeAccreditations(
      school({
        accreditations: [],
        registrations: [
          {
            type: "CRICOS provider code",
            code: "02995B",
            registerUrl: "https://cricos.example/x",
            registerShows: "not re-checkable",
            checkedOn: "2026-10-25",
            confidence: "REPORTED",
            ...over,
          },
        ],
      }),
    )[0]!;

  it("maps a register-verified entry to quality, a numbered registration to registration, and the rest to claim_unverified", () => {
    const verified = normalizeAccreditations(
      school({
        accreditations: [
          {
            body: "Eaquals",
            registerUrl: "https://eaquals.example/",
            registerShows: "Listed",
            checkedOn: "2026-10-28",
            confidence: "VERIFIED",
          },
        ],
      }),
    )[0]!;
    expect(toImporterAccreditation(verified)).toMatchObject({
      kind: "quality",
      confidence: "VERIFIED",
    });
    expect(toImporterAccreditation(entry())).toMatchObject({
      kind: "registration",
      registrationNumber: "02995B",
      confidence: "REPORTED",
    });
    const noNumber = normalizeAccreditations(
      school({
        accreditations: [
          {
            body: "ILEP (Interim List)",
            registerUrl: null,
            claimSourceUrl: "https://s.ie/x",
            checkedOn: "2026-10-28",
            confidence: "UNVERIFIED",
          },
        ],
      }),
    )[0]!;
    expect(toImporterAccreditation(noNumber).kind).toBe("claim_unverified");
  });

  it("keeps the batch's own accreditations array and adds the importer's view beside it", () => {
    const original = [
      {
        body: "ACELS",
        registerUrl: null,
        claimSourceUrl: "https://s.ie/a",
        checkedOn: "2026-10-28",
        confidence: "UNVERIFIED",
      },
    ];
    const { rows } = mergeSources(
      [source("a", [school({ accreditations: original })])],
      {},
    );
    expect(rows[0]?.originalAccreditations).toEqual(original);
    expect(rows[0]?.accreditations).toEqual([
      expect.objectContaining({ body: "ACELS", kind: "claim_unverified" }),
    ]);
  });

  it("adds a city slug without touching the school's own city text", () => {
    const { rows } = mergeSources(
      [
        source("a", [
          school({ city: "London (Holland Park)" }),
          school({
            slug: "b",
            websiteUrl: "https://b.ie/",
            city: "St Julian's",
            country: "mt",
          }),
        ]),
      ],
      {},
    );
    expect(rows.map((r) => [r.city, r.citySlug])).toEqual([
      ["London (Holland Park)", "london"],
      ["St Julian's", "st-julians"],
    ]);
  });

  it("gives a city name used in two countries a distinct slug (Oxford, UK keeps the seeded one)", () => {
    const { rows } = mergeSources(
      [
        source("a", [
          school({
            slug: "uk",
            websiteUrl: "https://uk.ie/",
            city: "Oxford",
            country: "gb",
          }),
          school({
            slug: "ms",
            websiteUrl: "https://ms.ie/",
            city: "Oxford",
            country: "us",
          }),
        ]),
      ],
      {},
    );
    expect(rows.map((r) => r.citySlug)).toEqual(["oxford", "oxford-us"]);
  });

  it("lists an unpriced course apart on a ready row instead of dropping it", () => {
    const unpriced = course({
      title: "Unpriced",
      priceAmountMinor: null,
      currency: null,
      priceUnit: null,
      priceIsFrom: null,
    });
    const { rows } = mergeSources(
      [source("a", [school({ courses: [course(), unpriced] })])],
      {},
    );
    expect(rows[0]?.loadStatus).toBe("ready");
    expect((rows[0]?.courses as Row[]).map((c) => c.title)).toEqual([
      "General English",
    ]);
    expect((rows[0]?.unpricedCourses as Row[]).map((c) => c.title)).toEqual([
      "Unpriced",
    ]);
  });

  it("demotes a ready row the importer rejects, in the importer's words", () => {
    const { rows } = mergeSources(
      [source("a", [school({ courses: [course({ cefrLevel: "A2-C1" })] })])],
      {},
    );
    expect(rows[0]?.loadStatus).toBe("needs-review");
    expect(String(rows[0]?.loadStatusReason)).toMatch(/importer.*cefrLevel/i);
    expect(
      (rows[0]?.issues as Row[]).some((i) => i.code === "importer-contract"),
    ).toBe(true);
  });

  it("stores a decimal hoursPerWeek as null (never rounded), keeps the number, and the row stays ready", () => {
    const withLessons = course({ hoursPerWeek: 16.7, lessonsPerWeek: 20 });
    const noLessons = course({
      title: "No lessons",
      hoursPerWeek: 21.3,
      priceCovers: "Tuition per session.",
    });
    const { rows } = mergeSources(
      [source("a", [school({ courses: [withLessons, noLessons] })])],
      {},
    );
    expect(rows[0]?.loadStatus).toBe("ready");
    const [a, b] = rows[0]?.courses as Row[];
    expect(a).toMatchObject({
      hoursPerWeek: null,
      hoursPerWeekOriginal: 16.7,
      lessonsPerWeek: 20,
    });
    expect(a?.priceCovers).toBe(withLessons.priceCovers);
    expect(b).toMatchObject({ hoursPerWeek: null, hoursPerWeekOriginal: 21.3 });
    expect(String(b?.priceCovers)).toMatch(
      /Tuition per session\..*21\.3 hours per week/,
    );
    expect(b?.priceCoversOriginal).toBe("Tuition per session.");
  });

  it("maps a batch promotion onto the importer's promo field", () => {
    const promotion = {
      description: "10% off",
      salePriceTiers: [{ weeks: "1-8", priceMinor: 26000 }],
      validUntil: "2026-12-31",
    };
    const { rows } = mergeSources(
      [source("a", [school({ courses: [course({ promotion })] })])],
      {},
    );
    expect((rows[0]?.courses as Row[])[0]?.promo).toEqual({
      priceMinor: 26000,
      endsOn: "2026-12-31",
      note: "10% off",
    });
  });
});

describe("documented fixes", () => {
  const tieredCourse = (over: Row = {}) =>
    course({
      title: "Tiered",
      priceIsFrom: true,
      priceCovers:
        "EUR 185 a week for 1 to 4 weeks, 167 for 5 to 13, 158 for 14 to 24.",
      priceAmountMinor: 18500,
      ...over,
    });
  const tiers = [
    { weeks: "1-4", priceMinor: 18500 },
    { weeks: "5-13", priceMinor: 16700 },
    { weeks: "14-24", priceMinor: 15800 },
  ];
  const fixes = (over: Partial<Fixes> = {}): Fixes => ({
    courseTiers: [{ slug: "example-school", title: "Tiered", tiers }],
    accreditationSources: [],
    urlUpgrades: [],
    courseFields: [],
    accommodationFields: [],
    rowFields: [],
    ...over,
  });
  const run = (c: Row, f: Fixes) =>
    mergeSources([source("a", [school({ courses: [c] })])], {}, f).rows[0]!;

  it("adds the tiers and, when the stored price is the shortest-booking rate, makes the basis exact", () => {
    const course0 = (run(tieredCourse(), fixes()).courses as Row[])[0]!;
    expect(course0.priceTiers).toEqual(tiers);
    expect(course0.priceIsFrom).toBe(false);
    expect(course0.priceIsFromOriginal).toBe(true);
  });

  it("keeps the batch's own tiers beside the importer-shape tiers it replaces", () => {
    const own = [{ fromWeek: 1, toWeek: 4, pricePerWeek: 185, year: 2026 }];
    const course0 = (
      run(tieredCourse({ priceTiers: own }), fixes()).courses as Row[]
    )[0]!;
    expect(course0.priceTiers).toEqual(tiers);
    expect(course0.priceTiersOriginal).toEqual(own);
    // A batch with no tiers of its own gets no original.
    const plain = (run(tieredCourse(), fixes()).courses as Row[])[0]!;
    expect("priceTiersOriginal" in plain).toBe(false);
  });

  it("keeps 'from' when the stored price is already the lowest tier", () => {
    const lowest = tieredCourse({
      priceAmountMinor: 15800,
      priceCovers:
        "EUR 185 a week for 1 to 4 weeks, 167 for 5 to 13, 158 for 14 to 24 (lowest stored).",
    });
    const course0 = (run(lowest, fixes()).courses as Row[])[0]!;
    expect(course0.priceIsFrom).toBe(true);
    expect(course0.priceTiers).toEqual(tiers);
  });

  it("refuses a tier whose amount is not in the course's own price text", () => {
    const wrong = fixes({
      courseTiers: [
        {
          slug: "example-school",
          title: "Tiered",
          tiers: [
            { weeks: "1-4", priceMinor: 18500 },
            { weeks: "5+", priceMinor: 12300 },
          ],
        },
      ],
    });
    expect(() => run(tieredCourse(), wrong)).toThrow(/123/);
  });

  it("refuses a fix for a school, course or accreditation that does not exist", () => {
    expect(() =>
      run(
        tieredCourse(),
        fixes({ courseTiers: [{ slug: "nope", title: "Tiered", tiers }] }),
      ),
    ).toThrow(/nope/);
    expect(() =>
      run(
        tieredCourse(),
        fixes({
          courseTiers: [{ slug: "example-school", title: "Missing", tiers }],
        }),
      ),
    ).toThrow(/Missing/);
    const acc = {
      slug: "example-school",
      body: "Nothing",
      sourceUrl: "https://x.ie/",
      evidence: "e",
      checkedOn: "2026-11-02",
    };
    expect(() =>
      run(tieredCourse(), fixes({ accreditationSources: [acc] })),
    ).toThrow(/Nothing/);
  });

  it("upgrades an http address to https where it was shown to answer, in the website and the sources, and says so", () => {
    const http = school({
      websiteUrl: "http://www.example-school.ie/",
      sourceUrls: ["http://www.example-school.ie/", SRC],
    });
    const upgrade = {
      slug: "example-school",
      was: "http://www.example-school.ie/",
      now: "https://www.example-school.ie/",
      evidence: "https answered 200",
      checkedOn: "2026-11-02",
    };
    const row0 = mergeSources(
      [source("a", [http])],
      {},
      fixes({ courseTiers: [], urlUpgrades: [upgrade] }),
    ).rows[0]!;
    expect(row0.websiteUrl).toBe("https://www.example-school.ie/");
    expect(row0.sourceUrls).toEqual(["https://www.example-school.ie/", SRC]);
    expect((row0.provenance as Row).fixes).toEqual([
      expect.stringContaining("https answered 200"),
    ]);
    expect(() =>
      mergeSources(
        [source("a", [school()])],
        {},
        fixes({ courseTiers: [], urlUpgrades: [upgrade] }),
      ),
    ).toThrow(/matches nothing/);
  });

  it("sets a named course field only where it is empty, and says so", () => {
    const fix = {
      slug: "example-school",
      title: "Tiered",
      set: { enrolmentFeeMinor: 25000 },
      evidence: "page labels it 'Enrolment Fee: $250'",
      checkedOn: "2026-11-03",
    };
    const row0 = run(
      tieredCourse({ enrolmentFeeMinor: null }),
      fixes({ courseTiers: [], courseFields: [fix] }),
    );
    expect((row0.courses as Row[])[0]?.enrolmentFeeMinor).toBe(25000);
    expect((row0.provenance as Row).fixes).toEqual([
      expect.stringContaining("Enrolment Fee"),
    ]);
    expect(() =>
      run(
        tieredCourse({ enrolmentFeeMinor: 7000 }),
        fixes({ courseTiers: [], courseFields: [fix] }),
      ),
    ).toThrow(/enrolmentFeeMinor/);
  });

  it("overwrites a field only when the fix names the value it expects to replace", () => {
    const fix = {
      slug: "example-school",
      title: "Tiered",
      set: { minWeeks: 8 },
      expect: { minWeeks: 4 },
      evidence: "page labels the price '8-week session'",
      checkedOn: "2026-11-03",
    };
    const ok = run(
      tieredCourse({ minWeeks: 4 }),
      fixes({ courseTiers: [], courseFields: [fix] }),
    );
    expect((ok.courses as Row[])[0]?.minWeeks).toBe(8);
    expect(() =>
      run(
        tieredCourse({ minWeeks: 6 }),
        fixes({ courseTiers: [], courseFields: [fix] }),
      ),
    ).toThrow(/minWeeks/);
  });

  describe("rowFields", () => {
    const base = "A language school in Dublin.";
    const runRow = (summaryEn: string, f: Fixes) =>
      mergeSources([source("a", [school({ summaryEn })])], {}, f).rows[0]!;
    const replace = {
      slug: "example-school",
      set: { summaryEn: "A language school in Dublin. For offer holders." },
      expect: { summaryEn: base },
      evidence: "the page says it is for offer holders",
      checkedOn: "2026-11-09",
    };

    it("replaces a row field only where the fix names the value it replaces, and says so", () => {
      const out = runRow(
        base,
        fixes({ courseTiers: [], rowFields: [replace] }),
      );
      expect(out.summaryEn).toBe(
        "A language school in Dublin. For offer holders.",
      );
      expect((out.provenance as Row).fixes).toEqual([
        expect.stringContaining("row: summaryEn"),
      ]);
      expect(() =>
        runRow(
          "something else",
          fixes({ courseTiers: [], rowFields: [replace] }),
        ),
      ).toThrow(/summaryEn/);
    });

    it("appends to a row note, and refuses when the text is already there", () => {
      const add = {
        slug: "example-school",
        append: { summaryEn: " Not open enrolment." },
        evidence: "page",
        checkedOn: "2026-11-09",
      };
      expect(
        runRow(base, fixes({ courseTiers: [], rowFields: [add] })).summaryEn,
      ).toBe("A language school in Dublin. Not open enrolment.");
      expect(() =>
        runRow(
          `${base} Not open enrolment.`,
          fixes({ courseTiers: [], rowFields: [add] }),
        ),
      ).toThrow(/cannot append/);
    });

    it("throws when the fix matches no school", () => {
      expect(() =>
        runRow(
          base,
          fixes({
            courseTiers: [],
            rowFields: [{ ...replace, slug: "no-such-school" }],
          }),
        ),
      ).toThrow(/matches nothing/);
    });
  });

  describe("accommodationFields", () => {
    const acc = (over: Row = {}): Row => ({
      name: "Host family, single room",
      accommodationType: "homestay",
      priceAmountMinor: 36000,
      currency: "EUR",
      priceUnit: "per_week",
      priceIsFrom: false,
      priceCovers: "Prices valid until 31 October 2026.",
      sourceUrl: "https://www.example-school.ie/prices-2026.pdf",
      checkedOn: "2026-10-28",
      confidence: "VERIFIED",
      ...over,
    });
    const fix = {
      slug: "example-school",
      name: "Host family, single room",
      set: {
        sourceUrl: "https://www.example-school.ie/prices-2027.pdf",
        priceCovers: "Prices valid until 31 October 2027.",
      },
      expect: {
        sourceUrl: "https://www.example-school.ie/prices-2026.pdf",
        priceCovers: "Prices valid until 31 October 2026.",
      },
      evidence: "the 2027 list prints the same EUR 360",
      checkedOn: "2026-11-08",
    };
    const runAcc = (a: Row, f: Fixes) =>
      mergeSources([source("a", [school({ accommodation: [a] })])], {}, f)
        .rows[0]!;

    it("replaces a named accommodation field only where the fix names the value it replaces, and says so", () => {
      const row0 = runAcc(
        acc(),
        fixes({ courseTiers: [], accommodationFields: [fix] }),
      );
      expect((row0.accommodation as Row[])[0]?.sourceUrl).toBe(
        "https://www.example-school.ie/prices-2027.pdf",
      );
      expect((row0.provenance as Row).fixes).toEqual([
        expect.stringContaining('accommodation "Host family, single room"'),
      ]);
      expect(() =>
        runAcc(
          acc({ priceCovers: "something else" }),
          fixes({ courseTiers: [], accommodationFields: [fix] }),
        ),
      ).toThrow(/priceCovers/);
    });

    it("throws when the fix matches no accommodation item", () => {
      expect(() =>
        runAcc(
          acc({ name: "Residence" }),
          fixes({ courseTiers: [], accommodationFields: [fix] }),
        ),
      ).toThrow(/matches nothing/);
    });

    it("appends to an accommodation note, and refuses when the text is already there", () => {
      const add = {
        slug: "example-school",
        name: "Host family, single room",
        append: { priceCovers: " Placement fee EUR 70 separate." },
        evidence: "page",
        checkedOn: "2026-11-09",
      };
      const out = runAcc(
        acc(),
        fixes({ courseTiers: [], accommodationFields: [add] }),
      );
      expect((out.accommodation as Row[])[0]?.priceCovers).toBe(
        "Prices valid until 31 October 2026. Placement fee EUR 70 separate.",
      );
      expect(() =>
        runAcc(
          acc({ priceCovers: "Placement fee EUR 70 separate." }),
          fixes({ courseTiers: [], accommodationFields: [add] }),
        ),
      ).toThrow(/cannot append/);
    });

    it('applies a "*" fix to every accommodation item of the school and to no other school', () => {
      const wild = {
        slug: "example-school",
        name: "*",
        set: { feeYear: 2026 },
        evidence: "the page is headed 2026",
        checkedOn: "2026-11-09",
      };
      const out = mergeSources(
        [
          source("a", [
            school({
              accommodation: [acc({ name: "One" }), acc({ name: "Two" })],
            }),
            school({
              slug: "other-school",
              name: "Other School",
              accommodation: [acc({ name: "Three" })],
            }),
          ]),
        ],
        {},
        fixes({ courseTiers: [], accommodationFields: [wild] }),
      );
      const [first, second] = out.rows as Row[];
      expect((first!.accommodation as Row[]).map((a) => a.feeYear)).toEqual([
        2026, 2026,
      ]);
      expect((second!.accommodation as Row[])[0]?.feeYear).toBeUndefined();
    });

    it("applies two fixes to one item, each recorded, and rejects a second that replaces the first's value unnamed", () => {
      const price = {
        slug: "example-school",
        name: "Host family, single room",
        set: { priceAmountMinor: 38000 },
        expect: { priceAmountMinor: 36000 },
        evidence: "2027 list",
        checkedOn: "2026-11-09",
      };
      const year = {
        slug: "example-school",
        name: "Host family, single room",
        set: { feeYear: 2027 },
        evidence: "2027 list",
        checkedOn: "2026-11-09",
      };
      const out = runAcc(
        acc(),
        fixes({ courseTiers: [], accommodationFields: [price, year] }),
      );
      const item = (out.accommodation as Row[])[0]!;
      expect(item.priceAmountMinor).toBe(38000);
      expect(item.feeYear).toBe(2027);
      expect((out.provenance as Row).fixes).toHaveLength(2);
      expect(() =>
        runAcc(
          acc(),
          fixes({
            courseTiers: [],
            accommodationFields: [
              price,
              { ...price, set: { priceAmountMinor: 39000 }, evidence: "x" },
            ],
          }),
        ),
      ).toThrow(/priceAmountMinor/);
    });
  });

  it("applies one fix to every course of a school with the wildcard title, and can append to a note", () => {
    const fix = {
      slug: "example-school",
      title: "*",
      append: { priceCovers: " Local fees are in PHP." },
      evidence: "page",
      checkedOn: "2026-11-03",
    };
    const two = mergeSources(
      [
        source("a", [
          school({
            courses: [course({ title: "One" }), course({ title: "Two" })],
          }),
        ]),
      ],
      {},
      fixes({ courseTiers: [], courseFields: [fix] }),
    ).rows[0]!;
    expect((two.courses as Row[]).map((x) => x.priceCovers)).toEqual([
      "Tuition Local fees are in PHP.",
      "Tuition Local fees are in PHP.",
    ]);
  });

  it("refuses a field fix that matches nothing", () => {
    const fix = {
      slug: "example-school",
      title: "Missing",
      set: { feeYear: 2026 },
      evidence: "e",
      checkedOn: "2026-11-03",
    };
    expect(() =>
      run(tieredCourse(), fixes({ courseTiers: [], courseFields: [fix] })),
    ).toThrow(/Missing/);
  });

  it("removes ranking wording from an exported claim and keeps the original beside it", () => {
    const claim = normalizeAccreditations(
      school({
        accreditations: [
          {
            body: "British Council",
            claimedBySchool: "x",
            claimSourceUrl: "https://s.ie/a",
            registerUrl: null,
            registerShows:
              "School says its courses got top marks in two inspections; list not fetched.",
            checkedOn: "2026-10-28",
            confidence: "UNVERIFIED",
          },
        ],
      }),
    )[0]!;
    const out = toImporterAccreditation(claim);
    expect(out.kind).toBe("claim_unverified");
    expect(String(out.registerShows)).not.toMatch(/top marks/i);
    expect(out.registerShowsOriginal).toBeUndefined();
    expect(JSON.stringify(claim)).toMatch(/top marks/);
  });

  it("gives a source-less accreditation entry the page where the school states it, or downgrades it to a claim", () => {
    const base = school({
      registrations: [
        {
          type: "CRICOS course code",
          code: "074238K",
          statedBy: "school course page",
          registerUrl: null,
          registerShows: "Not checked",
          checkedOn: "2026-10-28",
          confidence: "UNVERIFIED",
        },
      ],
    });
    const fixed = (extra: Row) =>
      mergeSources(
        [source("a", [base])],
        {},
        fixes({
          courseTiers: [],
          urlUpgrades: [],
          accreditationSources: [
            {
              slug: "example-school",
              body: "CRICOS course code 074238K",
              sourceUrl: "https://www.example-school.ie/courses/ge",
              evidence: "page text contains 074238K",
              checkedOn: "2026-11-02",
              ...extra,
            },
          ],
        }),
      ).rows[0]!;
    const withPage = (fixed({}).accreditationEntries as Row[])[0]!;
    expect(withPage).toMatchObject({
      kind: "registration",
      sourceUrl: "https://www.example-school.ie/courses/ge",
    });
    const downgraded = (
      fixed({ kind: "claim" }).accreditationEntries as Row[]
    )[0]!;
    expect(downgraded).toMatchObject({ kind: "claim" });
    expect((fixed({}).provenance as Row).fixes).toEqual([
      expect.stringContaining("074238K"),
    ]);
  });
});

describe("the committed dataset", () => {
  const manifest = JSON.parse(
    readFileSync("data/catalogue/sources/MANIFEST.json", "utf8"),
  ) as { files: { key: string }[] };
  const built = buildFile();
  const rows = built.file.schools;
  const fileFixes = JSON.parse(
    readFileSync("data/catalogue/merge-fixes.json", "utf8"),
  ) as Fixes;

  it("has one row per source school (the EC Malta reference row is resolved, not duplicated)", () => {
    const expected = manifest.files.reduce((n, f) => {
      const json = JSON.parse(
        readFileSync(`data/catalogue/sources/schools.${f.key}.json`, "utf8"),
      ) as { schools: Row[] };
      return n + json.schools.length;
    }, 0);
    expect(rows.length + built.skipped.length).toBe(expected);
    expect(built.skipped.map((s) => s.slug)).toEqual(["ec-english-malta"]);
  });

  it("passes the validator with no dataset violations", () => {
    expect(validateDataset(rows).violations).toEqual([]);
  });

  it("changes no fact: every source field survives, apart from load status and the importer-shape changes", () => {
    for (const f of manifest.files) {
      const json = JSON.parse(
        readFileSync(`data/catalogue/sources/schools.${f.key}.json`, "utf8"),
      ) as { schools: Row[] };
      json.schools.forEach((orig, i) => {
        if ("ref" in orig) return;
        const merged = rows.find(
          (r) =>
            String((r.provenance as Row).file).endsWith(
              `schools.${f.key}.json`,
            ) && (r.provenance as Row).originalIndex === i,
        );
        expect(merged, `${f.key}[${i}] ${String(orig.slug)}`).toBeDefined();
        for (const [k, v] of Object.entries(orig)) {
          if (k === "loadStatus" || k === "loadStatusReason") continue;
          if (k === "accreditations") {
            expect(
              merged!.originalAccreditations,
              `${String(orig.slug)}.accreditations`,
            ).toEqual(v);
          } else if (k === "courses") {
            const all = [
              ...(merged!.courses as Row[]),
              ...((merged!.unpricedCourses as Row[] | undefined) ?? []),
            ];
            expect(all).toHaveLength((v as Row[]).length);
            const restored = all.map((m) => {
              const out: Row = { ...m };
              if (m.priceIsFromOriginal === true) out.priceIsFrom = true;
              if ("hoursPerWeekOriginal" in m)
                out.hoursPerWeek = m.hoursPerWeekOriginal;
              if ("priceCoversOriginal" in m)
                out.priceCovers = m.priceCoversOriginal;
              if ("priceTiersOriginal" in m)
                out.priceTiers = m.priceTiersOriginal;
              // Undo the documented course-field fixes so the batch's own value is what is compared.
              for (const fx of fileFixes.courseFields) {
                if (fx.slug !== merged!.slug) continue;
                if (fx.title !== "*" && fx.title !== m.title) continue;
                for (const key of Object.keys(fx.set ?? {}))
                  out[key] = fx.expect?.[key] ?? null;
                for (const [key, extra] of Object.entries(fx.append ?? {}))
                  out[key] = String(out[key]).replace(extra, "");
              }
              return out;
            });
            for (const c of v as Row[])
              expect(
                restored,
                `${String(orig.slug)} course ${String(c.title)}`,
              ).toContainEqual(expect.objectContaining(c));
          } else if (k === "accommodation") {
            // Undo the documented accommodation fixes so the batch's own value is what is compared.
            const restored = (merged!.accommodation as Row[]).map((m) => {
              const out: Row = { ...m };
              for (const fx of fileFixes.accommodationFields) {
                if (fx.slug !== merged!.slug) continue;
                if (
                  fx.name !== "*" &&
                  fx.name !== m.name &&
                  fx.set?.name !== m.name
                )
                  continue;
                for (const key of Object.keys(fx.set ?? {}))
                  out[key] = fx.expect?.[key] ?? null;
                for (const [key, extra] of Object.entries(fx.append ?? {}))
                  out[key] = String(out[key]).replace(extra, "");
              }
              return out;
            });
            for (const a of v as Row[])
              expect(
                restored,
                `${String(orig.slug)} accommodation ${String(a.name)}`,
              ).toContainEqual(expect.objectContaining(a));
          } else if (k === "websiteUrl" || k === "sourceUrls") {
            let got = JSON.stringify(merged![k]);
            for (const u of fileFixes.urlUpgrades.filter(
              (x) => x.slug === merged!.slug,
            ))
              got = got.replaceAll(u.now, u.was);
            expect(JSON.parse(got), `${String(orig.slug)}.${k}`).toEqual(v);
          } else {
            // Undo the documented row-field fixes so the batch's own value is what is compared.
            let got: unknown = merged![k];
            for (const fx of fileFixes.rowFields.filter(
              (x) => x.slug === merged!.slug,
            )) {
              if (fx.set && k in fx.set) got = fx.expect?.[k] ?? null;
              const extra = fx.append?.[k];
              if (extra !== undefined) got = String(got).replace(extra, "");
            }
            expect(got, `${String(orig.slug)}.${k}`).toEqual(v);
          }
        }
      });
    }
  });

  it("keeps ELS, ILAC, Bellerbys and Embassy out of ready", () => {
    for (const slug of [
      "els-language-centers",
      "ilac",
      "bellerbys",
      "embassy-english",
    ]) {
      const r = rows.find((x) => x.slug === slug);
      expect(r, slug).toBeDefined();
      expect(r?.loadStatus).not.toBe("ready");
    }
  });

  it("is the file the importer reads: version 1, and every ready row accepted by the importer's own parser", () => {
    expect(built.file.version).toBe(1);
    expect(validateImporterContract(built.file)).toEqual([]);
    const parsed = parseCatalogueFile(built.file);
    expect(parsed.fileProblems).toEqual([]);
    expect(parsed.invalid).toEqual([]);
    expect(parsed.rows.length).toBe(
      rows.filter((r) => r.loadStatus === "ready").length,
    );
    expect(parsed.rows.length).toBeGreaterThanOrEqual(15);
  });

  it("carries no school ranking boast into anything the importer reads", () => {
    // The batches\' own wording stays in accreditationEntries and originalAccreditations;
    // the parser keeps neither, so a boast there never reaches the database.
    const out = JSON.stringify(parseCatalogueFile(built.file).rows);
    expect(out).not.toMatch(/top marks|no\. 1|judged no/i);
    const text = JSON.stringify(built.file.schools);
    expect(text).toMatch(/top marks/i);
  });

  it("declares every country a loadable row needs, so a fresh database can take the file", () => {
    const declared = new Set(built.file.countries.map((c) => c.code));
    for (const r of rows.filter((x) => x.loadStatus === "ready"))
      expect(declared.has(String(r.country)), String(r.slug)).toBe(true);
    for (const c of built.file.countries) {
      expect(c.code).toMatch(/^[a-z]{2}$/);
      expect(c.slug).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
      expect(c.nameEn.trim()).not.toBe("");
    }
    expect(new Set(built.file.countries.map((c) => c.code)).size).toBe(
      built.file.countries.length,
    );
  });

  it("declares every city a loadable row needs", () => {
    const declared = new Set(built.file.cities.map((c) => c.slug));
    for (const r of rows.filter((x) => x.loadStatus === "ready"))
      expect(declared.has(String(r.citySlug)), String(r.slug)).toBe(true);
  });

  it("matches the file on disk, so the committed dataset is never stale", () => {
    const onDisk = JSON.parse(
      readFileSync("data/catalogue/schools.merged.json", "utf8"),
    ) as unknown;
    expect(onDisk).toEqual(JSON.parse(JSON.stringify(built.file)));
  });
});

describe("About stories folded into rows", () => {
  const story = (over: Row = {}): Row => ({
    slug: "example-school",
    school_name: "Example School",
    country: "Ireland",
    website_url: "https://www.example-school.ie/",
    source_urls: ["https://www.example-school.ie/about"],
    checked_on: "2026-11-24",
    about_en: "A school in Dublin.",
    about_ar: "مدرسة في ⁨Dublin⁩.",
    about_ar_status: "awaiting native read",
    photos: [{ url: "https://commons.wikimedia.org/wiki/File:X.jpg" }],
    notes: "robots.txt allowed",
    ...over,
  });
  const merge = (
    batches: { batch: string; stories: Row[] }[],
    schools: Row[] = [school({ summaryAr: undefined })],
  ) =>
    mergeSources(
      [source("a", schools)],
      {},
      {
        courseTiers: [],
        accreditationSources: [],
        urlUpgrades: [],
        courseFields: [],
        accommodationFields: [],
        rowFields: aboutStoryFixes(batches),
      },
    );

  it("sets the five description fields and nothing else from the story", () => {
    const out = merge([{ batch: "batch-1", stories: [story()] }]).rows[0]!;
    expect(out).toMatchObject({
      descriptionEn: "A school in Dublin.",
      descriptionAr: "مدرسة في ⁨Dublin⁩.",
      descriptionArStatus: "awaiting native read",
      descriptionCheckedOn: "2026-11-24",
      descriptionSourceUrls: ["https://www.example-school.ie/about"],
    });
    expect((out.provenance as Row).fixes).toEqual([
      expect.stringContaining("About story, batch-1"),
    ]);
  });

  it("does not copy photos or notes", () => {
    const out = merge([{ batch: "batch-1", stories: [story()] }]).rows[0]!;
    for (const key of ["photos", "notes", "about_en", "school_name"])
      expect(key in out, key).toBe(false);
    expect(JSON.stringify(out)).not.toContain("commons.wikimedia.org");
  });

  it("fails on a slug that is not in the dataset", () => {
    expect(() =>
      merge([
        { batch: "batch-1", stories: [story({ slug: "no-such-school" })] },
      ]),
    ).toThrow(/matches nothing/);
  });

  it("fails when the row already has a description, and when two batches tell the same school", () => {
    expect(() =>
      merge(
        [{ batch: "batch-1", stories: [story()] }],
        [school({ descriptionEn: "Written by hand." })],
      ),
    ).toThrow(/descriptionEn is already/);
    expect(() =>
      merge([
        { batch: "batch-1", stories: [story()] },
        { batch: "batch-2", stories: [story()] },
      ]),
    ).toThrow(/already/);
  });

  it("refuses a story with a missing field or no source", () => {
    expect(() =>
      aboutStoryFixes([{ batch: "b", stories: [story({ about_en: "" })] }]),
    ).toThrow(/about_en/);
    expect(() =>
      aboutStoryFixes([{ batch: "b", stories: [story({ source_urls: [] })] }]),
    ).toThrow(/source_urls/);
  });

  it("is deterministic", () => {
    const batches = [{ batch: "batch-1", stories: [story()] }];
    expect(merge(batches)).toEqual(merge(batches));
  });

  it("leaves the committed dataset alone by default; the stories fold only when asked", () => {
    expect(readAboutStories().flatMap((b) => b.stories)).toHaveLength(29);
    expect(buildFile().file.schools.some((r) => "descriptionEn" in r)).toBe(
      false,
    );
    const withStories = buildFile(".", { aboutStories: true }).file;
    expect(
      withStories.schools.filter((r) => "descriptionEn" in r),
    ).toHaveLength(29);
    expect(buildFile(".", { aboutStories: true }).file).toEqual(withStories);
    // The 29 stories as folded pass every dataset check (the trust boundary).
    expect(validateDataset(withStories.schools).violations).toEqual([]);
  });
});

describe("About stories must describe the school they are joined to", () => {
  const campus = (slug: string, name: string, site: string): Row =>
    school({
      slug,
      name,
      websiteUrl: site,
      summaryAr: undefined,
      sourceUrls: [`${site}fees`],
      courses: [course({ sourceUrl: `${site}fees` })],
    });
  const a = campus(
    "grp-adelaide",
    "Group Adelaide",
    "https://adelaide.grp.com/",
  );
  const b = campus(
    "grp-brisbane",
    "Group Brisbane",
    "https://brisbane.grp.com/",
  );
  const story = (slug: string, over: Row = {}): Row => ({
    slug,
    school_name: slug === "grp-adelaide" ? "Group Adelaide" : "Group Brisbane",
    country: "Ireland",
    website_url:
      slug === "grp-adelaide"
        ? "https://adelaide.grp.com/"
        : "https://brisbane.grp.com/",
    source_urls: ["https://adelaide.grp.com/about"],
    checked_on: "2026-11-24",
    about_en: "A school.",
    about_ar: "مدرسة.",
    about_ar_status: "awaiting native read",
    ...over,
  });
  const run = (stories: Row[], overrides: Record<string, Override> = {}) => {
    const batches = [{ batch: "batch-1", stories }];
    const merged = mergeSources([source("a", [a, b])], overrides, {
      courseTiers: [],
      accreditationSources: [],
      urlUpgrades: [],
      courseFields: [],
      accommodationFields: [],
      rowFields: aboutStoryFixes(batches),
    });
    assertAboutStoriesMatch(batches, merged.rows);
    return merged;
  };

  it("accepts stories that match their rows", () => {
    expect(() =>
      run([story("grp-adelaide"), story("grp-brisbane")]),
    ).not.toThrow();
  });

  it("fails when two campus slugs of one group are swapped", () => {
    // Adelaide's text filed under Brisbane's slug (name and website still say Adelaide).
    expect(() =>
      run([
        story("grp-brisbane", {
          school_name: "Group Adelaide",
          website_url: "https://adelaide.grp.com/",
        }),
      ]),
    ).toThrow(
      /batch-1\[0\] \(grp-brisbane\): school_name is "Group Adelaide".*"Group Brisbane"/,
    );
    // Same name, wrong website: also caught.
    expect(() =>
      run([
        story("grp-brisbane", { website_url: "https://adelaide.grp.com/" }),
      ]),
    ).toThrow(/website_url/);
  });

  it("fails on a country that is not the row's country", () => {
    expect(() => run([story("grp-adelaide", { country: "Malta" })])).toThrow(
      /country is "Malta".*"Ireland"/,
    );
  });

  it("fails closed when the row's country code has no known name", () => {
    const batches = [{ batch: "batch-1", stories: [story("grp-adelaide")] }];
    const rows = [{ ...a, slug: "grp-adelaide", country: "zz" }];
    expect(() => assertAboutStoriesMatch(batches, rows)).toThrow(
      /country is "Ireland".*"zz"/,
    );
  });

  it("fails when the school row is not ready", () => {
    expect(() =>
      run([story("grp-adelaide")], {
        "grp-adelaide": {
          loadStatus: "needs-review",
          reason: "held back",
          source: "test",
        },
      }),
    ).toThrow(/not ready/);
  });
});

describe("catalogue:merge command line", () => {
  const quiet = () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    return () => spy.mockRestore();
  };

  it("refuses to run without --out, and writes nothing", () => {
    const restore = quiet();
    const write = vi.fn();
    expect(cli([], { write })).toBe(2);
    expect(cli(["--about-stories"], { write })).toBe(2);
    expect(cli(["--out", "--about-stories"], { write })).toBe(2);
    restore();
    expect(write).not.toHaveBeenCalled();
  });

  it("writes nothing when the dataset has violations", () => {
    const restore = quiet();
    const write = vi.fn();
    const built = buildFile();
    const twice = {
      ...built,
      file: {
        ...built.file,
        schools: [built.file.schools[0]!, built.file.schools[0]!],
      },
    };
    expect(cli(["--out", "x.json"], { build: () => twice, write })).toBe(1);
    restore();
    expect(write).not.toHaveBeenCalled();
  });

  it("writes the file to the path it was given when the dataset is clean", () => {
    const write = vi.fn();
    const out = vi
      .spyOn(process.stdout, "write")
      .mockImplementation(() => true);
    expect(cli(["--out", "scratch.json"], { write })).toBe(0);
    out.mockRestore();
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]![0]).toBe("scratch.json");
  });
});
