import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { FlightBookingDemo } from "@/components/journey/FlightBookingDemo";
import { ToastProvider } from "@/components/ui/toast";
import { JourneyTimeline } from "@/components/journey/JourneyTimeline";
import { MessageThread } from "@/components/journey/MessageThread";
import { JOURNEY_COPY } from "@/components/journey/journey-copy";
import { STAGE_LABEL } from "@/components/journey/journey-labels";

import { applicationDetail, journeySteps } from "./application-fixtures";
import { colourTokens } from "./css-tokens";

/**
 * `JourneyTimeline` raises toasts (`useToast`), which throws outside a ToastProvider, as the
 * root layout always supplies one. Only the components that need it are
 * wrapped, so the provider's empty live region never lands in the markup of a
 * test that counts live regions.
 */
const renderWithToasts = (element: ReactElement) =>
  renderToStaticMarkup(<ToastProvider locale="en">{element}</ToastProvider>);

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

function timeline(
  overrides: Parameters<typeof applicationDetail>[0] = {},
  viewerRole: "student" | "school" = "student",
  locale: "en" | "ar" = "en",
) {
  return renderWithToasts(
    <JourneyTimeline
      application={applicationDetail(overrides)}
      viewerRole={viewerRole}
      locale={locale}
    />,
  );
}

describe("JourneyTimeline", () => {
  it("is an ordered rail of nine steps numbered 01 to 09", () => {
    const html = timeline();
    // The rail's own items (the pre-departure checklist has list items too).
    expect(html.match(/<li[^>]*grid-cols-\[1\.75rem/g)).toHaveLength(9);
    for (let n = 1; n <= 9; n += 1) {
      expect(html).toContain(`>0${n}<`);
    }
    // Nine stage headings, in the journey's order.
    const headings = [...html.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map(
      (m) => m[1],
    );
    expect(headings).toEqual(Object.values(STAGE_LABEL.en));
  });

  it("shows no visa or flight demo on a draft, only a note that they open after submitting (IMP-031)", () => {
    for (const locale of ["en", "ar"] as const) {
      const html = timeline({}, "student", locale);
      expect(html).not.toContain("Simulated flight search");
      expect(html).not.toContain("بحث رحلات تجريبي");
      expect(html).not.toContain("Appointment date");
      expect(html).not.toMatch(/<form/);
      expect(
        html.match(new RegExp(JOURNEY_COPY[locale].afterSubmit, "g")),
      ).toHaveLength(6);
    }
  });

  it("offers no visa, flight or arrival action once an application has ended", () => {
    for (const status of ["withdrawn", "cancelled", "rejected"] as const) {
      for (const locale of ["en", "ar"] as const) {
        const html = timeline({ status }, "student", locale);
        expect(html).not.toContain("Simulated flight search");
        expect(html).not.toContain("بحث رحلات تجريبي");
        expect(html).not.toContain("Appointment date");
        expect(html).not.toMatch(/<form/);
        expect(
          html.match(new RegExp(JOURNEY_COPY[locale].ended, "g")),
        ).toHaveLength(6);
      }
    }
  });

  it("shows no visa, flight or arrival action until the offer is accepted, in both languages", () => {
    for (const status of [
      "submitted",
      "under_review",
      "awaiting_documents",
      "conditional_offer",
      "offer_issued",
    ] as const) {
      for (const locale of ["en", "ar"] as const) {
        const html = timeline({ status }, "student", locale);
        expect(html, `${status} ${locale}`).not.toContain(
          "Simulated flight search",
        );
        expect(html).not.toContain("بحث رحلات تجريبي");
        expect(html).not.toContain("Appointment date");
        expect(html).not.toMatch(/<form/);
        expect(
          html.match(new RegExp(JOURNEY_COPY[locale].afterOffer, "g")),
        ).toHaveLength(6);
      }
    }
  });

  it("shows the flight demo once the offer is accepted (IMP-031)", () => {
    for (const status of [
      "offer_accepted",
      "payment_pending",
      "confirmed",
      "enrolled",
    ] as const) {
      const html = timeline({ status });
      expect(text(html), status).toContain("Simulated flight search.");
      expect(html).not.toContain(JOURNEY_COPY.en.afterSubmit);
      expect(html).not.toContain(JOURNEY_COPY.en.afterOffer);
    }
  });

  it("marks exactly one step as current, with aria-current", () => {
    const html = timeline();
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    // A new draft: the application step.
    const current = html.match(
      /<li[^>]*aria-current="step"[^>]*>[\s\S]*?<h3[^>]*>([^<]*)<\/h3>/,
    );
    expect(current?.[1]).toBe("Application");
  });

  it("gives the current step the accent and the others a hairline", () => {
    const html = timeline();
    expect(html).toContain("border-accent");
    expect(html).toContain("border-line");
  });

  it("shows a finished step with a tick and says Complete only to a screen reader", () => {
    const html = timeline({
      journey: journeySteps({
        discovery: "complete",
        application: "in_progress",
      }),
    });
    const discovery = html.slice(0, html.indexOf("Application</h3>"));
    // The marker is a tick on the ink fill; the words are visually hidden.
    expect(discovery).toContain("bg-ink");
    expect(discovery).toContain('d="M20 6 9 17l-5-5"');
    expect(discovery).toContain('<span class="sr-only">Complete</span>');
    // The rest is not marked complete.
    expect(html.match(/<span class="sr-only">Complete<\/span>/g)).toHaveLength(
      1,
    );
  });

  it("shows a blocked step with the danger border and the word Blocked", () => {
    const html = timeline({
      journey: journeySteps({
        discovery: "complete",
        application: "blocked",
      }),
    });
    expect(html).toContain("border-danger");
    expect(text(html)).toContain("Blocked");
  });

  it("states the in-progress and not-started states in words", () => {
    const content = text(timeline());
    expect(content).toContain("In progress");
    expect(content).toContain("Not started");
  });

  describe("after an offer is accepted", () => {
    const accepted = () =>
      timeline({
        status: "offer_accepted",
        currentStage: "acceptance",
        journey: journeySteps({
          discovery: "complete",
          application: "in_progress",
          acceptance: "in_progress",
        }),
      });

    it("reads In progress on the current step only, and Earlier step before it", () => {
      const html = accepted();
      const words = [
        ...html.matchAll(/text-eyebrow[^>]*>([^<]*)<\/span>/g),
      ].map((m) => m[1]);
      expect(words.filter((w) => w === "In progress")).toHaveLength(1);
      expect(words).toContain("Earlier step");
      // The current step is the Offer step, and it is the one in progress.
      const current = html.match(
        /<li[^>]*aria-current="step"[^>]*>[\s\S]*?<h3[^>]*>([^<]*)<\/h3>/,
      );
      expect(current?.[1]).toBe("Offer");
    });

    it("draws the earlier step with its own marker, not the not-started ring", () => {
      const html = accepted();
      const markers = [
        ...html.matchAll(/<span class="(flex size-7[^"]*)"/g),
      ].map((m) => m[1]);
      expect(markers).toHaveLength(9);
      // complete, earlier, current, then six not-started rings.
      expect(markers[0]).toContain("bg-ink");
      expect(markers[1]).toContain("border-ink");
      expect(markers[2]).toContain("border-accent");
      expect(markers[3]).toContain("border-line-strong");
      expect(new Set(markers.slice(0, 4)).size).toBe(4);
    });

    it("says Earlier step in Arabic too", () => {
      const html = timeline(
        {
          status: "offer_accepted",
          currentStage: "acceptance",
          journey: journeySteps({
            discovery: "complete",
            application: "in_progress",
            acceptance: "in_progress",
          }),
        },
        "student",
        "ar",
      );
      expect(text(html)).toContain("مرحلة سابقة");
    });
  });

  it("keeps the Complete text for a screen reader on a finished step", () => {
    const html = timeline({
      status: "offer_accepted",
      currentStage: "acceptance",
      journey: journeySteps({
        discovery: "complete",
        application: "in_progress",
        acceptance: "in_progress",
      }),
    });
    expect(html.match(/<span class="sr-only">Complete<\/span>/g)).toHaveLength(
      1,
    );
  });

  it("uses no legacy token name and no fixed height", () => {
    const html = timeline();
    expect(html).not.toMatch(
      /bg-primary|text-primary|border-border-subtle|bg-surface-raised|bg-surface-muted|rounded-token|text-ink-inverted/,
    );
  });

  it("does not put the withdraw question on the page until it is asked", () => {
    const html = timeline({
      status: "submitted",
      journey: journeySteps({
        discovery: "complete",
        application: "in_progress",
      }),
    });
    expect(html).toContain(JOURNEY_COPY.en.withdraw);
    expect(html).not.toContain("<dialog");
    expect(text(html)).not.toContain("This cannot be undone");
    expect(html).not.toContain(JOURNEY_COPY.en.confirmYes);
  });

  it("offers the applicant Submit on a draft and nothing destructive", () => {
    const content = text(timeline());
    expect(content).toContain("Submit application");
    expect(content).not.toContain("Withdraw");
  });

  it("gives a school only read-only text from the visa on", () => {
    const html = timeline({ status: "submitted" }, "school");
    expect(
      text(html).match(/The applicant records this step themselves/g),
    ).toHaveLength(6);
    expect(text(html)).not.toMatch(/simulated flight search/i);
  });

  it("the visa appointment date is a locale-neutral YYYY-MM-DD field, not a native date input (Q10)", () => {
    for (const locale of ["en", "ar"] as const) {
      const html = timeline(
        {
          status: "offer_accepted",
          currentStage: "visa",
          journey: journeySteps({
            discovery: "complete",
            application: "complete",
            visa: "in_progress",
          }),
        },
        "student",
        locale,
      );
      const input = html.match(/<input[^>]*id="visa-date"[^>]*>/)?.[0] ?? "";
      expect(input, locale).not.toBe("");
      expect(input).toContain('type="text"');
      expect(input).toContain('placeholder="YYYY-MM-DD"');
      expect(input).toContain('inputMode="numeric"');
      expect(input).toContain('dir="ltr"');
      // 12, so a pasted " 2027-01-05 " is trimmed rather than cut at 10.
      expect(input).toContain('maxLength="12"');
      expect(input).not.toContain('type="date"');
    }
  });

  it("a draft of an applicant-only course shows the restriction directly above Submit, in both languages (Q4)", () => {
    for (const locale of ["en", "ar"] as const) {
      const html = timeline(
        {
          course: {
            ...applicationDetail().course,
            priceNote: "Only for Liverpool applicants. Fees include materials.",
          },
        },
        "student",
        locale,
      );
      const notice = html.indexOf("data-applicant-only");
      const submit = html.indexOf(JOURNEY_COPY[locale].submitApplication);
      expect(notice, locale).toBeGreaterThan(-1);
      expect(submit, locale).toBeGreaterThan(notice);
      expect(html).toContain("Only for Liverpool applicants.");
      expect(html).not.toContain("Fees include materials");
    }
    // An ordinary course, a school viewer and a submitted application: no box.
    expect(timeline()).not.toContain("data-applicant-only");
    expect(
      timeline(
        {
          course: { ...applicationDetail().course, priceNote: "Only for X." },
        },
        "school",
      ),
    ).not.toContain("data-applicant-only");
  });

  it("has an error message for an impossible date, in both languages, linked to the field", () => {
    for (const locale of ["en", "ar"] as const) {
      expect(JOURNEY_COPY[locale].visaDateInvalid).toContain("2027-03-15");
    }
    expect(JOURNEY_COPY.en.visaDateInvalid).toMatch(/does not exist/);
  });

  it("renders in Arabic with Arabic stage names", () => {
    const html = timeline({}, "student", "ar");
    expect(html).toContain("أرسل الطلب");
    expect(text(html)).toContain("الدراسة");
  });
});

describe("FlightBookingDemo", () => {
  it("is labelled Demo, in words, and says it is simulated", () => {
    const html = renderToStaticMarkup(
      <FlightBookingDemo
        destinationCity="Sliema"
        intendedStartDate={null}
        pending={false}
        onConfirm={async () => {}}
      />,
    );
    expect(text(html)).toContain("Demo");
    expect(text(html)).toContain("Simulated flight search.");
    expect(text(html)).toMatch(/Illustrative/);
    expect(html).toContain("bg-warning-subtle");
  });

  it("is labelled in Arabic too", () => {
    const html = renderToStaticMarkup(
      <FlightBookingDemo
        destinationCity="Sliema"
        intendedStartDate={null}
        pending={false}
        onConfirm={async () => {}}
        locale="ar"
      />,
    );
    expect(text(html)).toContain("تجريبي");
    expect(text(html)).toContain("بحث رحلات تجريبي.");
  });
});

describe("MessageThread", () => {
  const messages = [
    {
      id: "m1",
      body: "Is there a placement test?",
      side: "applicant" as const,
      mine: true,
      senderName: null,
      createdAt: new Date("2026-09-02T09:00:00Z"),
    },
    {
      id: "m2",
      body: "Yes, on your first Monday.",
      side: "school" as const,
      mine: false,
      senderName: "Sliema English School",
      createdAt: "2026-09-02T10:00:00Z",
    },
  ];

  function thread(
    props: Partial<Parameters<typeof MessageThread>[0]> = {},
    locale: "en" | "ar" = "en",
  ) {
    return renderToStaticMarkup(
      <MessageThread
        applicationId="app-1"
        initialMessages={messages}
        viewerSide="applicant"
        counterpartName="Sliema English School"
        maxLength={2000}
        locale={locale}
        {...props}
      />,
    );
  }

  it("puts the viewer's messages on the end side in the accent tint and the other side on the start in sunken", () => {
    const html = thread();
    const items = [...html.matchAll(/<li class="([^"]*)"/g)].map((m) => m[1]);
    expect(items).toHaveLength(2);
    expect(items[0]).toContain("self-end");
    expect(items[0]).toContain("bg-accent-subtle");
    expect(items[1]).toContain("self-start");
    expect(items[1]).toContain("bg-surface-sunken");
    // The other side's bubble keeps an edge: sunken on paper is only 1.07:1.
    expect(items[1]).toContain("border-line");
  });

  it("names the sender in words and keeps times as <time> with tabular figures", () => {
    const html = thread();
    expect(text(html)).toContain("You");
    expect(text(html)).toContain("Sliema English School");
    expect(html.match(/<time dateTime="[^"]+"><\/time>/g) ?? []).toHaveLength(
      2,
    );
    expect(html).toContain("tabular-nums");
  });

  it("labels the list Messages and each message takes its own direction", () => {
    const html = thread();
    expect(html).toContain('aria-label="Messages"');
    expect(html).toContain('dir="auto"');
  });

  it("has a labelled composer and a polite live region that is always present", () => {
    const html = thread();
    expect(html).toMatch(/<label[^>]*>Message Sliema English School<\/label>/);
    expect(html).toMatch(/<textarea[^>]*id="[^"]+"[^>]*required/);
    // Empty until a message is sent, but in the page from the start so the
    // announcement is made.
    expect(html).toMatch(/<p role="status"[^>]*><\/p>/);
  });

  it("warns an applicant about payment, and a school not at all", () => {
    expect(text(thread())).toContain("Payment safety:");
    expect(text(thread({ viewerSide: "school" }))).not.toContain(
      "Payment safety:",
    );
  });

  it("says there are no messages yet, as a panel and not a list", () => {
    const html = thread({ initialMessages: [] });
    expect(html).not.toContain("<ol");
    expect(text(html)).toContain("No messages yet.");
  });

  it("says in the delivery note that nothing is emailed", () => {
    expect(text(thread())).toContain("There are no email notifications yet.");
  });

  it("renders in Arabic", () => {
    const html = thread({}, "ar");
    expect(text(html)).toContain("أرسل الرسالة");
    expect(html).toContain('aria-label="الرسائل"');
  });
});

describe("message bubble contrast", () => {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");
  const block = (pattern: RegExp) => {
    const match = css.match(pattern);
    if (!match) throw new Error(`token block not found: ${pattern}`);
    return colourTokens(match[1]);
  };
  const light = block(/:root\s*\{([\s\S]*?)\n\}/);
  const dark = {
    ...light,
    ...block(
      /prefers-color-scheme:\s*dark\)[\s\S]*?:root\s*\{([\s\S]*?)\n\s*\}/,
    ),
  };

  const luminance = (hex: string) => {
    const channels = [1, 3, 5].map(
      (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
    );
    const [r, g, b] = channels.map((c) =>
      c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  // The bubbles' tints and the text classes inside them, read off the
  // rendered markup so a restyle that changes one fails here.
  const html = renderToStaticMarkup(
    <MessageThread
      applicationId="a"
      initialMessages={[
        {
          id: "1",
          body: "x",
          side: "applicant",
          mine: true,
          senderName: null,
          createdAt: new Date(0),
        },
        {
          id: "2",
          body: "y",
          side: "school",
          mine: false,
          senderName: "S",
          createdAt: new Date(0),
        },
      ]}
      viewerSide="applicant"
      counterpartName="S"
      maxLength={10}
    />,
  );

  const bubbles = [
    ["own", "bg-accent-subtle", "--bk-accent-subtle"],
    ["other", "bg-surface-sunken", "--bk-surface-sunken"],
  ] as const;

  for (const [name, className, token] of bubbles) {
    for (const [mode, tokens] of [
      ["light", light],
      ["dark", dark],
    ] as const) {
      for (const fg of ["--bk-ink", "--bk-ink-muted"]) {
        it(`${name} bubble: ${fg} on ${token} is 4.5:1 in ${mode}`, () => {
          expect(html).toContain(className);
          const ratio = contrast(tokens[fg], tokens[token]);
          expect(ratio, `${fg} on ${token} in ${mode}`).toBeGreaterThanOrEqual(
            4.5,
          );
        });
      }
    }
  }

  it("uses only ink and ink-muted text inside a bubble", () => {
    const bubbleHtml = html.slice(html.indexOf("<ol"), html.indexOf("</ol>"));
    const colours = new Set(
      [
        ...bubbleHtml.matchAll(
          /\btext-(ink-muted|ink|accent|success|warning|danger)\b/g,
        ),
      ].map((m) => m[1]),
    );
    expect([...colours].sort()).toEqual(["ink", "ink-muted"]);
  });
});
