import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  buildMerged,
  mergeSources,
  normalizeAccreditations,
  type Override,
  type SourceInput,
} from "../../scripts/merge-catalogue";
import { validateDataset } from "../../scripts/validate-catalogue";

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

describe("the committed dataset", () => {
  const manifest = JSON.parse(
    readFileSync("data/catalogue/sources/MANIFEST.json", "utf8"),
  ) as { files: { key: string }[] };
  const built = buildMerged();

  it("has one row per source school (the EC Malta reference row is resolved, not duplicated)", () => {
    const expected = manifest.files.reduce((n, f) => {
      const json = JSON.parse(
        readFileSync(`data/catalogue/sources/schools.${f.key}.json`, "utf8"),
      ) as { schools: Row[] };
      return n + json.schools.length;
    }, 0);
    expect(built.rows.length + built.skipped.length).toBe(expected);
    expect(built.skipped.map((s) => s.slug)).toEqual(["ec-english-malta"]);
  });

  it("passes the validator with no dataset violations", () => {
    expect(validateDataset(built.rows).violations).toEqual([]);
  });

  it("changes no fact: every source field survives unchanged, apart from the load status", () => {
    for (const f of manifest.files) {
      const json = JSON.parse(
        readFileSync(`data/catalogue/sources/schools.${f.key}.json`, "utf8"),
      ) as { schools: Row[] };
      json.schools.forEach((orig, i) => {
        if ("ref" in orig) return;
        const merged = built.rows.find(
          (r) =>
            String((r.provenance as Row).file).endsWith(
              `schools.${f.key}.json`,
            ) && (r.provenance as Row).originalIndex === i,
        );
        expect(merged, `${f.key}[${i}] ${String(orig.slug)}`).toBeDefined();
        for (const [k, v] of Object.entries(orig)) {
          if (k === "loadStatus" || k === "loadStatusReason") continue;
          expect(merged![k], `${String(orig.slug)}.${k}`).toEqual(v);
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
      const r = built.rows.find((x) => x.slug === slug);
      expect(r, slug).toBeDefined();
      expect(r?.loadStatus).not.toBe("ready");
    }
  });

  it("matches the file on disk, so the committed dataset is never stale", () => {
    const onDisk = JSON.parse(
      readFileSync("data/catalogue/schools.merged.json", "utf8"),
    ) as unknown;
    expect(onDisk).toEqual(JSON.parse(JSON.stringify(built.rows)));
  });
});
