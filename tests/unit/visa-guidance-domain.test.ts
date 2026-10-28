import { describe, expect, it } from "vitest";

import {
  VISA_KEY_PREFIX,
  VISA_NOTICE,
  VISA_STALE_DAYS,
  isVisaArticleKey,
  isVisaArticleStale,
  visaOutcome,
  visaReviewReasons,
} from "@/server/domain/visa-guidance";

describe("isVisaArticleKey", () => {
  it("accepts only keys that start with the visa prefix", () => {
    expect(isVisaArticleKey(`${VISA_KEY_PREFIX}student-funds`)).toBe(true);
    expect(isVisaArticleKey("how-to-get-a-visa")).toBe(false);
    expect(isVisaArticleKey("a-visa-guide")).toBe(false);
  });
});

describe("visaReviewReasons", () => {
  it("hands a refusal or enforcement matter to a person, in either language", () => {
    for (const question of [
      "My visa was refused, what now?",
      "I was rejected twice",
      "Can I appeal the decision?",
      "I overstayed by a week",
      "Am I at risk of deportation?",
      "هل يمكنني الاستئناف بعد رفض التأشيرة؟",
      "تم ترحيلي سابقا",
    ]) {
      expect(visaReviewReasons(question), question).toContain(
        "refusal_or_enforcement",
      );
    }
  });

  it("hands a request for legal advice to a person, in either language", () => {
    for (const question of [
      "Do I need a lawyer?",
      "Can you give me legal advice on my case?",
      "هل أحتاج إلى محامي؟",
    ]) {
      expect(visaReviewReasons(question), question).toContain("legal_advice");
    }
  });

  it("lets ordinary questions through", () => {
    for (const question of [
      "What documents does a student visa need?",
      "How much money must I show?",
      "ما هي مستندات تأشيرة الطالب؟",
    ]) {
      expect(visaReviewReasons(question), question).toEqual([]);
    }
  });
});

describe("visaOutcome", () => {
  it("answers only when a source matched and no person is needed", () => {
    expect(visaOutcome(1, [])).toBe("answered");
    expect(visaOutcome(0, [])).toBe("no_source");
    expect(visaOutcome(2, ["legal_advice"])).toBe("needs_person");
    expect(visaOutcome(0, ["refusal_or_enforcement"])).toBe("needs_person");
  });
});

describe("isVisaArticleStale", () => {
  const now = new Date("2026-10-13T00:00:00Z");
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
  it("is stale only after the limit", () => {
    expect(isVisaArticleStale(daysAgo(VISA_STALE_DAYS), now)).toBe(false);
    expect(isVisaArticleStale(daysAgo(VISA_STALE_DAYS + 1), now)).toBe(true);
    expect(isVisaArticleStale(daysAgo(1), now)).toBe(false);
  });
});

describe("VISA_NOTICE", () => {
  it("says it is general information and that Bridge Knowledge is no authority, in both languages", () => {
    expect(VISA_NOTICE.en).toMatch(/not legal or immigration advice/i);
    expect(VISA_NOTICE.en).toMatch(/not a government authority/i);
    expect(VISA_NOTICE.ar).toMatch(/[؀-ۿ]/);
    expect(VISA_NOTICE.ar).toMatch(/ليست جهة حكومية/);
  });

  it("promises nothing about a visa outcome", () => {
    expect(VISA_NOTICE.en).not.toMatch(/guarantee|approved|we will get/i);
  });
});
