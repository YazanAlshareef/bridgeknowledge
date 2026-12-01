import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checkBatch,
  checkStory,
  copiedRuns,
  countWords,
  isolatesBalanced,
  latinOutsideIsolates,
  numbersIn,
  parseArgs,
  run,
  type CheckContext,
  type Deps,
  type PageText,
  type ProblemCode,
} from "../../scripts/about-story-check";

const FIXTURES = new URL("../fixtures/about-stories/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, FIXTURES), "utf8");
const good = JSON.parse(read("good.json"))[0] as Record<string, unknown>;
const bad = JSON.parse(read("bad-stories.json")) as Record<string, unknown>[];
const pageText = read("pages/harbour-lane-about.txt");
const pages: PageText[] = [{ name: "harbour-lane-about.txt", text: pageText }];

/** Every fixture slug is "in the catalogue" except the one built to be unknown. */
const knownSlugs = new Set(
  [good, ...bad]
    .map((s) => s.slug as string)
    .filter((slug) => slug !== "bad-slug-unknown"),
);
const ctx: CheckContext = { knownSlugs, today: "2026-11-30", pages };

const codesOf = (story: unknown, context: CheckContext = ctx) =>
  checkStory(story, context).problems.map((p) => p.code);

describe("about-story-check: the good fixture", () => {
  it("passes every rule, including the copy test", () => {
    const result = checkStory(good, ctx);
    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.enWords).toBeGreaterThanOrEqual(80);
    expect(result.enWords).toBeLessThanOrEqual(150);
  });
});

describe("about-story-check: one bad fixture per rule", () => {
  // slug of the bad fixture -> the one rule it is built to break
  const cases: [string, ProblemCode][] = [
    ["bad-missing-key", "missing-key"],
    ["bad-checked-on-future", "checked-on"],
    ["bad-status-empty", "missing-key"],
    ["bad-en-too-short", "en-words"],
    ["bad-en-too-long", "en-words"],
    ["bad-ar-too-short", "ar-words"],
    ["bad-ar-too-long", "ar-words"],
    ["bad-ar-style", "ar-style"],
    ["bad-isolate-unbalanced", "isolate-balance"],
    ["bad-latin-outside-isolate", "latin-outside-isolate"],
    ["bad-numbers-differ", "numbers"],
    ["bad-url-not-https", "url-https"],
    ["bad-url-wrong-host", "url-host"],
    ["bad-slug-unknown", "slug-unknown"],
    ["bad-copy-run", "copy-run"],
  ];

  it("has a fixture for every case", () => {
    expect(bad.map((s) => s.slug).sort()).toEqual(
      cases.map(([slug]) => slug).sort(),
    );
  });

  it.each(cases)("%s fails with only %s", (slug, code) => {
    const story = bad.find((s) => s.slug === slug);
    const codes = new Set(codesOf(story));
    expect(codes).toEqual(new Set([code]));
    expect(checkStory(story, ctx).ok).toBe(false);
  });

  it("names the number that differs", () => {
    const story = bad.find((s) => s.slug === "bad-numbers-differ");
    const message = checkStory(story, ctx).problems[0].message;
    expect(message).toContain("only in the English: 20");
    expect(message).toContain("only in the Arabic: 30");
  });

  it("names the copied words and the page they came from", () => {
    const story = bad.find((s) => s.slug === "bad-copy-run");
    const message = checkStory(story, ctx).problems[0].message;
    expect(message).toContain("harbour-lane-about.txt");
    expect(message).toContain("classes cover everyday english");
  });
});

describe("about-story-check: details of each rule", () => {
  it("skips the copy test when no pages are given", () => {
    const story = bad.find((s) => s.slug === "bad-copy-run");
    expect(codesOf(story, { ...ctx, pages: undefined })).toEqual([]);
  });

  it("accepts today's date and rejects an impossible one", () => {
    expect(codesOf({ ...good, checked_on: "2026-11-30" })).toEqual([]);
    expect(codesOf({ ...good, checked_on: "2026-02-31" })).toEqual([
      "checked-on",
    ]);
    expect(codesOf({ ...good, checked_on: "29/11/2026" })).toEqual([
      "checked-on",
    ]);
  });

  it("treats www and a bare host as the same host, but not a subdomain", () => {
    const withSources = (urls: string[]) => ({
      ...good,
      website_url: "https://harbourlane.example/",
      source_urls: urls,
    });
    expect(
      codesOf(withSources(["https://www.harbourlane.example/a/"])),
    ).toEqual([]);
    expect(
      codesOf(withSources(["https://blog.harbourlane.example/a/"])),
    ).toEqual(["url-host"]);
  });

  it("requires source_urls to be a non-empty list", () => {
    expect(codesOf({ ...good, source_urls: [] })).toEqual(["missing-key"]);
    expect(codesOf({ ...good, source_urls: "https://x.example/" })).toEqual([
      "missing-key",
    ]);
  });

  it("rejects an entry that is not an object", () => {
    expect(codesOf("a string")).toEqual(["not-an-object"]);
    expect(codesOf(null)).toEqual(["not-an-object"]);
  });

  it("reports a repeated slug in one batch", () => {
    const results = checkBatch([good, good], ctx);
    expect(
      results.every((r) => r.problems.some((p) => p.code === "slug-duplicate")),
    ).toBe(true);
  });

  it("lets the school name be copied, and any --allow phrase", () => {
    const text = "Harbour Lane English Academy Quay Street Testford open daily";
    const story = { ...good, about_en: `${good.about_en} ${text}` };
    const withPage: CheckContext = { ...ctx, pages: [{ name: "p.txt", text }] };
    // 9 words are shared; the name masks 4, which leaves a run of 5.
    expect(codesOf(story, withPage)).not.toContain("copy-run");
    const more = " and then some more words here";
    const story2 = { ...story, about_en: `${story.about_en}${more}` };
    const pages2 = [{ name: "p.txt", text: `${text}${more}` }];
    expect(codesOf(story2, { ...withPage, pages: pages2 })).toContain(
      "copy-run",
    );
    expect(
      codesOf(story2, {
        ...withPage,
        pages: pages2,
        allow: [`Quay Street Testford open daily${more}`],
      }),
    ).not.toContain("copy-run");
  });
});

describe("about-story-check: helpers", () => {
  it("counts words without counting bidi marks or bare punctuation", () => {
    expect(countWords("⁨Rose of York⁩ is - a school.")).toBe(6);
    expect(countWords("")).toBe(0);
  });

  it("checks isolate balance", () => {
    expect(isolatesBalanced("a ⁨B⁩ c")).toBe(true);
    expect(isolatesBalanced("a ⁨B c")).toBe(false);
    expect(isolatesBalanced("a B⁩ c ⁨")).toBe(false);
    expect(isolatesBalanced("⁨a ⁨B⁩⁩")).toBe(true);
  });

  it("finds Latin outside isolates only", () => {
    expect(latinOutsideIsolates("مدرسة ⁨Oxford Street⁩ و London")).toEqual([
      "London",
    ]);
    expect(latinOutsideIsolates("مدرسة ⁨A ⁨B⁩ C⁩")).toEqual([]);
    expect(latinOutsideIsolates("مدرسة 12 عامًا")).toEqual([]);
  });

  it("reads Arabic-Indic digits and thousands commas as the same numbers", () => {
    expect(numbersIn("over 1,500 students aged 12 to 16, 7.5 weeks")).toEqual([
      "1500",
      "12",
      "16",
      "7.5",
    ]);
    expect(numbersIn("أكثر من ١٬٥٠٠ طالب من ١٢ إلى ١٦")).toEqual([
      "1500",
      "12",
      "16",
    ]);
  });

  it("finds a run of six shared words, not five", () => {
    const page: PageText[] = [
      { name: "p.txt", text: "one two three four five six seven" },
    ];
    expect(copiedRuns("x one two three four five y", "Nope", page)).toEqual([]);
    const runs = copiedRuns("x one two three four five six y", "Nope", page);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      words: "one two three four five six",
      length: 6,
      file: "p.txt",
    });
  });

  it("ignores case, punctuation and curly apostrophes when comparing", () => {
    const page: PageText[] = [
      { name: "p.txt", text: "Students’ needs, first: a b c d" },
    ];
    expect(
      copiedRuns("students' needs first a b c", "Nope", page),
    ).toHaveLength(1);
  });

  it("joins overlapping matches into one run", () => {
    const text = "a1 b2 c3 d4 e5 f6 g7 h8";
    const runs = copiedRuns(`zz ${text} zz`, "Nope", [{ name: "p.txt", text }]);
    expect(runs).toHaveLength(1);
    expect(runs[0].length).toBe(8);
  });
});

describe("about-story-check: command line", () => {
  const files: Record<string, string> = {
    "good.json": JSON.stringify([good]),
    "bad.json": JSON.stringify(bad),
    "wrapped.json": JSON.stringify({ stories: [good] }),
    "not-stories.json": JSON.stringify({ hello: 1 }),
    "broken.json": "{ nope",
    "schools.json": JSON.stringify({
      schools: [...knownSlugs].map((slug) => ({ slug })),
    }),
  };
  const makeDeps = (overrides: Partial<Deps> = {}) => {
    const out: string[] = [];
    const err: string[] = [];
    const deps: Deps = {
      readText: (path) => {
        if (path in files) return files[path];
        throw new Error(`ENOENT ${path}`);
      },
      listPages: () => pages,
      out: (l) => out.push(l),
      err: (l) => err.push(l),
      today: () => "2026-11-30",
      defaultSchoolsPath: "schools.json",
      ...overrides,
    };
    return { deps, out, err };
  };

  it("exits 0 and says PASS for a good batch", () => {
    const { deps, out } = makeDeps();
    expect(run(["good.json", "--pages", "pages"], deps)).toBe(0);
    expect(out.join("\n")).toContain(
      "PASS harbour-lane-english-academy-testford",
    );
    expect(out.join("\n")).toContain("compared against 1 page file(s)");
  });

  it("accepts an object with a stories array", () => {
    const { deps } = makeDeps();
    expect(run(["wrapped.json"], deps)).toBe(0);
  });

  it("exits 1 and prints a readable line per problem for a bad batch", () => {
    const { deps, out } = makeDeps();
    expect(run(["bad.json", "--pages", "pages"], deps)).toBe(1);
    const text = out.join("\n");
    expect(text).toContain("FAIL bad-numbers-differ");
    expect(text).toContain(
      "[numbers] The numbers differ between English and Arabic",
    );
    expect(text).toMatch(/Result: \d+ of 15 stories fail\./);
  });

  it("prints JSON when asked", () => {
    const { deps, out } = makeDeps();
    expect(run(["good.json", "--json"], deps)).toBe(0);
    const parsed = JSON.parse(out.join("\n"));
    expect(parsed.ok).toBe(true);
    expect(parsed.copyTest).toContain("skipped");
    expect(parsed.results[0].slug).toBe(
      "harbour-lane-english-academy-testford",
    );
  });

  it("says the copy test was skipped when there is no --pages", () => {
    const { deps, out } = makeDeps();
    run(["good.json"], deps);
    expect(out.join("\n")).toContain("Copy test: skipped");
  });

  it("exits 2 on bad usage or unreadable input", () => {
    for (const argv of [
      [],
      ["good.json", "--wat"],
      ["good.json", "--pages"],
      ["good.json", "extra.json"],
      ["missing.json"],
      ["broken.json"],
      ["not-stories.json"],
    ]) {
      const { deps, err } = makeDeps();
      expect(run(argv, deps), argv.join(" ")).toBe(2);
      expect(err.length).toBeGreaterThan(0);
    }
  });

  it("exits 2 when the pages folder is empty, rather than passing without a copy test", () => {
    const { deps, err } = makeDeps({ listPages: () => [] });
    expect(run(["good.json", "--pages", "empty"], deps)).toBe(2);
    expect(err.join("\n")).toContain("copy test cannot run");
  });

  it("parses repeated --allow flags", () => {
    expect(
      parseArgs(["b.json", "--allow", "a b", "--allow", "c d"]),
    ).toMatchObject({
      file: "b.json",
      allow: ["a b", "c d"],
    });
  });
});
