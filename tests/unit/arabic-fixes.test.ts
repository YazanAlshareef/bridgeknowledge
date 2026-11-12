/**
 * Behaviour tests for the Arabic fixes of Wave 3, step 4: each class of fix has
 * a test that fails if the old wording or the old shape comes back. They read
 * the copy the product ships, not the style rules (those are in
 * `arabic-style.test.ts`).
 */
import { describe, expect, it } from "vitest";

import { ADVISOR_COPY } from "@/components/advisor/advisor-copy";
import { AGENTS_COPY } from "@/components/admin/agents/agents-copy";
import { AUTH_COPY } from "@/components/auth/auth-copy";
import { DASHBOARD_COPY } from "@/components/dashboard/dashboard-copy";
import { DISCOVERY_COPY } from "@/components/discovery/search-copy";
import { SCHOOL_COPY } from "@/components/discovery/school-copy";
import {
  APPLICATION_STATUS_LABEL,
  STAGE_LABEL,
} from "@/components/journey/journey-labels";
import { JOURNEY_COPY } from "@/components/journey/journey-copy";
import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import { draftCheckIn } from "@/server/domain/student-care";
import { PLANNED_AI_AGENTS as AI_AGENT_DEFINITIONS } from "@/server/domain/ai-agents";

import { allArabicStrings } from "./arabic-corpus";

const COUNTS = [1, 2, 3, 10, 11, 99, 100] as const;

describe("counts of the nouns the fixes added go through arabicCount", () => {
  // One row per noun: 1, 2, 3, 10, 11, 99, 100.
  const table: Record<string, string[]> = {
    year: [
      "سنة واحدة",
      "سنتان",
      "3 سنوات",
      "10 سنوات",
      "11 سنة",
      "99 سنة",
      "100 سنة",
    ],
    day: [
      "يوم واحد",
      "يومان",
      "3 أيام",
      "10 أيام",
      "11 يومًا",
      "99 يومًا",
      "100 يوم",
    ],
    decimalPlace: [
      "خانة عشرية واحدة",
      "خانتان عشريتان",
      "3 خانات عشرية",
      "10 خانات عشرية",
      "11 خانة عشرية",
      "99 خانة عشرية",
      "100 خانة عشرية",
    ],
    time: [
      "مرة واحدة",
      "مرتان",
      "3 مرات",
      "10 مرات",
      "11 مرة",
      "99 مرة",
      "100 مرة",
    ],
    approval: [
      "موافقة واحدة",
      "موافقتان",
      "3 موافقات",
      "10 موافقات",
      "11 موافقة",
      "99 موافقة",
      "100 موافقة",
    ],
    agent: [
      "وكيل واحد",
      "وكيلان",
      "3 وكلاء",
      "10 وكلاء",
      "11 وكيلًا",
      "99 وكيلًا",
      "100 وكيل",
    ],
    execution: [
      "تنفيذ واحد",
      "تنفيذان",
      "3 تنفيذات",
      "10 تنفيذات",
      "11 تنفيذًا",
      "99 تنفيذًا",
      "100 تنفيذ",
    ],
    accommodationOption: [
      "خيار سكن واحد",
      "خياران للسكن",
      "3 خيارات سكن",
      "10 خيارات سكن",
      "11 خيار سكن",
      "99 خيار سكن",
      "100 خيار سكن",
    ],
  };

  it.each(Object.entries(table))(
    "%s at 1, 2, 3, 10, 11, 99, 100",
    (noun, expected) => {
      const forms = ARABIC_NOUNS[noun as keyof typeof ARABIC_NOUNS];
      expect(COUNTS.map((n) => arabicCount(n, forms))).toEqual(expected);
    },
  );

  it("writes the oblique dual after a preposition for the new nouns", () => {
    expect(arabicCount(2, ARABIC_NOUNS.year, { oblique: true })).toBe("سنتين");
    expect(arabicCount(2, ARABIC_NOUNS.decimalPlace, { oblique: true })).toBe(
      "خانتين عشريتين",
    );
  });
});

describe("the counted strings that bypassed the helper now use it", () => {
  const ar = DISCOVERY_COPY.ar;

  it("age ranges take «سنوات» for 3 to 10 and «سنة» from 11", () => {
    expect(ar.card.ageRange(6, 10)).toBe("من 6 إلى 10 سنوات");
    expect(ar.card.ageRange(16, 18)).toBe("من 16 إلى 18 سنة");
    expect(ar.card.ageRange(16, null)).toBe("من 16 سنة");
    expect(ar.card.ageRange(null, 10)).toBe("حتى 10 سنوات");
    expect(ar.card.ageRange(null, 2)).toBe("حتى سنتين");
  });

  it("the weeks suffix next to a number is the plural", () => {
    expect(ar.panel.weeksSuffix).toBe("أسابيع");
  });

  it("advisor: «بدون X» counts schools, and a duration counts weeks", () => {
    const { relax } = ADVISOR_COPY.ar.results;
    expect(relax("ميزانيتك", 0)).toContain("لا يوجد معهد");
    expect(relax("ميزانيتك", 1)).toBe("بدون ميزانيتك: معهد واحد.");
    expect(relax("ميزانيتك", 2)).toBe("بدون ميزانيتك: معهدان.");
    expect(relax("ميزانيتك", 11)).toBe("بدون ميزانيتك: 11 معهدًا.");
    const { duration } = ADVISOR_COPY.ar.match;
    expect(duration(2)).toBe("لديه دورات تغطي أسبوعان");
    expect(duration(4)).toBe("لديه دورات تغطي 4 أسابيع");
    expect(duration(12)).toBe("لديه دورات تغطي 12 أسبوعًا");
  });

  it("the agents page counts approvals, agents and executions", () => {
    const { attention, history } = AGENTS_COPY.ar;
    expect(attention.approvals(2)).toBe("موافقتان بانتظار شخص");
    expect(attention.approvals(12)).toBe("12 موافقة بانتظار شخص");
    expect(attention.failed(2)).toBe("آخر تشغيل فشل عند وكيلين");
    expect(attention.failed(5)).toBe("آخر تشغيل فشل عند 5 وكلاء");
    expect(history.results(1)).toBe("تنفيذ واحد");
    expect(history.results(25)).toBe("25 تنفيذًا");
  });

  it("the accommodation counts on the school page", () => {
    const { overview, accommodation } = SCHOOL_COPY.ar;
    expect(overview.offers(3, 2)).toBe("3 دورات وخياران للسكن");
    expect(overview.offers(1, 1)).toBe("دورة واحدة وخيار سكن واحد");
    expect(accommodation.count(2)).toBe("خياران");
    expect(accommodation.count(11)).toBe("11 خيارًا");
  });

  it("the overview sentence isolates each number+noun pair and keeps 'و' outside (Q1)", () => {
    const { overview } = SCHOOL_COPY.ar;
    for (const courses of [1, 2, 3, 4, 10, 11, 100]) {
      for (const accommodations of [0, 1, 2, 3, 6, 10, 11, 25]) {
        const parts = overview.offerParts(courses, accommodations);
        expect(parts.and).toBe("و");
        // No part carries the conjunction, so no digit can be glued to it.
        expect(parts.courses).not.toMatch(/^و/);
        if (accommodations === 0) expect(parts.accommodations).toBeNull();
        else expect(parts.accommodations).not.toMatch(/^و/);
      }
    }
    expect(overview.offerParts(4, 6)).toEqual({
      courses: "4 دورات",
      accommodations: "6 خيارات سكن",
      and: "و",
    });
    expect(overview.offerParts(6, 3).accommodations).toBe("3 خيارات سكن");
    expect(SCHOOL_COPY.en.overview.offerParts(1, 1)).toEqual({
      courses: "1 course",
      accommodations: "1 accommodation option",
      and: "and",
    });
  });

  it("the decimal-places message puts no digit before a dual", () => {
    expect(ar.errors.priceInvalid("1,000", 2)).toContain(
      "بحد أقصى خانتين عشريتين",
    );
    expect(ar.errors.priceInvalid("1,000", 1)).toContain(
      "بحد أقصى خانة عشرية واحدة",
    );
    expect(ar.errors.priceInvalid("1,000", 3)).toContain(
      "بحد أقصى 3 خانات عشرية",
    );
  });
});

describe("the Latin brand is never left inside Arabic text", () => {
  it("no Arabic string spells the brand in Latin (page <title> metadata is Wave 2's and is not Arabic text)", () => {
    const found = allArabicStrings().filter((s) =>
      /Bridge\s+Knowledge/.test(s.text),
    );
    expect(found.map((s) => `${s.file}:${s.line}`)).toEqual([]);
  });

  it("the advisor and support copy write «بريدج نولدج»", () => {
    expect(JSON.stringify(ADVISOR_COPY.ar)).toContain("بريدج نولدج");
    expect(JSON.stringify(ADVISOR_COPY.ar)).not.toContain("Bridge");
  });
});

describe("gender-neutral phrasing where the guide gives an easy form", () => {
  it("the role picker names the account, not the person", () => {
    const roles = Object.values(AUTH_COPY.ar.roles);
    expect(roles).toEqual([
      "حساب طالب",
      "حساب ولي أمر",
      "حساب مستشار تعليمي أو وكالة",
      "حساب معهد",
    ]);
    for (const role of roles) expect(role).not.toMatch(/^أنا/);
  });

  it("signed-in line, call to action and flight line carry no participle", () => {
    const signed = Object.values(DASHBOARD_COPY.ar.roles).map((r) =>
      DASHBOARD_COPY.ar.signedInAs(r),
    );
    for (const line of signed) expect(line).toMatch(/^تم تسجيل دخولك بحساب /);
    expect(JOURNEY_COPY.ar.flyingFrom).toBe("السفر من");
    expect(JOURNEY_COPY.ar.confirmWithdraw).toBe(
      "هل تريد سحب الطلب؟ لا يمكن التراجع بعد ذلك.",
    );
    expect(JOURNEY_COPY.ar.confirmReject).not.toContain("متأكد");
    expect(ADVISOR_COPY.ar.form.anyLevel).not.toContain("متأكد");
    expect(DISCOVERY_COPY.ar.empty.advisor).not.toContain("متأكد");
  });

  it("a link request names «a parent or guardian», as the English does, not «your guardian»", () => {
    const step = DASHBOARD_COPY.ar.nextStep(
      { kind: "answer_request", target: "family" } as never,
      { role: "student" } as never,
    );
    expect(step.description).toContain("أحد الوالدين أو ولي الأمر");
    expect(step.description).not.toContain("ولي أمرك");
  });
});

describe("the glossary terms replace the colliding ones", () => {
  const RESERVED =
    /مطالب|منتظم|المتقدّم|المتقدم|قدّم قبول|تقديم قبول|رحلتك|اعتماد|معتمد|اعتُمد/;
  // Accreditation (الاعتمادات) and the legal text are the exceptions: the
  // first is a different word with the same root, the second is the lawyer's.
  const strings = allArabicStrings().filter(
    (s) =>
      !s.file.endsWith("legal-copy.ts") &&
      !s.file.endsWith("domain/marketing.ts") &&
      !/الاعتمادات|اعتماد(ات)? (يذكر|حسب)|يذكره المعهد|بيانات اعتماد|اعتمادًا/.test(
        s.text,
      ),
  );

  it("none of the rejected claim, offer, enrolment, applicant, journey and approval words remain", () => {
    const left = strings
      .filter((s) => RESERVED.test(s.text))
      .map((s) => `${s.file}:${s.line} ${s.text}`);
    expect(left.filter((l) => !/ai-agents|runtime-copy/.test(l))).toEqual([]);
  });

  it("the claim, the conditional offer and the enrolled student use the glossary words", () => {
    expect(STAGE_LABEL.ar.flight).toBe("الرحلة الجوية");
    expect(STAGE_LABEL.ar.acceptance).toBe("عرض القبول");
    expect(APPLICATION_STATUS_LABEL.ar.applicant.enrolled).toBe("ملتحق");
    expect(APPLICATION_STATUS_LABEL.ar.school.enrolled).toBe("ملتحق");
    expect(APPLICATION_STATUS_LABEL.ar.school.conditional_offer).toBe(
      "صدر عرض قبول مشروط",
    );
    expect(APPLICATION_STATUS_LABEL.ar.applicant.cancelled).toBe("ملغى");
    expect(JOURNEY_COPY.ar.makeConditionalOffer).toBe("أصدر عرض قبول مشروط");
    expect(JOURNEY_COPY.ar.markEnrolled).toBe("تأكيد التحاق الطالب");
    expect(JOURNEY_COPY.ar.applicantName).toBe("مقدّم الطلب");
    expect(AGENTS_COPY.ar.nav.claims).toBe("طلبات إدارة صفحات المعاهد");
  });

  it("student care names the stages as the journey does", () => {
    const check = draftCheckIn("flight", "blocked_stage", "ar");
    expect(check).toContain("«الرحلة الجوية»");
    expect(check).toContain("مرحبًا");
    for (const stage of [
      "discovery",
      "acceptance",
      "pre_departure",
      "study",
    ] as const) {
      expect(draftCheckIn(stage, "blocked_stage", "ar")).toContain(
        `«${STAGE_LABEL.ar[stage]}»`,
      );
    }
  });

  it("the sales-advisor agent no longer claims to recommend (the English definition is flagged for the owner)", () => {
    const agent = AI_AGENT_DEFINITIONS.find((a) => a.key === "sales-advisor")!;
    expect(agent.purposeAr).not.toMatch(/يقترح|يستشير|يوصي/);
    expect(agent.responsibilitiesAr.join(" ")).not.toMatch(/اقتراح|توصية/);
    expect(AI_AGENT_DEFINITIONS.find((a) => a.key === "visa")!.nameAr).toBe(
      "وكيل إرشادات التأشيرة",
    );
  });
});
