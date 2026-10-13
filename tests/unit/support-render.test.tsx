import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ADMIN_SUPPORT_COPY } from "@/components/admin/support/admin-support-copy";
import { SUPPORT_COPY } from "@/components/support/support-copy";
import { SupportAnswerView } from "@/components/support/SupportAnswerView";
import type { SupportAnswer } from "@/server/services/support-agent.service";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const base: SupportAnswer = {
  executionId: "e1",
  outcome: "answered",
  unavailableReason: null,
  articles: [
    {
      key: "withdraw",
      title: "How to withdraw",
      excerpt: "Open the application and choose Withdraw.",
      score: 8,
      verifiedAt: new Date("2026-10-01T00:00:00Z"),
      sourceUrl: "https://example.test/withdraw",
      sourceNote: null,
    },
  ],
  application: null,
  applicationNote: null,
  humanReview: [],
  canSendToTeam: false,
};

const html = (answer: SupportAnswer, locale: "en" | "ar" = "en") =>
  renderToStaticMarkup(
    <SupportAnswerView answer={answer} question="q" locale={locale} />,
  );

describe("SupportAnswerView", () => {
  it("shows an article with who owns it, when it was checked and where it comes from", () => {
    const out = html(base);
    expect(out).toContain("How to withdraw");
    expect(out).toContain("Checked on 1 Oct 2026");
    expect(out).not.toContain("Support team");
    expect(out).toContain('href="https://example.test/withdraw"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain(SUPPORT_COPY.en.answer.notAnAuthority);
    // An answered question does not push the visitor towards staff.
    expect(out).not.toContain("Send this to our team");
  });

  it("when it cannot answer, says so and offers a person, asking a visitor to make an account", () => {
    const out = html({ ...base, outcome: "needs_person", articles: [] });
    expect(out).toContain(SUPPORT_COPY.en.answer.noAnswer);
    expect(out).toContain(SUPPORT_COPY.en.team.needAccount);
    expect(out).not.toContain("Send this to our team");
  });

  it("offers the send button, with what it sends, to a signed-in person", () => {
    const out = html({
      ...base,
      outcome: "needs_person",
      articles: [],
      canSendToTeam: true,
    });
    expect(out).toContain("Send this to our team");
    expect(out).toContain(SUPPORT_COPY.en.team.consent);
  });

  it("uses the person-needed wording for visas, refunds and the like", () => {
    const out = html({
      ...base,
      outcome: "needs_person",
      humanReview: ["visa"],
    });
    expect(out).toContain(SUPPORT_COPY.en.answer.needsPerson);
  });

  it("shows only the application fields it was given", () => {
    const out = html({
      ...base,
      application: {
        reference: "BK-123",
        status: "under_review",
        currentStage: "application",
        schoolName: "Oak School",
        courseName: "General English",
      },
    });
    expect(out).toContain("BK-123");
    expect(out).toContain("Under review");
    expect(out).toContain("Oak School");
  });

  it("does not say whose application it was when none is shown", () => {
    const out = html({
      ...base,
      articles: [],
      outcome: "needs_person",
      applicationNote: "not_found",
    });
    expect(out).toContain(SUPPORT_COPY.en.answer.notFound);
    expect(out).not.toMatch(/someone else|another (customer|account)/i);
  });

  it("says when support is paused", () => {
    const out = html({
      ...base,
      outcome: "unavailable",
      unavailableReason: "paused",
      articles: [],
    });
    expect(out).toContain(SUPPORT_COPY.en.answer.unavailable.paused);
  });

  it("renders in Arabic", () => {
    expect(html(base, "ar")).toContain(SUPPORT_COPY.ar.answer.heading);
  });
});

describe("copy parity", () => {
  const keys = (value: unknown, path = ""): string[] =>
    typeof value === "object" && value !== null
      ? Object.entries(value).flatMap(([k, v]) => keys(v, `${path}.${k}`))
      : [path];
  it("has an Arabic string for every English one", () => {
    expect(keys(SUPPORT_COPY.ar).sort()).toEqual(keys(SUPPORT_COPY.en).sort());
    expect(keys(ADMIN_SUPPORT_COPY.ar).sort()).toEqual(
      keys(ADMIN_SUPPORT_COPY.en).sort(),
    );
  });
});
