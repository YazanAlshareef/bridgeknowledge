import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ApplicationCard } from "@/components/application/ApplicationCard";
import {
  QuoteBlock,
  QuotedTotalLine,
} from "@/components/application/QuotedTotal";
import { APPLICATION_COPY } from "@/components/application/application-copy";
import { StatusBadge } from "@/components/application/StatusBadge";
import { UnreadBadge } from "@/components/application/UnreadBadge";
import { APPLICATION_STATUS_TONE } from "@/components/application/status-tone";
import { NextStepCard } from "@/components/dashboard/NextStepCard";
import { DASHBOARD_COPY } from "@/components/dashboard/dashboard-copy";
import type {
  NextStep,
  NextStepApplication,
} from "@/components/dashboard/next-step";
import { APPLICATION_STATUS_LABEL } from "@/components/journey/journey-labels";
import { ToastProvider } from "@/components/ui/toast";
import { APPLICATION_STATUSES } from "@/server/domain/enums";

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

const application: NextStepApplication = {
  id: "app-1",
  status: "draft",
  school: { name: "Sliema English School" },
  student: { firstName: "Layla", lastName: "Family" },
};

describe("StatusBadge", () => {
  it("has a tone and both audiences' words for every status", () => {
    for (const status of APPLICATION_STATUSES) {
      expect(APPLICATION_STATUS_TONE[status], status).toBeDefined();
      for (const locale of ["en", "ar"] as const) {
        for (const audience of ["applicant", "school"] as const) {
          expect(
            APPLICATION_STATUS_LABEL[locale][audience][status],
          ).toBeTruthy();
        }
      }
    }
  });

  it("shows the words, and the tone only as a second cue", () => {
    const html = renderToStaticMarkup(
      <StatusBadge status="rejected" label="Not successful" />,
    );
    expect(text(html)).toContain("Not successful");
    expect(html).toContain("bg-danger-subtle");
  });
});

describe("UnreadBadge", () => {
  it("is nothing for zero", () => {
    expect(renderToStaticMarkup(<UnreadBadge count={0} locale="en" />)).toBe(
      "",
    );
  });

  it("says the count in words, with the right plural, in both languages", () => {
    expect(
      text(renderToStaticMarkup(<UnreadBadge count={1} locale="en" />)),
    ).toContain("1 new message");
    expect(
      text(renderToStaticMarkup(<UnreadBadge count={3} locale="en" />)),
    ).toContain("3 new messages");
    expect(
      text(renderToStaticMarkup(<UnreadBadge count={1} locale="ar" />)),
    ).toContain("رسالة جديدة");
    expect(
      text(renderToStaticMarkup(<UnreadBadge count={2} locale="ar" />)),
    ).toContain("رسالتان جديدتان");
    expect(
      text(renderToStaticMarkup(<UnreadBadge count={5} locale="ar" />)),
    ).toContain("5 رسائل جديدة");
  });
});

describe("QuotedTotalLine and QuoteBlock", () => {
  const quoted = { amountMinor: 102000, currency: "GBP", weeks: 4 };

  it("draws the STORED figure in its own currency, with the weeks it covers", () => {
    const line = text(
      renderToStaticMarkup(<QuotedTotalLine quoted={quoted} locale="en" />),
    );
    expect(line).toContain("Quoted total for 4 weeks");
    expect(line).toContain("£1,020.00");
  });

  it("does not claim a unit it does not have", () => {
    const line = text(
      renderToStaticMarkup(
        <QuotedTotalLine
          quoted={{ amountMinor: 50000, currency: "SAR", weeks: null }}
          locale="en"
        />,
      ),
    );
    expect(line).toContain("Quoted total");
    expect(line).not.toMatch(/week/i);
  });

  it("uses each currency's own exponent and never converts", () => {
    const kwd = text(
      renderToStaticMarkup(
        <QuotedTotalLine
          quoted={{ amountMinor: 250000, currency: "KWD", weeks: 2 }}
          locale="en"
        />,
      ),
    );
    // 250000 fils is 250.000 KWD, not 2,500.00.
    expect(kwd).toMatch(/250\.000/);
    expect(kwd).not.toContain("2,500");
  });

  it("names the currency code and the weeks on the application page's block", () => {
    const block = text(
      renderToStaticMarkup(
        <QuoteBlock label="Quoted total" quoted={quoted} locale="en" />,
      ),
    );
    expect(block).toContain("Quoted total");
    expect(block).toContain("£1,020.00");
    expect(block).toContain("For 4 weeks");
    expect(block).toContain("GBP");
  });

  it("agrees the Arabic weeks with the count, in the oblique case", () => {
    const two = text(
      renderToStaticMarkup(
        <QuotedTotalLine
          quoted={{ amountMinor: 1000, currency: "GBP", weeks: 2 }}
          locale="ar"
        />,
      ),
    );
    expect(two).toContain("لمدة أسبوعين");
    expect(two).not.toContain("أسبوعان");
    const four = text(
      renderToStaticMarkup(
        <QuotedTotalLine
          quoted={{ amountMinor: 1000, currency: "GBP", weeks: 4 }}
          locale="ar"
        />,
      ),
    );
    expect(four).toContain("لمدة 4 أسابيع");
  });
});

describe("the Arabic quote term", () => {
  it("is the same on a card as on the application page", () => {
    const card = text(
      renderToStaticMarkup(
        <QuotedTotalLine
          quoted={{ amountMinor: 1000, currency: "GBP", weeks: 4 }}
          locale="ar"
        />,
      ),
    );
    expect(card).toContain("السعر المعروض");
    expect(card).not.toContain("الإجمالي المعروض");
  });
});

describe("ApplicationCard", () => {
  function card(
    overrides: Partial<Parameters<typeof ApplicationCard>[0]> = {},
  ) {
    // The copy button raises a toast (`useToast`), which needs the provider the
    // root layout supplies.
    return renderToStaticMarkup(
      <ToastProvider locale="en">
        <ApplicationCard
          href="/applications/app-1"
          reference="BK-7F3K9Q"
          title="Sliema English School"
          subtitle="General English 20"
          status="submitted"
          statusLabel="Submitted"
          unread={0}
          quoted={{ amountMinor: 102000, currency: "GBP", weeks: 4 }}
          locale="en"
          {...overrides}
        />
      </ToastProvider>,
    );
  }

  it("says the price is to be confirmed by the school when there is no stored total (EN and AR)", () => {
    expect(text(card({ quoted: null }))).toContain(
      "Price to be confirmed by the school",
    );
    const ar = text(
      renderToStaticMarkup(
        <ToastProvider locale="ar">
          <ApplicationCard
            href="/applications/app-1"
            reference="BK-7F3K9Q"
            title="x"
            subtitle="y"
            status="submitted"
            statusLabel="s"
            unread={0}
            quoted={null}
            locale="ar"
          />
        </ToastProvider>,
      ),
    );
    expect(ar).toContain(APPLICATION_COPY.ar.priceToConfirm);
    // A school viewer is told what to do, not that the school will confirm.
    const school = text(card({ quoted: null, audience: "school" }));
    expect(school).toContain(
      "No total stored: confirm the price with the applicant",
    );
    expect(school).not.toContain("confirmed by the school");
    expect(APPLICATION_COPY.ar.priceToConfirmSchool).toBeTruthy();
    // A draft has no price line at all, and a quoted card keeps its figure.
    expect(text(card({ quoted: null, status: "draft" }))).not.toContain(
      "to be confirmed",
    );
    expect(text(card())).not.toContain("to be confirmed");
  });

  it("is one link on the school's name, named by the reference, school, course, status and quote", () => {
    const html = card({ unread: 2 });
    const links = html.match(/<a\b[^>]*>/g) ?? [];
    expect(links).toHaveLength(1);
    expect(links[0]).toContain('href="/applications/app-1"');
    // The stretched title: the card is still one click target.
    expect(links[0]).toContain("after:absolute");
    expect(links[0]).toContain("after:inset-0");
    // The link's own text is only the title; its accessible name is built from
    // the whole card, as it was when the card was one link.
    const labelledby = links[0]!.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(labelledby, "the link needs aria-labelledby").toBeTruthy();
    const ids = labelledby!.split(" ");
    for (const id of ids) {
      expect(html.match(new RegExp(`id="${id}"`, "g")), id).toHaveLength(1);
    }
    const content = text(html);
    expect(content).toContain("BK-7F3K9Q");
    expect(content).toContain("Sliema English School");
    expect(content).toContain("General English 20");
    expect(content).toContain("Submitted");
    expect(content).toContain("2 new messages");
    expect(content).toContain("Quoted total for 4 weeks");
    expect(content).toContain("£1,020.00");
  });

  it("keeps the reference and the quoted total outside the link, as selectable text", () => {
    const html = card();
    // The link's own text (its attributes name the reference by id, not by text).
    const linkText = text(html.match(/<a\b[^>]*>([\s\S]*?)<\/a>/)![1]);
    expect(linkText.trim()).toBe("Sliema English School");
    for (const needle of ["BK-7F3K9Q", "1,020\\.00"]) {
      expect(
        new RegExp(
          `<(span|p)\\b[^>]*class="[^"]*\\bselect-text\\b[^"]*"[^>]*>(?:(?!</\\1>)[\\s\\S])*${needle}`,
        ).test(html),
        needle,
      ).toBe(true);
    }
  });

  it("offers a copy button for the reference, named for it, above the link", () => {
    const html = card();
    const button = html.match(/<button\b[^>]*>/)?.[0] ?? "";
    expect(button).toContain('aria-label="Copy reference BK-7F3K9Q"');
    expect(button).toContain('type="button"');
    expect(button).toContain("z-10");
  });

  it("makes the copy button a 44px target at every pointer (md, not the dense sm)", () => {
    const button = card().match(/<button\b[^>]*>/)?.[0] ?? "";
    expect(button).toContain("size-11");
    expect(button).not.toContain("size-9");
  });

  it("has the copy words in both languages", () => {
    for (const locale of ["en", "ar"] as const) {
      const copy = APPLICATION_COPY[locale];
      expect(copy.copyReference("BK-1")).toContain("BK-1");
      expect(copy.referenceCopied).toBeTruthy();
      expect(copy.copyFailed).toBeTruthy();
    }
    expect(Object.keys(APPLICATION_COPY.en).sort()).toEqual(
      Object.keys(APPLICATION_COPY.ar).sort(),
    );
  });

  it("names whose application it is only when asked", () => {
    expect(text(card())).not.toContain("For Layla");
    expect(text(card({ forPerson: "For Layla Family" }))).toContain(
      "For Layla Family",
    );
  });

  it("has no quote line and no unread badge when there is nothing to show", () => {
    const content = text(card({ quoted: null }));
    expect(content).not.toContain("Quoted total");
    expect(content).not.toContain("new message");
  });

  it("says a draft's figure is the total when it was started, not a quote", () => {
    const content = text(card({ status: "draft", statusLabel: "Draft" }));
    expect(content).toContain("Total when you started");
    expect(content).toContain("£1,020.00");
    expect(content).not.toContain("Quoted total");
  });

  it("lets a long unbroken name wrap instead of widening the card", () => {
    const html = card({
      title: "Abdulrahmanmohammedabdulazizalshehrialqahtanialsaud",
      forPerson: "For Abdulrahmanmohammedabdulazizalshehrialqahtanialsaud",
    });
    // The card can shrink below its content, and each user-supplied line
    // breaks anywhere.
    expect(html).toContain("min-w-0");
    expect(html.match(/wrap-anywhere/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("has no fixed height and no shadow", () => {
    const html = card();
    expect(html).not.toMatch(/\bh-\d|\bh-\[|min-h-\[|shadow-/);
  });
});

describe("NextStepCard", () => {
  const steps: NextStep[] = [
    { kind: "accept_offer", application },
    { kind: "documents", application },
    { kind: "read_messages", application, unread: 2 },
    { kind: "answer_request", target: "family" },
    { kind: "answer_request", target: "representation" },
    { kind: "submit_draft", application },
    { kind: "continue_journey", application },
    { kind: "conditional_offer", application },
    { kind: "waiting", application },
    { kind: "enrolled", application },
    { kind: "link_student", target: "family" },
    { kind: "link_student", target: "representation" },
    { kind: "find_school", forLinked: false },
    { kind: "find_school", forLinked: true },
  ];

  it("says something, in both languages, for every step and role", () => {
    for (const locale of ["en", "ar"] as const) {
      for (const role of ["student", "parent", "agent"] as const) {
        for (const step of steps) {
          const t = DASHBOARD_COPY[locale].nextStep(step, { role });
          expect(t.title.trim(), `${locale} ${step.kind} title`).not.toBe("");
          expect(t.description.trim(), `${locale} ${step.kind}`).not.toBe("");
          expect(t.cta.trim(), `${locale} ${step.kind} cta`).not.toBe("");
          expect(t.href).toMatch(/^(\/|#)/);
          // Gulf register house rule: no em dashes in Arabic.
          if (locale === "ar") {
            expect(`${t.title}${t.description}${t.cta}`).not.toContain("—");
          }
        }
      }
    }
  });

  it("never uses the words the application list's own text is found by", () => {
    // The dashboard's tests find the status badge by its text and the "For
    // {name}" line by its phrase; a next-step card that said the same would
    // make those ambiguous for a reader as well as for a test.
    for (const role of ["student", "parent", "agent"] as const) {
      for (const step of steps) {
        const t = DASHBOARD_COPY.en.nextStep(step, { role });
        const all = `${t.title} ${t.description} ${t.subject ?? ""}`;
        expect(all, step.kind).not.toMatch(/submitted/i);
        expect(all, step.kind).not.toMatch(/\bfor Layla Family/i);
        expect(all, step.kind).not.toMatch(/wants to (link|represent)/i);
      }
    }
  });

  it("lets a long unbroken name wrap in the subject and the title", () => {
    const long = {
      ...application,
      student: {
        firstName: "Abdulrahmanmohammedabdulazizalshehrialqahtanialsaud",
        lastName: "Alsaud",
      },
    };
    const html = renderToStaticMarkup(
      <NextStepCard
        step={{ kind: "submit_draft", application: long }}
        role="parent"
        locale="en"
      />,
    );
    expect(html.match(/wrap-anywhere/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain("min-w-0");
  });

  it("makes the call to action a link, the page's one primary button", () => {
    const html = renderToStaticMarkup(
      <NextStepCard
        step={{ kind: "accept_offer", application }}
        role="student"
        locale="en"
      />,
    );
    expect(html).toContain('href="/applications/app-1"');
    expect(html).toContain("bg-accent");
    expect(html).not.toContain("<button");
    expect(text(html)).toContain(
      "You have an offer from Sliema English School",
    );
  });

  it("names the person for a parent or an agent, not for a student", () => {
    const parent = renderToStaticMarkup(
      <NextStepCard
        step={{ kind: "submit_draft", application }}
        role="parent"
        locale="en"
      />,
    );
    expect(text(parent)).toContain("Applicant: Layla Family");
    const student = renderToStaticMarkup(
      <NextStepCard
        step={{ kind: "submit_draft", application }}
        role="student"
        locale="en"
      />,
    );
    expect(text(student)).not.toContain("Layla");
    expect(text(student)).toContain("Submit your application");
  });

  it("points a link request at the section it is answered in", () => {
    const html = renderToStaticMarkup(
      <NextStepCard
        step={{ kind: "answer_request", target: "representation" }}
        role="student"
        locale="ar"
      />,
    );
    expect(html).toContain('href="#representation"');
  });
});
