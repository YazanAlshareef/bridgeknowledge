import { describe, expect, it } from "vitest";

import {
  denylistHits,
  evaluatePostcheck,
  type PostcheckFacts,
} from "../../scripts/catalogue-postcheck-rules";

const clean: PostcheckFacts = {
  publishedSchools: 50,
  draftSchools: 0,
  archivedSchools: 20,
  publishedWithoutCheckedOn: [],
  publishedWithoutSource: [],
  publishedWithoutPublishedCourse: [],
  denylisted: [],
  demoStillPublished: [],
  publishedCoursesWithoutBasis: [],
  fromOrEstimateWithoutLadder: [],
  unpublishedFeeMismatch: [],
  coursesWithUnpublishedFee: 190,
  coursesWithPublishedZeroFee: 0,
  importedNotPublicInformation: [],
  demoCoursesStillPublished: 0,
  demoAccommodationsStillPublished: 0,
};

describe("evaluatePostcheck", () => {
  it("a clean load has no violations and reports the counts", () => {
    const result = evaluatePostcheck(clean, { expectDemoArchived: true });
    expect(result.violations).toEqual([]);
    expect(result.summary.join("\n")).toMatch(/published schools: 50/i);
    expect(result.summary.join("\n")).toMatch(/archived schools: 20/i);
  });

  it.each<[string, Partial<PostcheckFacts>, RegExp]>([
    [
      "no published school at all",
      { publishedSchools: 0 },
      /no published school/i,
    ],
    [
      "a published school with no checked date",
      { publishedWithoutCheckedOn: ["a-school"] },
      /checked date.*a-school/i,
    ],
    [
      "a published school with no source",
      { publishedWithoutSource: ["b-school"] },
      /source.*b-school/i,
    ],
    [
      "a published school with no published course",
      { publishedWithoutPublishedCourse: ["c-school"] },
      /no published course.*c-school/i,
    ],
    [
      "a denylisted school",
      {
        denylisted: [
          { slug: "els-boston", reason: "slug is on the import denylist" },
        ],
      },
      /denylist.*els-boston/i,
    ],
    [
      "a published course with no price basis",
      { publishedCoursesWithoutBasis: ["d-school/general"] },
      /price basis.*d-school\/general/i,
    ],
    [
      "an unpublished fee that is not 0",
      { unpublishedFeeMismatch: ["e-school/ielts"] },
      /enrolment fee.*e-school\/ielts/i,
    ],
  ])("fails on %s", (_label, change, pattern) => {
    const result = evaluatePostcheck(
      { ...clean, ...change },
      { expectDemoArchived: true },
    );
    expect(result.violations.join("\n")).toMatch(pattern);
  });

  it("a demo school still published is a violation only when demo should be archived", () => {
    const facts = {
      ...clean,
      demoStillPublished: ["thames-language-institute"],
    };
    expect(
      evaluatePostcheck(facts, { expectDemoArchived: true }).violations.join(
        " ",
      ),
    ).toMatch(/thames-language-institute/);
    expect(
      evaluatePostcheck(facts, { expectDemoArchived: false }).violations,
    ).toEqual([]);
  });

  it("a 'from' or 'estimate' price with no ladder is a warning (quotes are indicative), not a failure", () => {
    const result = evaluatePostcheck(
      { ...clean, fromOrEstimateWithoutLadder: ["f-school/general"] },
      { expectDemoArchived: true },
    );
    expect(result.violations).toEqual([]);
    expect(result.warnings.join(" ")).toMatch(/indicative.*f-school\/general/i);
  });

  it("reports every violation, not only the first", () => {
    const result = evaluatePostcheck(
      {
        ...clean,
        publishedWithoutCheckedOn: ["a"],
        publishedWithoutSource: ["b"],
        denylisted: [{ slug: "x", reason: "r" }],
      },
      { expectDemoArchived: true },
    );
    expect(result.violations.length).toBe(3);
  });

  it("long lists are truncated in the message but all still count", () => {
    const many = Array.from({ length: 40 }, (_, i) => `s-${i}`);
    const result = evaluatePostcheck(
      { ...clean, publishedWithoutSource: many },
      { expectDemoArchived: true },
    );
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0]).toMatch(/40/);
    expect(result.violations[0]!.length).toBeLessThan(600);
  });
});

describe("denylistHits", () => {
  it("finds ELS, ILAC, Bellerbys and Embassy by slug, name or host", () => {
    const hits = denylistHits([
      {
        slug: "ordinary-school",
        name: "Ordinary",
        websiteUrl: "https://ok.example/",
      },
      { slug: "els-boston", name: "Boston", websiteUrl: null },
      { slug: "toronto-ilac", name: "Toronto", websiteUrl: null },
      { slug: "x1", name: "Bellerbys College", websiteUrl: null },
      {
        slug: "x2",
        name: "Brighton",
        websiteUrl: "https://www.embassyenglish.com/",
      },
    ]);
    expect(hits.map((h) => h.slug)).toEqual([
      "els-boston",
      "toronto-ilac",
      "x1",
      "x2",
    ]);
  });

  it("returns nothing for clean rows", () => {
    expect(
      denylistHits([
        { slug: "a", name: "A School", websiteUrl: "https://a.example/" },
      ]),
    ).toEqual([]);
  });
});

describe("evaluatePostcheck: counts that must match the file", () => {
  const run = (facts: Partial<PostcheckFacts>, expectedPublished?: number) =>
    evaluatePostcheck(
      { ...clean, ...facts },
      { expectDemoArchived: true, expectedPublished },
    );

  it("fewer published schools than the file's ready rows is a violation", () => {
    expect(run({ publishedSchools: 47 }, 50).violations.join(" ")).toMatch(
      /47.*50/,
    );
  });

  it("more published schools than the file is a warning, not a violation", () => {
    const result = run({ publishedSchools: 55 }, 50);
    expect(result.violations).toEqual([]);
    expect(result.warnings.join(" ")).toMatch(/55.*50/);
  });

  it("exactly the expected count is clean; no expectation means no check", () => {
    expect(run({}, 50)).toMatchObject({ violations: [], warnings: [] });
    expect(run({ publishedSchools: 3 }).violations).toEqual([]);
  });

  it("an expected count of zero is itself a violation (a load of nothing)", () => {
    expect(run({}, 0).violations.join(" ")).toMatch(/expected/i);
  });

  it("an imported school whose partner status is not public information is a violation", () => {
    const result = run({ importedNotPublicInformation: ["x-school"] });
    expect(result.violations.join(" ")).toMatch(/partner status.*x-school/i);
  });

  it("published courses or accommodation of archived demo schools are warned about, and counted", () => {
    const result = run({
      demoCoursesStillPublished: 3,
      demoAccommodationsStillPublished: 2,
    });
    expect(result.violations).toEqual([]);
    expect(result.warnings.join(" ")).toMatch(
      /3 published course.*2 published accommodation/i,
    );
    const text = result.summary.join("\n");
    expect(text).toMatch(/demo schools' published courses: 3/i);
    expect(text).toMatch(/demo schools' published accommodation: 2/i);
  });

  it("zero demo leftovers say nothing", () => {
    expect(run({}).warnings).toEqual([]);
    expect(run({}).summary.join("\n")).toMatch(/published courses: 0/i);
  });

  it("reports published zero fees and the demo count in the summary", () => {
    const text = run({ coursesWithPublishedZeroFee: 4 }).summary.join("\n");
    expect(text).toMatch(/published as 0.*4/i);
    expect(text).toMatch(/demo schools still published: 0/i);
  });

  it("a demo school still published stays a violation", () => {
    expect(
      run({ demoStillPublished: ["demo-1"] }).violations.join(" "),
    ).toMatch(/demo-1/);
  });
});
