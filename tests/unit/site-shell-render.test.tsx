import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { NotFoundView } from "@/components/ui/not-found-view";
import { PageSkeleton, ResultsSkeleton } from "@/components/ui/page-skeleton";
import { SiteFooter, type SiteFooterViewer } from "@/components/ui/site-footer";
import {
  SiteHeaderView,
  type SiteHeaderViewProps,
} from "@/components/ui/site-header-view";
import { LocaleAnnouncer } from "@/components/ui/locale-announcer";
import { SkipLink } from "@/components/ui/skip-link";
import { SITE_COPY } from "@/components/ui/site-copy";
import { expectLinksStayInLanguage } from "./links";

// The language switch reads the path and the sign-out button the router; both
// only exist inside a mounted app, so they are stood in for here.
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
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
      currencies: ["GBP"],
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
    const html = render(<SiteFooter locale="en" viewer={{ role: null }} />);
    expect(html).toContain("bg-band");
    expect(html).toContain("text-band-ink");
    expect(html).toContain(escaped(SITE_COPY.en.footerCompliance));
    expect(html).toContain(`© ${new Date().getFullYear()} Bridge Knowledge`);
    expect(html).toContain('href="/schools"');
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/register"');
    // The language switch, drawn for a dark band.
    expect(html).toContain(">العربية<");
  });

  it("links How it works in the Discover column, in both languages", () => {
    const en = render(<SiteFooter locale="en" viewer={{ role: null }} />);
    expect(en).toContain('href="/how-it-works"');
    expect(en).toContain(">How it works<");
    const ar = render(<SiteFooter locale="ar" viewer={{ role: "agent" }} />);
    expect(ar).toContain('href="/ar/how-it-works"');
    expect(ar).toContain(">كيف نشتغل<");
  });

  it("renders in Arabic with the Arabic compliance line", () => {
    const html = render(<SiteFooter locale="ar" viewer={{ role: null }} />);
    expect(html).toContain(escaped(SITE_COPY.ar.footerCompliance));
    expect(html).toContain("بريدج نولدج");
    expect(html).toContain("English");
  });
});

describe("SiteFooter for who is looking", () => {
  const footer = (role: SiteFooterViewer["role"], locale: "en" | "ar" = "en") =>
    render(<SiteFooter locale={locale} viewer={{ role }} />);

  it("a visitor is offered Sign in, Create account and Saved schools", () => {
    const html = footer(null);
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/register"');
    expect(html).toContain('href="/compare"');
  });

  it("a signed-in student is not offered Sign in or Create account", () => {
    const html = footer("student");
    expect(html).not.toContain('href="/login"');
    expect(html).not.toContain('href="/register"');
    expect(html).toContain('href="/compare"');
    expect(html).toContain('href="/dashboard"');
  });

  it("school and admin accounts get no Saved schools, and their own home", () => {
    const school = footer("school");
    expect(school).not.toContain('href="/compare"');
    expect(school).toContain('href="/school"');
    expect(school).not.toContain('href="/login"');
    const admin = footer("admin");
    expect(admin).not.toContain('href="/compare"');
    expect(admin).toContain('href="/admin/claims"');
  });

  it("parents and agents keep Saved schools", () => {
    expect(footer("parent")).toContain('href="/compare"');
    expect(footer("agent")).toContain('href="/compare"');
  });

  it("says the same in Arabic", () => {
    const html = footer("student", "ar");
    expect(html).not.toContain('href="/login"');
    expect(html).toContain("لوحتي");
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
    expect(html).toContain("Go to the homepage");
  });

  it("says it in Arabic", () => {
    const html = render(<NotFoundView locale="ar" />);
    expect(html).toContain("ما لقينا هالصفحة");
    expect(html).not.toContain("هذه");
    expect(html).toContain("ابحث عن معهد");
    expect(html).toContain("ارجع للصفحة الرئيسية");
    expect(html).toContain('href="/ar"');
    expect(html).toContain('href="/ar/schools"');
    expectLinksStayInLanguage(html, "ar");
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

  it("is sticky on solid paper (no frosted glass), 64px tall, with a hairline", () => {
    const html = header();
    expect(html).toContain("sticky");
    expect(html).toContain("bg-paper");
    expect(html).not.toContain("bg-paper/");
    expect(html).not.toContain("backdrop-blur");
    expect(html).toContain("border-line");
    expect(html).toContain("h-16");
    expect(html).toContain("text-ink");
  });

  it("puts no filter on the header itself, which would trap the fixed mobile panel", () => {
    const html = header();
    const opening = html.match(/<header[^>]*>/)![0];
    expect(opening).not.toContain("backdrop-");
  });

  it("links the catalogue's destinations and courses (no dead ends)", () => {
    const html = header();
    expect(html).toContain("/schools?country=gb");
    expect(html).toContain("/schools?country=gb&amp;city=london");
    expect(html).toContain("/schools?courseType=general_english");
    expect(html).toContain("All destinations");
  });

  it("without the catalogue, Destinations and Courses are plain links to the search", () => {
    const html = header({ catalogue: null });
    expect(html).toContain("Destinations");
    expect(html).toContain("Courses");
    expect(html).not.toContain("/schools?country=");
    expect(html).not.toContain("/schools?courseType=");
    expect(html).not.toContain("All destinations");
    // Still a working header: the search, and the way in.
    expect(html).toContain('href="/schools"');
    expect(html).toContain('href="/login"');
  });

  it("'All destinations' and 'All courses' are the same colour", () => {
    const html = header();
    const link = (label: string) =>
      html.match(new RegExp(`<a [^>]*class="([^"]*)"[^>]*>${label}</a>`))![1];
    const colour = (classes: string) =>
      classes.split(" ").filter((c) => /^text-(ink|accent)$/.test(c));
    expect(colour(link("All destinations"))).toEqual(["text-accent"]);
    expect(colour(link("All courses"))).toEqual(["text-accent"]);
  });

  it("the brand link is a 44px target", () => {
    const anchor = header().match(/<a [^>]*href="\/"[^>]*>/)![0];
    const brand = anchor.match(/class="([^"]*)"/)![1];
    expect(brand).toContain("min-h-11");
    expect(brand).toContain("inline-flex");
  });

  it("links How it works, on desktop and in the phone menu, in both languages", () => {
    const en = header();
    // Once in the desktop nav and once in the phone menu.
    expect(en.match(/href="\/how-it-works"/g)).toHaveLength(2);
    expect(en).toContain(">How it works<");
    const ar = header({ locale: "ar" });
    expect(ar.match(/href="\/ar\/how-it-works"/g)).toHaveLength(2);
    expect(ar).toContain(">كيف نشتغل<");
  });

  it("offers How it works to a signed-in user too", () => {
    expect(header({ role: "student", savedCount: 1 })).toContain(
      'href="/how-it-works"',
    );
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

describe("the header, menus and footer change colour at once", () => {
  // No hover fades anywhere (D-0043). A colour transition also includes
  // `outline-color`, so on focus the ring would animate from currentColor to
  // its colour instead of appearing at once.
  for (const file of [
    "site-header-view.tsx",
    "mobile-nav.tsx",
    "menu.tsx",
    "site-footer.tsx",
  ]) {
    it(`${file} has no colour transition`, () => {
      const source = readFileSync(
        join(process.cwd(), "src/components/ui", file),
        "utf8",
      );
      expect(source).not.toMatch(/\btransition-colors\b/);
      expect(source).not.toMatch(/transition-\[(color|background-color)/);
    });
  }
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

describe("every link in the site shell stays in the page's language (D-0057)", () => {
  it.each(["en", "ar"] as const)("%s", (locale) => {
    for (const role of [null, "student", "school"] as const) {
      expectLinksStayInLanguage(
        header({ locale, role, savedCount: role === "student" ? 2 : null }),
        locale,
      );
      expectLinksStayInLanguage(
        render(<SiteFooter locale={locale} viewer={{ role }} />),
        locale,
      );
    }
    expectLinksStayInLanguage(render(<NotFoundView locale={locale} />), locale);
  });

  it("links the Arabic brand, search and sign-up to /ar", () => {
    const html = header({ locale: "ar" });
    for (const href of ["/ar", "/ar/schools", "/ar/register", "/ar/login"]) {
      expect(html).toContain(`href="${href}"`);
    }
    expect(html).not.toMatch(/href="\/(schools|register|login|how-it-works)"/);
  });
});

describe("the language toggle (D-0057)", () => {
  it("is in the phone bar, before the menu button, and not inside the menu", () => {
    for (const locale of ["en", "ar"] as const) {
      const html = header({ locale });
      const bar = html.indexOf('class="lg:hidden"');
      const menu = html.lastIndexOf("<details");
      expect(bar, locale).toBeGreaterThan(-1);
      expect(menu, locale).toBeGreaterThan(bar);
      // Two toggles in the header: the phone bar and the desktop bar. The
      // menu panel holds none.
      expect(html.match(/preferences\/locale/g), locale).toHaveLength(2);
      expect(html.slice(menu).includes("preferences/locale"), locale).toBe(
        false,
      );
    }
  });

  it("shows each language in its own script, with its own lang", () => {
    expect(header({ locale: "en" })).toContain('lang="ar"');
    expect(header({ locale: "en" })).toContain(">العربية<");
    expect(header({ locale: "ar" })).toContain('lang="en"');
    expect(header({ locale: "ar" })).toContain(">English<");
  });

  it("draws its boundary with the control border token, not the decorative line", () => {
    const html = header();
    const toggle = html.slice(html.indexOf('class="lg:hidden"'));
    const button = toggle.slice(0, toggle.indexOf("</button>"));
    expect(button).toContain("border-control-border");
    expect(button).not.toContain("border-line-strong");
  });

  it("keeps a 44px target", () => {
    expect(header()).toMatch(/min-h-11 min-w-11[^"]*"[^>]*>(العربية)</);
  });

  it("has an empty polite live region ready, in the page's language", () => {
    const en = render(<LocaleAnnouncer locale="en" />);
    expect(en).toContain('role="status"');
    expect(en).toContain('aria-live="polite"');
    expect(en).toContain('lang="en"');
    const ar = render(<LocaleAnnouncer locale="ar" />);
    expect(ar).toContain('lang="ar"');
    expect(ar).toContain('dir="rtl"');
    // Nothing is said until a switch happens.
    expect(ar).toMatch(/><\/div>$/);
  });

  it("announces in the new language, with Arabic that has no Latin letters", () => {
    expect(SITE_COPY.en.languageChanged).toBe("Language changed to English.");
    expect(SITE_COPY.ar.languageChanged).toMatch(/[؀-ۿ]/);
    expect(SITE_COPY.ar.languageChanged).not.toMatch(/[A-Za-z]/);
  });
});
