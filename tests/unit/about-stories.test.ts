import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { arabicLineProblems } from "../../scripts/validate-catalogue";

import { checkString } from "./arabic-style-check";

const DIR = "data/catalogue/about-stories";
type Story = { slug: string; about_ar: string };

const batches = readdirSync(DIR)
  .filter((f) => /^batch-\d+\.json$/.test(f))
  .sort()
  .map((f) => ({
    file: f,
    stories: JSON.parse(readFileSync(`${DIR}/${f}`, "utf8")) as Story[],
  }));

describe("About stories, Arabic text", () => {
  it("finds the six batches", () => {
    expect(batches.map((b) => b.file)).toEqual(
      [1, 2, 3, 4, 5, 6].map((n) => `batch-${n}.json`),
    );
  });

  it("keeps the floor number 8 in the Browns Brisbane Arabic (the plan's known data fix)", () => {
    const browns = batches
      .flatMap((b) => b.stories)
      .find((s) => s.slug === "browns-english-brisbane") as Story & {
      about_en: string;
    };
    expect(browns.about_en).toMatch(/Level 8/);
    expect(
      arabicLineProblems(browns.about_ar, browns.about_en, "descriptionAr"),
    ).toEqual([]);
  });

  it("keeps the reviewed wording: street name dropped, claims attributed, no stray digit", () => {
    const by = (slug: string) =>
      batches
        .flatMap((b) => b.stories)
        .find((s) => s.slug === slug) as Story & {
        about_en: string;
      };
    const ih = by("international-house-malta");
    expect(ih.about_en + ih.about_ar).not.toMatch(/Dragunara/);
    expect(by("browns-english-brisbane").about_en).toMatch(
      /It describes itself as Australian owned and operated/,
    );
    expect(by("galway-cultural-institute").about_en).toMatch(
      /The school says its building on the Salthill promenade has views/,
    );
    const calgary = by("ucalgary-english-language-program");
    expect(calgary.about_en).toMatch(/Culture Course of two weeks/);
    expect(calgary.about_ar).toMatch(/مدتها أسبوعان\./);
    expect(by("adelaide-university-english-language-centre").about_ar).toMatch(
      /قبل الالتحاق/,
    );
  });

  it("passes the Arabic style check (checkString) for every descriptionAr", () => {
    const findings = batches.flatMap((b) =>
      b.stories.flatMap((s) => {
        const f = checkString(`about-stories/${b.file}#${s.slug}`, s.about_ar);
        return f ? [`${f.file}: ${f.rules.join(", ")}`] : [];
      }),
    );
    expect(findings).toEqual([]);
  });
});
