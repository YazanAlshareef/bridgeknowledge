import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  ApplicantOnlyNotice,
  applicantOnlyRestriction,
} from "@/components/discovery/ApplicantOnly";

describe("applicantOnlyRestriction (Q4)", () => {
  it("takes the first sentence when the note starts with 'Only for'", () => {
    expect(
      applicantOnlyRestriction(
        "Only for University of Liverpool applicants. Fees include materials.",
      ),
    ).toBe("Only for University of Liverpool applicants.");
    expect(
      applicantOnlyRestriction(
        "  only for offer holders; apply via the school",
      ),
    ).toBe("only for offer holders; apply via the school");
    expect(applicantOnlyRestriction("Only for Kent applicants")).toBe(
      "Only for Kent applicants",
    );
  });

  it("is null for any other note, a mid-sentence 'only for', or nothing", () => {
    expect(applicantOnlyRestriction(null)).toBeNull();
    expect(applicantOnlyRestriction("")).toBeNull();
    expect(
      applicantOnlyRestriction("Fees are paid only for the weeks booked."),
    ).toBeNull();
    expect(applicantOnlyRestriction("Onlyfor typo")).toBeNull();
    expect(applicantOnlyRestriction("Includes materials.")).toBeNull();
  });
});

describe("ApplicantOnlyNotice", () => {
  const note = "Only for University of Liverpool applicants. Fees extra.";

  it("renders its own visible box in English and Arabic, the sentence as English text", () => {
    const en = renderToStaticMarkup(
      <ApplicantOnlyNotice note={note} locale="en" />,
    );
    expect(en).toContain("Who can apply");
    expect(en).toContain("Only for University of Liverpool applicants.");
    expect(en).not.toContain("Fees extra");
    expect(en).toContain('data-applicant-only=""');
    expect(en).toContain('role="note"');
    const ar = renderToStaticMarkup(
      <ApplicantOnlyNotice note={note} locale="ar" />,
    );
    expect(ar).toContain("من يحق له التقديم");
    expect(ar).toMatch(/lang="en" dir="ltr"[^>]*>Only for University/);
    expect(ar).toContain("بالإنجليزية فقط");
  });

  it("renders nothing for an ordinary note", () => {
    expect(
      renderToStaticMarkup(
        <ApplicantOnlyNotice note="Includes materials." locale="en" />,
      ),
    ).toBe("");
  });
});
