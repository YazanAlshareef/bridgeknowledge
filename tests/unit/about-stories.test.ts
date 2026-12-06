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
