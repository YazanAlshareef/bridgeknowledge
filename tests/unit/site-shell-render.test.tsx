import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { NotFoundView } from "@/components/ui/not-found-view";
import { PageSkeleton, ResultsSkeleton } from "@/components/ui/page-skeleton";
import { SiteFooter } from "@/components/ui/site-footer";
import {
  SiteHeaderView,
  type SiteHeaderViewProps,
} from "@/components/ui/site-header-view";
import { SkipLink } from "@/components/ui/skip-link";
import { SITE_COPY } from "@/components/ui/site-copy";

// The language switch reads the path and the sign-out button the router; both
// only exist inside a mounted app, so they are stood in for here.
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const render = (element: ReactElement) => renderToStaticMarkup(element);
/** The markup React writes for a string: the apostrophe is escaped. */
const escaped = (text: string) => text.replaceAll("'", "&#x27;");

const catalogue: SiteHeaderViewProps["catalogue"] = {
  countries: [
    {
      code: "gb",
      slug: "united-kingdom",
      nameEn: "United Kingdom",
      nameAr: "المملكة المتحدة",
      schoolCount: 3,
      cities: [
        {
          id: "c1",
          slug: "london",
          nameEn: "London",
          nameAr: "لندن",
          schoolCount: 2,
        },
      ],
    },
  ],
  courseTypes: ["general_english", "business_english"],
};

function header(overrides: Partial<SiteHeaderViewProps> = {}) {
  return render(
    <SiteHeaderView
      locale="en"
      catalogue={catalogue}
      role={null}
      savedCount={null}
      hasUnread={false}
      {...overrides}
    />,
  );
}

describe("SkipLink", () => {
  it("targets #main, in both languages, and only shows on focus", () => {
    const en = render(<SkipLink locale="en" />);
    expect(en).toContain('href="#main"');
    expect(en).toContain("Skip to content");
    expect(en).toContain("sr-only");
    expect(en).toContain("focus:not-sr-only");
    expect(en).toContain("focus:z-50");
    const ar = render(<SkipLink locale="ar" />);
    expect(ar).toContain("انتقل إلى المحتوى");
  });
});

describe("SiteFooter", () => {
  it("is an ink band and carries the compliance line and the year", () => {
    const html = render(<SiteFooter locale="en" />);
    expect(html).toContain("bg-band");
    expect(html).toContain("text-band-ink");
    expect(html).toContain(escaped(SITE_COPY.en.footerCompliance));
    expect(html).toContain(`© ${new Date().getFullYear()} Bridge Knowledge`);
    expect(html).toContain('href="/schools"');
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/register"');
    // The language switch, drawn for a dark band.
    expect(html).toContain("عربي");
  });

  it("renders in Arabic with the Arabic compliance line", () => {
    const html = render(<SiteFooter locale="ar" />);
    expect(html).toContain(escaped(SITE_COPY.ar.footerCompliance));
    expect(html).toContain("بريدج نولدج");
    expect(html).toContain("English");
  });
});

describe("NotFoundView", () => {
  it("says what happened in English and offers two ways out", () => {
    const html = render(<NotFoundView locale="en" />);
    expect(html).toContain("404");
    expect(html).toContain(escaped("We couldn't find that page"));
    expect(html).toContain('id="main"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('href="/schools"');
    expect(html).toContain("Find a school");
    expect(html).toContain("Go home");
  });

  it("says it in Arabic", () => {
    const html = render(<NotFoundView locale="ar" />);
    expect(html).toContain("ما لقينا هذه الصفحة");
    expect(html).toContain("ابحث عن معهد");
    expect(html).toContain('href="/"');
  });
});

describe("skeletons", () => {
  it("PageSkeleton is a busy region with a spoken status and a target for the skip link", () => {
    const en = render(<PageSkeleton locale="en" />);
    expect(en).toContain('id="main"');
    expect(en).toContain('aria-busy="true"');
    expect(en).toContain('role="status"');
    expect(en).toContain("Loading…");
    expect(render(<PageSkeleton locale="ar" />)).toContain("جارٍ التحميل…");
  });

  it("ResultsSkeleton draws six cards and a filter column", () => {
    const html = render(<ResultsSkeleton locale="en" />);
    expect(html).toContain('aria-busy="true"');
    expect((html.match(/data-skeleton-card/g) ?? []).length).toBe(6);
    expect(html).toContain("data-skeleton-filters");
  });
});

describe("SiteHeaderView", () => {
  it("signed out: sign in and create account, no saved link, no account menu", () => {
    const html = header();
    expect(html).toContain('href="/login"');
    expect(html).toContain("Sign in");
    expect(html).toContain('href="/register"');
    expect(html).toContain("Create account");
    expect(html).not.toContain('href="/compare"');
    expect(html).not.toContain("Sign out");
  });

  it("is sticky on translucent paper, 64px tall, with a hairline", () => {
    const html = header();
    expect(html).toContain("sticky");
    expect(html).toContain("bg-paper/85");
    expect(html).toContain("backdrop-blur");
    expect(html).toContain("border-line");
    expect(html).toContain("h-16");
    expect(html).toContain("text-ink");
  });

  it("does not put the blur on the header itself, which would trap the fixed mobile panel", () => {
    const html = header();
    const opening = html.match(/<header[^>]*>/)![0];
    expect(opening).not.toContain("backdrop-blur");
  });

  it("links the catalogue's destinations and courses (no dead ends)", () => {
    const html = header();
    expect(html).toContain("/schools?country=gb");
    expect(html).toContain("/schools?country=gb&amp;city=london");
    expect(html).toContain("/schools?courseType=general_english");
    expect(html).toContain("All destinations");
  });

  it("does not link a How it works page until it exists", () => {
    expect(header()).not.toContain("/how-it-works");
  });

  it("signed in as a student: saved link to /compare named with its count", () => {
    const html = header({ role: "student", savedCount: 3 });
    expect(html).toContain('href="/compare"');
    expect(html).toContain('aria-label="Saved schools, 3"');
    expect(html).toContain("tabular-nums");
    expect(html).toContain("Sign out");
    expect(html).toContain('href="/dashboard"');
    expect(html).not.toContain('href="/login"');
  });

  it("shows the heart without a number when nothing is saved", () => {
    const html = header({ role: "parent", savedCount: 0 });
    expect(html).toContain('aria-label="Saved schools"');
    expect(html).not.toContain("Saved schools, 0");
  });

  it("names the saved link in Arabic", () => {
    const html = header({ locale: "ar", role: "student", savedCount: 2 });
    expect(html).toContain('aria-label="المعاهد المحفوظة، 2"');
  });

  it("a school account sees no saved link and its own home", () => {
    const html = header({ role: "school", savedCount: null });
    expect(html).not.toContain('href="/compare"');
    expect(html).toContain('href="/school"');
  });

  it("an administrator's home is the claims queue", () => {
    const html = header({ role: "admin" });
    expect(html).toContain('href="/admin/claims"');
    expect(html).toContain("School claims");
  });

  it("marks unread messages on the account trigger, with a spoken note", () => {
    const quiet = header({ role: "student", savedCount: 0 });
    expect(quiet).not.toContain("New messages");
    const loud = header({ role: "student", savedCount: 0, hasUnread: true });
    expect(loud).toContain("New messages");
    expect(loud).toContain("sr-only");
    const ar = header({
      locale: "ar",
      role: "student",
      savedCount: 0,
      hasUnread: true,
    });
    expect(ar).toContain("رسائل جديدة");
  });

  it("the mobile menu is a native details, so it works without JavaScript", () => {
    const html = header();
    expect(html).toMatch(/<details[^>]*lg:hidden/);
    // The panel is fixed under the 64px header and fills the screen below it.
    const panel = html.match(/<div class="([^"]*)fixed([^"]*)">/)!;
    for (const cls of ["inset-x-0", "top-16", "bottom-0", "overflow-y-auto"]) {
      expect(panel[0]).toContain(cls);
    }
    expect(html).toContain('aria-label="Menu"');
  });
});

describe("the shell uses only the current token names", () => {
  const files = [
    "skip-link.tsx",
    "site-header.tsx",
    "site-header-view.tsx",
    "mobile-nav.tsx",
    "site-footer.tsx",
    "not-found-view.tsx",
    "page-skeleton.tsx",
    "locale-toggle.tsx",
    "sign-out-button.tsx",
    "error-notice.tsx",
  ];
  const LEGACY =
    /\b(bg-primary|text-primary|border-border-subtle|rounded-token|bg-surface-raised|bg-surface-muted|text-ink-inverted|bg-primary-hover|bg-primary-subtle)\b/;

  for (const file of files) {
    it(`${file} has no legacy alias and no left/right utilities`, () => {
      const source = readFileSync(
        join(process.cwd(), "src/components/ui", file),
        "utf8",
      );
      expect(source).not.toMatch(LEGACY);
      expect(source).not.toMatch(/\b(ml|mr|pl|pr|left|right)-\d/);
      expect(source).not.toMatch(/\btext-(left|right)\b/);
    });
  }
});
