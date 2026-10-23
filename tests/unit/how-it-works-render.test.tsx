import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HOME_COPY } from "@/components/home/home-copy";
import { HowItWorksView } from "@/components/how-it-works/HowItWorksView";
import {
  HOW_IT_WORKS_COPY,
  collectHowItWorksText,
} from "@/components/how-it-works/how-it-works-copy";
import { JOURNEY_STAGE_COPY } from "@/components/journey/journey-stage-copy";
import { JOURNEY_STAGES } from "@/server/domain/enums";
import type { Locale } from "@/lib/locale";
import { expectLinksStayInLanguage } from "./links";

const render = (element: ReactElement) => renderToStaticMarkup(element);
const LOCALES: Locale[] = ["en", "ar"];

describe("the journey stage copy has one source", () => {
  it.each(LOCALES)("covers every stage in %s", (locale) => {
    for (const stage of JOURNEY_STAGES) {
      const entry = JOURNEY_STAGE_COPY[locale][stage];
      expect(entry.label.trim()).not.toBe("");
      expect(entry.detail.trim()).not.toBe("");
    }
  });

  it.each(LOCALES)(
    "is the very object the homepage band reads (%s)",
    (locale) => {
      expect(HOME_COPY[locale].stages).toBe(JOURNEY_STAGE_COPY[locale]);
    },
  );

  it.each(LOCALES)("is what /how-it-works lists, in order (%s)", (locale) => {
    const page = render(<HowItWorksView locale={locale} />);
    // Only the stage list: the same words can appear in the hero's sentence.
    const html = page.slice(
      page.indexOf('aria-labelledby="hiw-journey"'),
      page.indexOf('aria-labelledby="hiw-does"'),
    );
    const positions = JOURNEY_STAGES.map((stage) =>
      html.indexOf(JOURNEY_STAGE_COPY[locale][stage].label),
    );
    expect(positions.every((p) => p > -1)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });
});

describe("HowItWorksView", () => {
  it.each(LOCALES)("has one h1 and named sections (%s)", (locale) => {
    const html = render(<HowItWorksView locale={locale} />);
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    for (const id of [
      "hiw-journey",
      "hiw-does",
      "hiw-people",
      "faq-heading",
      "cta-heading",
    ]) {
      expect(html).toContain(`aria-labelledby="${id}"`);
      expect(html).toContain(`id="${id}"`);
    }
  });

  it.each(LOCALES)(
    "renders every FAQ question as a disclosure (%s)",
    (locale) => {
      const html = render(<HowItWorksView locale={locale} />);
      expect(html.match(/<details/g)).toHaveLength(
        HOW_IT_WORKS_COPY[locale].faq.length,
      );
      for (const item of HOW_IT_WORKS_COPY[locale].faq) {
        expect(html).toContain(item.q.replaceAll("'", "&#x27;"));
      }
    },
  );

  it.each(LOCALES)("ends with sign-up and browse links (%s)", (locale) => {
    const html = render(<HowItWorksView locale={locale} />);
    const prefix = locale === "ar" ? "/ar" : "";
    expect(html).toContain(`href="${prefix}/register"`);
    expect(html).toContain(`href="${prefix}/schools"`);
    expectLinksStayInLanguage(html, locale);
  });

  it("keeps the homepage out of it: the FAQ copy is no longer HomeCopy", () => {
    expect("faq" in HOME_COPY.en).toBe(false);
    expect("faqTitle" in HOME_COPY.ar).toBe(false);
  });
});

describe("what the page says about Bridge Knowledge (bridge-design section 5)", () => {
  it("states what the platform does not do, in English", () => {
    const text = collectHowItWorksText("en").join(" ");
    expect(text).toMatch(/not a government authority/i);
    expect(text).toMatch(/do not issue visas/i);
    expect(text).toMatch(/never converted/i);
    expect(text).toMatch(/reported by the school/i);
    expect(text).toMatch(/do not verify/i);
    expect(text).toMatch(/independent/i);
    // Consent: the student decides.
    expect(text).toMatch(/student accepts/i);
  });

  it("states the same in Arabic", () => {
    const text = collectHowItWorksText("ar").join(" ");
    expect(text).toContain("جهة حكومية");
    expect(text).toContain("التأشيرات");
    expect(text).toContain("ما نحوّل");
    expect(text).toContain("يذكره المعهد");
    expect(text).toContain("ما نتحقق");
    expect(text).toContain("مستقلة");
    expect(text).toContain("يوافق الطالب");
  });

  // Claims the platform cannot back. Each is a statement a family might act
  // on. "approvals" is allowed only inside "does not ... issue ... approvals".
  const BANNED_EN: Array<[string, RegExp]> = [
    [
      "visa promise",
      /\bwe('ll| will| can)? (get|secure|obtain|guarantee)\b[^.]{0,30}\bvisa/i,
    ],
    ["visa speed", /visa[^.]{0,30}\b(in \d+ days|faster|quickly)\b/i],
    ["guarantee", /guarantee/i],
    ["verified by us", /verified by (bridge|us|the platform)/i],
    ["official", /\bofficial(ly)?\b/i],
    ["authorised", /\bauthori[sz]ed\b/i],
    ["approved school", /\bapproved (school|partner)/i],
    [
      "social proof",
      /\b(trusted by|star rating|testimonials?|customer reviews?)\b/i,
    ],
    ["superlative", /\b(best|fastest|most popular|top-rated|number one)\b/i],
    ["a number with a plus", /\d[\d,]*\+/],
    ["a percentage", /\d\s?%/],
    ["a student count", /\d[\d,]*\s+(students|families|schools|partners)/i],
  ];
  const BANNED_AR: Array<[string, RegExp]> = [
    ["guarantee", /(نضمن|مضمون|ضمان)/],
    ["official", /(رسمي|رسميًا)/],
    ["verified by us", /(موثّقة?|موثقة?|معتمد) (من|عند) (بريدج|المنصة|طرفنا)/],
    ["superlative", /(الأفضل|الأسرع|الأكثر شعبية)/],
    ["a number with a plus", /\d[\d,]*\+/],
    ["a percentage", /\d\s?%/],
    ["an em dash", /—/],
  ];

  it.each(BANNED_EN)("English copy has no %s", (_name, pattern) => {
    for (const line of collectHowItWorksText("en")) {
      expect(line, line).not.toMatch(pattern);
    }
  });

  it.each(BANNED_AR)("Arabic copy has no %s", (_name, pattern) => {
    for (const line of collectHowItWorksText("ar")) {
      expect(line, line).not.toMatch(pattern);
    }
  });

  it("the parent FAQ answer no longer says linking is unavailable", () => {
    const text = collectHowItWorksText("en").join(" ");
    expect(text).not.toMatch(/isn't available yet/i);
  });

  it("the FAQ still says visas and accreditations are not ours to grant or check", () => {
    const faq = HOW_IT_WORKS_COPY.en.faq.map((item) => item.a).join(" ");
    expect(faq).toMatch(/no platform can grant one/i);
    expect(faq).toMatch(/Not by us/);
  });
});
