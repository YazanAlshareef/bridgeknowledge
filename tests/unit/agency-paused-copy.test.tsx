import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HowItWorksView } from "@/components/how-it-works/HowItWorksView";
import { SCHOOL_COPY } from "@/components/discovery/school-copy";
import { LEGAL_COPY } from "@/components/legal/legal-copy";
import { AGENCY_SIGN_IN_ENABLED } from "@/server/domain/agency-access";

/**
 * While agency accounts are paused (D-0052), public copy must not offer them:
 * no agents section, no "counsellor or agency can start an application", and
 * the privacy notice says what is true. If the switch is turned back on these
 * stop applying, and the copy needs the agency wording back (docs/TASKS.md).
 */
describe.skipIf(AGENCY_SIGN_IN_ENABLED)("agency accounts are paused", () => {
  it("how it works has no agents section, in either language", () => {
    for (const locale of ["en", "ar"] as const) {
      const html = renderToStaticMarkup(<HowItWorksView locale={locale} />);
      expect(html).not.toContain("For agents");
      expect(html).not.toContain("للمستشارين والوكالات");
      expect(html).not.toMatch(/Parents and agents/);
    }
  });

  it("the apply card does not say an agency can apply", () => {
    for (const locale of ["en", "ar"] as const) {
      expect(SCHOOL_COPY[locale].apply.otherRole).not.toMatch(
        /agency|counsellor|وكالات|مستشار/i,
      );
    }
  });

  it("the privacy notice and terms say agency accounts are paused, not offered", () => {
    const text = JSON.stringify(LEGAL_COPY);
    expect(text).not.toContain(
      "student, parent or guardian, counsellor or agency",
    );
    expect(text).not.toContain("Parents, guardians and agents");
    expect(text).not.toContain("A parent or agent uses their own account");
    expect(text).not.toContain(
      "An agent sees only the applications they start",
    );
    expect(text).toContain("agency accounts are paused");
    expect(text).toContain("حسابات المستشارين والوكالات موقوفة مؤقتاً");
  });
});
