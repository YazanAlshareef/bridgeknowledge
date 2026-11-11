import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { SaveSchoolButton } from "@/components/discovery/SaveSchoolButton";
import { ToastProvider } from "@/components/ui/toast";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const render = (saved: boolean, locale: "en" | "ar") =>
  renderToStaticMarkup(
    <ToastProvider locale={locale}>
      <SaveSchoolButton
        schoolId="s1"
        schoolName="Test School"
        signedIn
        initiallySaved={saved}
        shortlistItemIds={saved ? ["i1"] : []}
        returnTo="/schools/test"
        locale={locale}
      />
    </ToastProvider>,
  );

describe("the labelled save button (item F)", () => {
  it("says 'Save school' unsaved and 'Saved' once saved, in English and Arabic", () => {
    expect(render(false, "en")).toContain("Save school");
    const saved = render(true, "en");
    expect(saved).toContain("Saved");
    expect(saved).not.toContain("Save school");
    expect(saved).not.toContain("aria-pressed");
    expect(render(true, "ar")).toContain("تم الحفظ");
    expect(render(false, "ar")).toContain("احفظ المعهد");
  });
});
