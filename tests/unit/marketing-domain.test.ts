import { describe, expect, it } from "vitest";

import {
  MARKETING_LIMITS,
  announceSchool,
  canEditMarketing,
  canTransitionMarketing,
  checkCopy,
  isMarketingStale,
} from "@/server/domain/marketing";

describe("checkCopy", () => {
  const broken: [string, string][] = [
    ["guarantee", "We guarantee your place."],
    ["guarantee", "100% success for every student"],
    ["visa_promise", "Get your student visa with us"],
    ["visa_promise", "Visa approval in 14 days"],
    ["social_proof", "Trusted by 10,000 students"],
    ["social_proof", "A five-star school"],
    ["social_proof", "Rated 4.8/5 by parents"],
    ["verification_claim", "Verified by Bridge Knowledge"],
    ["verification_claim", "An official partner school"],
    ["superlative", "The best English school in London"],
    ["superlative", "The cheapest course around"],
    ["pressure", "Last chance to book!"],
    ["pressure", "Only 3 places left"],
    ["guarantee", "ضمان القبول"],
    ["guarantee", "نضمن لك القبول"],
    ["guarantee", "هذه الدورة مضمونة"],
    ["superlative", "الأفضل في لندن"],
    // Phrasings the first version let through (RTL/a11y review, 2026-10-13).
    ["visa_promise", "Visa approved in 14 days"],
    ["visa_promise", "Visa in 14 days, guaranteed by us"],
    ["visa_promise", "We arrange your student visa"],
    ["visa_promise", "نحصل لك على التأشيرة"],
    ["visa_promise", "احصل على تأشيرتك معنا في 14 يوم"],
    ["visa_promise", "التأشيرة مضمونة"],
    ["verification_claim", "معهد موثّق ومعتمد من بريدج نولدج"],
    ["verification_claim", "شريك رسمي"],
    ["pressure", "سجّل الآن، آخر فرصة!"],
    ["pressure", "المقاعد محدودة"],
    ["pressure", "Act now"],
    ["social_proof", "أكثر من 10,000 طالب يثقون بنا"],
    ["social_proof", "تقييم 5 نجوم"],
    ["social_proof", "أكثر من ١٠٬٠٠٠ طالب"],
    ["superlative", "الأفضل"],
    ["superlative", "الأرخص"],
  ];
  it.each(broken)("flags %s in %j", (rule, text) => {
    expect(checkCopy(text).map((v) => v.rule)).toContain(rule);
  });

  it("reports every rule that applies, once each, with a plain label", () => {
    const found = checkCopy("Guaranteed visa approval, the best price, hurry");
    expect(found.map((v) => v.rule).sort()).toEqual(
      ["guarantee", "pressure", "superlative", "visa_promise"].sort(),
    );
    for (const v of found) expect(v.label.length).toBeGreaterThan(10);
  });

  it("checks the title and the body together", () => {
    expect(checkCopy("A fine title", "The best school").length).toBe(1);
  });

  it("lets plain, factual copy through", () => {
    for (const text of [
      "Oxford School in Oxford, United Kingdom, has 6 courses listed on Bridge Knowledge.",
      "Accreditations listed by the school: British Council.",
      "See the details and compare before you decide.",
      "ادرس الإنجليزية في لندن. اطّلع على التفاصيل وقارن.",
    ]) {
      expect(checkCopy(text), text).toEqual([]);
    }
  });
});

describe("announceSchool", () => {
  const facts = {
    name: "Harbour English School",
    city: "Brighton",
    country: "United Kingdom",
    publishedCourses: 4,
    accreditations: ["British Council", "English UK"],
  };

  it("passes the compliance check in both languages, by construction", () => {
    for (const locale of ["en", "ar"] as const) {
      const { title, body } = announceSchool(facts, locale);
      expect(checkCopy(title, body), locale).toEqual([]);
    }
  });

  it("names the school, the place and the count, and says the school reported its accreditations", () => {
    const { title, body } = announceSchool(facts, "en");
    expect(title).toBe("Harbour English School in Brighton");
    expect(body).toContain("4 courses");
    expect(body).toContain("Accreditations listed by the school");
    expect(body).not.toMatch(/verified|accredited by/i);
  });

  it("says nothing about accreditations when the school lists none, and has no price", () => {
    const { body } = announceSchool({ ...facts, accreditations: [] }, "en");
    expect(body).not.toContain("Accreditations");
    expect(body).not.toMatch(/[$€£]|\bfrom \d/);
  });

  it("counts courses in correct Arabic and uses the site's brand spelling", () => {
    const at = (n: number) =>
      announceSchool({ ...facts, publishedCourses: n }, "ar").body;
    expect(at(1)).toContain("دورة واحدة");
    expect(at(2)).toContain("دورتان");
    expect(at(4)).toContain("4 دورات");
    expect(at(11)).toContain("11 دورة");
    expect(at(4)).toContain("بريدج نولدج");
    expect(at(4)).not.toContain("نوليدج");
    expect(at(4)).toContain("المعهد");
  });

  it("says 1 course in the singular", () => {
    expect(
      announceSchool({ ...facts, publishedCourses: 1 }, "en").body,
    ).toContain("1 course listed");
  });

  it("stays within the stored limits however long the input", () => {
    const long = "x".repeat(500);
    const { title, body } = announceSchool(
      { ...facts, name: long, accreditations: Array(5).fill(long) },
      "en",
    );
    expect(title.length).toBeLessThanOrEqual(MARKETING_LIMITS.title);
    expect(body.length).toBeLessThanOrEqual(MARKETING_LIMITS.body);
  });
});

describe("transitions", () => {
  it("moves draft to approved or rejected, approved to published or rejected, and no further", () => {
    expect(canTransitionMarketing("draft", "approved")).toBe(true);
    expect(canTransitionMarketing("draft", "rejected")).toBe(true);
    expect(canTransitionMarketing("approved", "published")).toBe(true);
    expect(canTransitionMarketing("approved", "rejected")).toBe(true);
  });

  it("never posts a draft that was not approved, and never leaves a final state", () => {
    expect(canTransitionMarketing("draft", "published")).toBe(false);
    expect(canTransitionMarketing("approved", "draft")).toBe(false);
    for (const final of ["published", "rejected"] as const) {
      for (const to of [
        "draft",
        "approved",
        "published",
        "rejected",
      ] as const) {
        expect(canTransitionMarketing(final, to), `${final} -> ${to}`).toBe(
          false,
        );
      }
    }
  });

  it("lets only a draft be edited", () => {
    expect(canEditMarketing("draft")).toBe(true);
    expect(canEditMarketing("approved")).toBe(false);
  });
});

describe("isMarketingStale", () => {
  const now = new Date("2026-10-13T12:00:00Z");
  it("is stale after the limit and not before", () => {
    const at = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
    expect(isMarketingStale(at(MARKETING_LIMITS.staleHours), now)).toBe(false);
    expect(isMarketingStale(at(MARKETING_LIMITS.staleHours + 1), now)).toBe(
      true,
    );
  });
});
