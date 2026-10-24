import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

import { AUTH_COPY } from "../../src/components/auth/auth-copy";
import { SITE_COPY } from "../../src/components/ui/site-copy";
import { carriesLanguage, localeFromPath } from "../../src/lib/locale-path";

import { PASSWORD, stamp } from "./a11y-helpers";

/**
 * Language is part of the address (D-0057): English at the root, Arabic under
 * /ar. Everything here is read from what the server sends first (the HTML of
 * the response, before any script), or driven the way a visitor drives it.
 *
 * The seed's school and its first course are the pages with real content.
 */

const SCHOOL = "thames-language-institute";
const COURSE = "general-english";

type Locale = "en" | "ar";

/** Every page with an address in each language that a visitor can open. */
const PAGES = [
  "/",
  "/schools",
  `/schools/${SCHOOL}`,
  `/schools/${SCHOOL}/courses/${COURSE}`,
  "/how-it-works",
  "/support",
  "/visa",
  "/advisor",
  "/privacy",
  "/terms",
  "/cookies",
  "/login",
  "/register",
] as const;

const arPath = (path: string) => (path === "/" ? "/ar" : `/ar${path}`);
const inLanguage = (path: string, locale: Locale) =>
  locale === "ar" ? arPath(path) : path;

/** The HTML of a response, fetched with no cookie, as a first visit sees it. */
async function html(
  request: APIRequestContext,
  path: string,
  headers: Record<string, string> = {},
) {
  const response = await request.get(path, { headers, maxRedirects: 0 });
  return { response, body: await response.text() };
}

const tag = (body: string, pattern: RegExp) => pattern.exec(body)?.[1] ?? null;
const titleOf = (body: string) => tag(body, /<title>([^<]*)<\/title>/);
const attr = (body: string, selector: RegExp) => tag(body, selector);
const meta = (body: string, property: string) =>
  attr(body, new RegExp(`<meta property="${property}" content="([^"]*)"`));
const metas = (body: string, property: string) =>
  [
    ...body.matchAll(
      new RegExp(`<meta property="${property}" content="([^"]*)"`, "g"),
    ),
  ].map((m) => m[1]);
const canonicalOf = (body: string) =>
  attr(body, /<link rel="canonical" href="([^"]*)"/);
const alternatesOf = (body: string) =>
  Object.fromEntries(
    [
      ...body.matchAll(
        /<link rel="alternate" hrefLang="([^"]*)" href="([^"]*)"/g,
      ),
    ].map((m) => [m[1], m[2]]),
  ) as Record<string, string>;
const htmlTag = (body: string) => /<html [^>]*>/.exec(body)?.[0] ?? "";

const HIJRI =
  /(محرم|ربيع الأول|ربيع الآخر|جمادى|رجب|شعبان|رمضان|شوال|ذو القعدة|ذو الحجة|\d+\s*هـ)/;

test.describe("the first HTML response, per page and language", () => {
  for (const locale of ["en", "ar"] as const) {
    for (const path of PAGES) {
      const address = inLanguage(path, locale);
      test(`${address}`, async ({ request, baseURL }) => {
        const { response, body } = await html(request, address);
        expect(response.status()).toBe(200);

        // <html lang dir> from the first byte, from the address alone.
        const root = htmlTag(body);
        expect(root).toContain(`lang="${locale}"`);
        expect(root).toContain(`dir="${locale === "ar" ? "rtl" : "ltr"}"`);

        // A title in the page's language, with the brand in its script.
        const title = titleOf(body)!;
        expect(title).toBeTruthy();
        if (locale === "ar") {
          expect(title).toMatch(/[؀-ۿ]/);
          expect(title).not.toMatch(/Bridge Knowledge/);
          if (path !== "/") expect(title.endsWith("· بريدج نولدج")).toBe(true);
          else expect(title).toBe("بريدج نولدج");
        } else {
          expect(title).toMatch(/Bridge Knowledge/);
        }

        // The description is in the language too.
        const description = attr(
          body,
          /<meta name="description" content="([^"]*)"/,
        )!;
        expect(description).toBeTruthy();
        if (locale === "ar") {
          expect(description).toMatch(/[؀-ۿ]/);
          expect(meta(body, "og:site_name")).toBe(SITE_COPY.ar.brand);
        } else {
          expect(meta(body, "og:site_name")).toBe(SITE_COPY.en.brand);
        }

        // Canonical: this language's own address, absolute, no query.
        const canonical = canonicalOf(body)!;
        // Next writes the root without its slash.
        expect(canonical).toBe(`${baseURL}${address === "/" ? "" : address}`);

        // hreflang: en, ar and x-default, absolute, English for x-default.
        const alternates = alternatesOf(body);
        expect(Object.keys(alternates).sort()).toEqual([
          "ar",
          "en",
          "x-default",
        ]);
        // Next writes the root without its slash.
        const absolute = (p: string) => `${baseURL}${p === "/" ? "" : p}`;
        expect(alternates.en).toBe(absolute(path));
        expect(alternates.ar).toBe(absolute(arPath(path)));
        expect(alternates["x-default"]).toBe(alternates.en);
        for (const href of Object.values(alternates)) {
          expect(href).toMatch(/^https?:\/\//);
        }

        // og:locale, with the other language as the alternate.
        expect(meta(body, "og:locale")).toBe(
          locale === "ar" ? "ar_SA" : "en_GB",
        );
        expect(metas(body, "og:locale:alternate")).toEqual([
          locale === "ar" ? "en_GB" : "ar_SA",
        ]);

        // A shared link has a picture.
        expect(meta(body, "og:image")).toBeTruthy();

        // No Gregorian page shows a Hijri date.
        expect(body.replace(/<[^>]+>/g, " ")).not.toMatch(HIJRI);

        // The site is still closed to search engines (SITE_INDEXING is off);
        // the tags above are right anyway.
        expect(response.headers()["x-robots-tag"]).toBe("noindex, nofollow");
      });
    }
  }

  test("the hreflang pairs are reciprocal: each alternate names the page back", async ({
    request,
    baseURL,
  }) => {
    for (const path of PAGES) {
      const english = await html(request, path);
      const alternates = alternatesOf(english.body);
      const arabic = await html(request, new URL(alternates.ar).pathname);
      expect(arabic.response.status(), path).toBe(200);
      expect(alternatesOf(arabic.body), path).toEqual(alternates);
      expect(canonicalOf(arabic.body), path).toBe(alternates.ar);
      expect(canonicalOf(english.body), path).toBe(alternates.en);
      expect(alternates.en.startsWith(baseURL!), path).toBe(true);
    }
  });

  test("a query string never enters the canonical or the alternates", async ({
    request,
    baseURL,
  }) => {
    const { body } = await html(request, "/ar/schools?country=gb&page=1");
    expect(canonicalOf(body)).toBe(`${baseURL}/ar/schools`);
    expect(alternatesOf(body).en).toBe(`${baseURL}/schools`);
  });

  test("the address decides the language even when the visit writes no cookie (a prefetch, an app-router fetch)", async ({
    request,
  }) => {
    // A document visit to /ar sets the cookie, and the render sees it, which
    // would hide a render that ignored the address. These do not set it.
    for (const headers of [
      { purpose: "prefetch" },
      { "sec-fetch-mode": "cors" },
    ] as Record<string, string>[]) {
      const arabic = await html(request, "/ar/support", {
        cookie: "bk_locale=en",
        ...headers,
      });
      expect(htmlTag(arabic.body), JSON.stringify(headers)).toContain(
        'lang="ar"',
      );
      expect(arabic.response.headers()["set-cookie"]).toBeUndefined();
    }
  });

  test("the address decides the language, whatever the cookie says", async ({
    request,
  }) => {
    const arabicUnderEnglishCookie = await html(request, "/ar/schools", {
      cookie: "bk_locale=en",
    });
    expect(htmlTag(arabicUnderEnglishCookie.body)).toContain('lang="ar"');
    const englishUnderArabicCookie = await html(request, "/schools", {
      cookie: "bk_locale=ar",
    });
    // Not served at all: sent to the Arabic address (no wrong-language flash).
    expect(englishUnderArabicCookie.response.status()).toBe(307);
    expect(englishUnderArabicCookie.response.headers()["location"]).toMatch(
      /\/ar\/schools$/,
    );
    expect(englishUnderArabicCookie.body).not.toContain("<html");
  });
});

test.describe("redirects, and what is never touched", () => {
  test("a visitor with an Arabic cookie who opens / lands on /ar, query kept", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    await context.addCookies([
      { name: "bk_locale", value: "ar", url: baseURL! },
    ]);
    const page = await context.newPage();
    await page.goto("/");
    expect(new URL(page.url()).pathname).toBe("/ar");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");

    await page.goto("/schools?country=gb");
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(
      "/ar/schools?country=gb",
    );
    await context.close();
  });

  test("an Arabic-first browser with no cookie gets the Arabic address (D-0019)", async ({
    request,
  }) => {
    const { response } = await html(request, "/support", {
      "accept-language": "ar-SA,ar;q=0.9,en;q=0.5",
    });
    expect(response.status()).toBe(307);
    expect(response.headers()["location"]).toMatch(/\/ar\/support$/);
  });

  test("a crawler (no cookie, no Accept-Language) is served English at the root", async ({
    request,
  }) => {
    const { response, body } = await html(request, "/schools");
    expect(response.status()).toBe(200);
    expect(htmlTag(body)).toContain('lang="en"');
  });

  test("the API, files, robots and the sitemap are never redirected or prefixed", async ({
    request,
  }) => {
    for (const path of [
      "/api/v1/health",
      "/robots.txt",
      "/sitemap.xml",
      "/icon.svg",
      "/opengraph-image",
    ]) {
      const response = await request.get(path, {
        headers: { cookie: "bk_locale=ar" },
        maxRedirects: 0,
      });
      expect(response.status(), path).toBe(200);
    }
  });

  test("nothing of those is reachable under /ar, and a doubled or upper-case prefix is a 404", async ({
    request,
  }) => {
    for (const path of [
      "/ar/api/v1/health",
      "/ar/robots.txt",
      "/ar/sitemap.xml",
      "/ar/icon.svg",
      "/ar/opengraph-image",
      "/ar/_next/static/chunks/nothing.js",
      "/ar/ar/schools",
      "/AR/schools",
      "/ar/schoolz",
    ]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(404);
    }
  });

  test("a cross-site POST to /ar/api is refused as a 404, and one to the API as a 403", async ({
    request,
  }) => {
    const hostile = { origin: "https://evil.example" };
    const underAr = await request.post("/ar/api/v1/preferences/locale", {
      headers: hostile,
      data: { locale: "ar" },
      maxRedirects: 0,
    });
    expect(underAr.status()).toBe(404);
    const direct = await request.post("/api/v1/preferences/locale", {
      headers: hostile,
      data: { locale: "ar" },
      maxRedirects: 0,
    });
    expect(direct.status()).toBe(403);
    // Spellings of the API address that must not slip past the Origin check
    // by looking like a page: dot segments are resolved before the proxy, and
    // an encoded letter or slash matches no route at all.
    for (const path of [
      "/ar/%2e%2e/api/v1/preferences/locale",
      "/ar/%61pi/v1/preferences/locale",
      "/%61pi/v1/preferences/locale",
      "/ar%2fapi/v1/preferences/locale",
      "/ar/./api/v1/preferences/locale",
    ]) {
      const response = await request.post(path, {
        headers: hostile,
        data: { locale: "ar" },
        maxRedirects: 0,
      });
      expect([403, 404], path).toContain(response.status());
    }
  });

  test("trailing slashes are one address: /ar/ is /ar, /ar/schools/ is /ar/schools", async ({
    request,
  }) => {
    for (const [from, to] of [
      ["/ar/", "/ar"],
      ["/ar/schools/", "/ar/schools"],
    ]) {
      const response = await request.get(from, { maxRedirects: 0 });
      expect(response.status(), from).toBe(308);
      expect(response.headers()["location"], from).toMatch(
        new RegExp(`${to}$`),
      );
    }
  });

  test("the form fallback of the toggle answers 303 to the other language's address", async ({
    request,
    baseURL,
  }) => {
    const post = (locale: Locale, returnTo: string) =>
      request.post("/api/v1/preferences/locale", {
        form: { locale, returnTo },
        headers: { origin: baseURL! },
        maxRedirects: 0,
      });
    const toArabic = await post("ar", "/schools?country=gb#results");
    expect(toArabic.status()).toBe(303);
    expect(toArabic.headers()["location"]).toBe(
      "/ar/schools?country=gb#results",
    );
    expect(toArabic.headers()["set-cookie"]).toMatch(/bk_locale=ar/);
    const toEnglish = await post("en", "/ar/schools/x?y=1");
    expect(toEnglish.headers()["location"]).toBe("/schools/x?y=1");
    expect((await post("en", "/ar")).headers()["location"]).toBe("/");
    // A private page has one address.
    expect((await post("ar", "/dashboard")).headers()["location"]).toBe(
      "/dashboard",
    );
    // An open redirect stays closed.
    for (const hostile of [
      "//evil.example",
      "https://evil.example",
      "/\\evil.example",
      "/ar//evil.example",
    ]) {
      const location = (await post("ar", hostile)).headers()["location"];
      expect(location, hostile).toMatch(/^\/(?!\/)/);
    }
  });

  test("the sitemap lists both languages with alternates", async ({
    request,
    baseURL,
  }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain(`<loc>${baseURL}/schools/${SCHOOL}</loc>`);
    expect(xml).toContain(`<loc>${baseURL}/ar/schools/${SCHOOL}</loc>`);
    expect(xml).toContain(
      `hreflang="ar" href="${baseURL}/ar/schools/${SCHOOL}"`,
    );
    expect(xml).toContain(
      `hreflang="x-default" href="${baseURL}/schools/${SCHOOL}"`,
    );
  });
});

test.describe("links on an Arabic page stay under /ar", () => {
  for (const path of [
    "/",
    "/schools",
    `/schools/${SCHOOL}`,
    `/schools/${SCHOOL}/courses/${COURSE}`,
    "/how-it-works",
    "/support",
    "/visa",
    "/advisor",
    "/privacy",
    "/login",
    "/register",
  ]) {
    test(arPath(path), async ({ page }) => {
      await page.goto(arPath(path));
      const targets = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>("a[href], form[action]"),
        ].flatMap((el) => {
          const value =
            el.getAttribute("href") ?? el.getAttribute("action") ?? "";
          return value.startsWith("/") ? [value] : [];
        }),
      );
      expect(targets.length).toBeGreaterThan(5);
      const leaving = targets.filter((target) => {
        const pathname = target.split(/[?#]/)[0];
        return carriesLanguage(pathname) && localeFromPath(pathname) !== "ar";
      });
      expect(leaving).toEqual([]);
    });
  }

  test("and the English page keeps no /ar link", async ({ page }) => {
    await page.goto("/schools");
    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll("a[href]")].map(
        (a) => a.getAttribute("href") ?? "",
      ),
    );
    expect(hrefs.filter((h) => /^\/ar(\/|$|\?)/.test(h))).toEqual([]);
  });
});

/** A fresh context with no cookie: the first visit a stranger makes. */
async function visitor(
  browser: Browser,
  viewport = { width: 1440, height: 900 },
  options: { javaScriptEnabled?: boolean } = {},
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport, ...options });
  return { context, page: await context.newPage() };
}

const cookieOf = async (context: BrowserContext, name = "bk_locale") =>
  (await context.cookies()).find((c) => c.name === name)?.value;

test.describe("the switch", () => {
  test("keeps what was typed, goes to the other address, announces in the new language, keeps focus", async ({
    browser,
  }) => {
    const { context, page } = await visitor(browser);
    await page.goto("/support");
    await page.locator("html").evaluate(() => undefined);
    const question = page.getByLabel("Your question");
    await question.fill("Hello, can you help with my visa?");

    const toggle = page.locator("header").getByRole("button", {
      name: SITE_COPY.en.switchLanguage,
    });
    await toggle.click();
    await page.waitForURL("**/ar/support");

    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    // The text typed before the switch is still in the field.
    await expect(page.locator("main textarea").first()).toHaveValue(
      "Hello, can you help with my visa?",
    );
    expect(await cookieOf(context)).toBe("ar");
    await expect(page).toHaveTitle(/· بريدج نولدج$/);

    // Said in the new language, in a polite live region.
    const announcer = page.locator("[data-locale-announcer]");
    await expect(announcer).toHaveText(SITE_COPY.ar.languageChanged);
    await expect(announcer).toHaveAttribute("aria-live", "polite");
    await expect(announcer).toHaveAttribute("role", "status");
    await expect(announcer).toHaveAttribute("lang", "ar");

    // Focus is still on the toggle, which now names the other language.
    const focused = await page.evaluate(() => {
      const el = document.activeElement;
      return {
        tag: el?.tagName,
        text: el?.textContent?.trim(),
        header: el?.closest("header") !== null,
      };
    });
    expect(focused).toEqual({
      tag: "BUTTON",
      text: SITE_COPY.ar.switchLanguage,
      header: true,
    });

    // A reload stays in the language the address names.
    await page.reload();
    expect(new URL(page.url()).pathname).toBe("/ar/support");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");

    // And back.
    await page
      .locator("header")
      .getByRole("button", { name: SITE_COPY.ar.switchLanguage })
      .click();
    await page.waitForURL((url) => url.pathname === "/support");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(await cookieOf(context)).toBe("en");
    await expect(page.locator("[data-locale-announcer]")).toHaveText(
      SITE_COPY.en.languageChanged,
    );
    await context.close();
  });

  for (const hash of ["", "#courses"]) {
    test(`keeps the scroll position and the query string (address ends ${hash || "with no fragment"})`, async ({
      browser,
    }) => {
      const { context, page } = await visitor(browser);
      await page.goto(`/schools/${SCHOOL}?ref=test${hash}`);
      await page.evaluate(() => window.scrollTo(0, 700));
      const before = await page.evaluate(() => window.scrollY);
      expect(before).toBeGreaterThan(300);
      // Activated from the page, not with Playwright's click or focus:
      // either scrolls a sticky header's button back to where it would sit
      // unstuck (Chromium does it for any focus on one), which is the test
      // moving the page, not the switch.
      await page
        .locator("header")
        .getByRole("button", { name: SITE_COPY.en.switchLanguage })
        .evaluate((el) => (el as HTMLElement).click());
      await page.waitForURL(`**/ar/schools/${SCHOOL}?ref=test${hash}`);
      await expect(page.locator("html")).toHaveAttribute("lang", "ar");
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(before - 5);
      expect(await page.evaluate(() => window.scrollY)).toBeLessThan(
        before + 5,
      );
      await context.close();
    });
  }

  test("works with JavaScript off: the form post lands on the other address", async ({
    browser,
  }) => {
    const { context, page } = await visitor(
      browser,
      { width: 1440, height: 900 },
      { javaScriptEnabled: false },
    );
    await page.goto("/how-it-works");
    await page
      .locator("header")
      .getByRole("button", { name: SITE_COPY.en.switchLanguage })
      .click();
    await page.waitForURL("**/ar/how-it-works");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await context.close();
  });

  test("a POST from an /ar page reaches the API, and the sign-in return path keeps the language", async ({
    browser,
    baseURL,
  }) => {
    // An account to sign in with.
    const email = `e2e-lang-${stamp()}@example.test`;
    const maker = await visitor(browser);
    await maker.page.goto("/register");
    await maker.page.getByLabel("First name").fill("Lang");
    await maker.page.getByLabel("Last name").fill("Student");
    await maker.page.getByLabel("Email").fill(email);
    await maker.page.getByLabel("Password").fill(PASSWORD);
    await maker.page.getByRole("checkbox").check();
    await maker.page.getByRole("button", { name: "Create account" }).click();
    await maker.page.waitForURL(/\/dashboard/);
    await maker.context.close();

    const { context, page } = await visitor(browser);
    await page.goto(`/ar/schools/${SCHOOL}`);
    // A POST made from the Arabic page (same origin) is accepted.
    const status = await page.evaluate(async () => {
      const response = await fetch("/api/v1/preferences/locale", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ locale: "ar" }),
      });
      return response.status;
    });
    expect(status).toBe(200);

    // Saving as a visitor sends them to sign in, in Arabic, and back here.
    await page
      .locator("main")
      .getByRole("link", { name: /احفظ/ })
      .first()
      .click();
    await page.waitForURL(/\/ar\/login\?next=/);
    expect(decodeURIComponent(new URL(page.url()).search)).toContain(
      `?next=/ar/schools/${SCHOOL}`,
    );
    await page.getByLabel(AUTH_COPY.ar.email).fill(email);
    await page.getByLabel(AUTH_COPY.ar.password).fill(PASSWORD);
    await page.getByRole("button", { name: AUTH_COPY.ar.signIn }).click();
    await page.waitForURL(`${baseURL}/ar/schools/${SCHOOL}`);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await context.close();
  });

  test("a protected page sends an anonymous visitor to the sign-in of its own language", async ({
    request,
  }) => {
    const english = await request.get("/complaints", { maxRedirects: 0 });
    expect(english.headers()["location"]).toMatch(
      /\/login\?next=\/complaints$/,
    );
    const arabic = await request.get("/ar/complaints", { maxRedirects: 0 });
    expect(decodeURIComponent(arabic.headers()["location"])).toMatch(
      /\/ar\/login\?next=\/ar\/complaints$/,
    );
  });
});

const THEMES = ["light", "dark"] as const;
const WIDTHS = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];

test.describe("the toggle in the header bar", () => {
  for (const locale of ["en", "ar"] as const) {
    for (const scheme of THEMES) {
      for (const viewport of WIDTHS) {
        test(`${locale} ${scheme} ${viewport.width}px`, async ({ browser }) => {
          const context = await browser.newContext({
            viewport,
            colorScheme: scheme,
          });
          const page = await context.newPage();
          await page.goto(inLanguage("/", locale));

          const bar = page.locator("header");
          const toggle = bar.getByRole("button", {
            name: SITE_COPY[locale].switchLanguage,
          });
          await expect(toggle).toBeVisible();
          // In the bar, not inside the phone menu's panel.
          expect(
            await toggle.evaluate((el) => el.closest("details") !== null),
          ).toBe(false);

          const box = (await toggle.boundingBox())!;
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);

          if (viewport.width < 1024) {
            const menu = bar.locator("summary").last();
            const menuBox = (await menu.boundingBox())!;
            expect(menuBox.width).toBeGreaterThanOrEqual(44);
            // Side by side, no overlap, both inside the viewport.
            const [left, right] =
              box.x < menuBox.x ? [box, menuBox] : [menuBox, box];
            expect(left.x + left.width).toBeLessThanOrEqual(right.x + 0.5);
            expect(right.x + right.width).toBeLessThanOrEqual(viewport.width);
            expect(left.x).toBeGreaterThanOrEqual(0);
            // The brand is not squeezed under them.
            const brand = (await bar
              .getByRole("link", { name: SITE_COPY[locale].brand })
              .first()
              .boundingBox())!;
            const brandStart = Math.min(brand.x, brand.x + brand.width);
            const toggleStart = box.x;
            const overlaps =
              brand.x < box.x + box.width &&
              box.x < brand.x + brand.width &&
              brand.y < box.y + box.height &&
              box.y < brand.y + brand.height;
            expect(
              overlaps,
              `brand ${brandStart} vs toggle ${toggleStart}`,
            ).toBe(false);
          }

          // The page does not scroll sideways.
          const overflow = await page.evaluate(
            () =>
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
          );
          expect(overflow).toBeLessThanOrEqual(0);

          const results = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .analyze();
          expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual(
            [],
          );
          await context.close();
        });
      }
    }
  }

  test("the signed-in phone bar, with the saved heart, still fits at 320px", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 320, height: 640 },
    });
    const page = await context.newPage();
    await page.goto("/register");
    await page.getByLabel("First name").fill("Bar");
    await page.getByLabel("Last name").fill("Student");
    await page.getByLabel("Email").fill(`e2e-bar-${stamp()}@example.test`);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/dashboard/);
    for (const locale of ["en", "ar"] as const) {
      await page.goto(inLanguage("/schools", locale));
      const bar = page.locator("header");
      const boxes = await bar.evaluate((header) =>
        [...header.querySelectorAll("a, button, summary")]
          .filter((el) => (el as HTMLElement).offsetParent !== null)
          .filter((el) => el.closest("details > div") === null)
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { x: r.x, w: r.width, y: r.y, h: r.height };
          }),
      );
      for (const b of boxes) {
        expect(b.x).toBeGreaterThanOrEqual(-0.5);
        expect(b.x + b.w).toBeLessThanOrEqual(320.5);
      }
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(overflow, locale).toBeLessThanOrEqual(0);
    }
    await context.close();
  });
});

test.describe("the phone bar with enlarged text (D-0057 review)", () => {
  const SCALES = [1.1, 1.2, 1.3];
  const VIEWPORTS = [320, 360, 375];

  async function signedInPage(browser: Browser) {
    const context = await browser.newContext({
      viewport: { width: 320, height: 640 },
    });
    const page = await context.newPage();
    await page.goto("/register");
    await page.getByLabel("First name").fill("Zoom");
    await page.getByLabel("Last name").fill("Student");
    await page.getByLabel("Email").fill(`e2e-zoom-${stamp()}@example.test`);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/dashboard/);
    return { context, page };
  }

  for (const signedIn of [false, true]) {
    test(`the menu button and the toggle stay inside the viewport, ${signedIn ? "signed in" : "signed out"}`, async ({
      browser,
    }) => {
      test.setTimeout(120_000);
      const fresh = signedIn
        ? await signedInPage(browser)
        : await visitor(browser, { width: 320, height: 640 });
      const { context, page } = fresh;
      for (const locale of ["en", "ar"] as const) {
        for (const width of VIEWPORTS) {
          for (const scale of SCALES) {
            await page.setViewportSize({ width, height: 700 });
            await page.goto(inLanguage("/schools", locale));
            await page.evaluate((factor) => {
              document.documentElement.style.fontSize = `${factor * 100}%`;
            }, scale);
            const label = `${locale} ${width}px x${scale}`;
            const bar = page.locator("header");
            const menu = bar.locator("summary").last();
            const toggle = bar.getByRole("button", {
              name: SITE_COPY[locale].switchLanguage,
            });
            const m = (await menu.boundingBox())!;
            const t = (await toggle.boundingBox())!;
            const viewport = await page.evaluate(
              () => document.documentElement.clientWidth,
            );
            expect(m.x, `${label}: menu left`).toBeGreaterThanOrEqual(0);
            expect(m.x + m.width, `${label}: menu right`).toBeLessThanOrEqual(
              viewport + 0.5,
            );
            expect(t.x, `${label}: toggle left`).toBeGreaterThanOrEqual(0);
            expect(t.height, `${label}: toggle height`).toBeGreaterThanOrEqual(
              44,
            );
            expect(
              t.x < m.x ? t.x + t.width : m.x + m.width,
              `${label}: toggle and menu overlap`,
            ).toBeLessThanOrEqual(t.x < m.x ? m.x + 0.5 : t.x + 0.5);
            // The brand gives way, but not to a stub: at least 100px of it, or
            // all of it when it is shorter than that (the Arabic one is).
            const shown = await bar
              .getByRole("link", { name: SITE_COPY[locale].brand })
              .first()
              .locator("span")
              .evaluate((el) => ({
                natural: el.scrollWidth,
                visible: el.clientWidth,
              }));
            expect(
              shown.visible,
              `${label}: brand shows ${shown.visible} of ${shown.natural}px`,
            ).toBeGreaterThanOrEqual(Math.min(shown.natural, 100) - 1);
            const overflow = await page.evaluate(
              () =>
                document.documentElement.scrollWidth -
                document.documentElement.clientWidth,
            );
            expect(overflow, `${label}: sideways scroll`).toBeLessThanOrEqual(
              0,
            );
          }
        }
      }
      await context.close();
    });
  }
});

test.describe("review fixes: what writes the cookie, private areas, sign-in return targets", () => {
  test("on the real server only a browser's document visit to /ar writes the cookie", async ({
    request,
  }) => {
    const cookieFor = async (path: string, headers: Record<string, string>) =>
      (await request.get(path, { headers, maxRedirects: 0 })).headers()[
        "set-cookie"
      ];
    // The `_rsc` parameter is gone before the proxy sees it, so it proves
    // nothing; what a client says about itself is what counts.
    expect(await cookieFor("/ar/schools?_rsc=abc", {})).toBeUndefined();
    expect(await cookieFor("/ar/schools", {})).toBeUndefined();
    for (const mode of ["cors", "no-cors", "same-origin"]) {
      expect(
        await cookieFor("/ar/schools?_rsc=abc", { "sec-fetch-mode": mode }),
        mode,
      ).toBeUndefined();
    }
    expect(
      await cookieFor("/ar/schools", {
        "sec-fetch-mode": "navigate",
        "sec-fetch-dest": "document",
        "sec-purpose": "prefetch",
      }),
    ).toBeUndefined();
    expect(
      await cookieFor("/ar/schools", {
        "sec-fetch-mode": "navigate",
        "sec-fetch-dest": "document",
      }),
    ).toMatch(/bk_locale=ar/);
  });

  test("the private areas have no /ar address: a 404, and no cookie", async ({
    request,
  }) => {
    for (const path of [
      "/ar/dashboard",
      "/ar/account/privacy",
      "/ar/applications/00000000-0000-0000-0000-000000000000",
      "/ar/admin/login",
      "/ar/admin/claims",
      "/ar/school",
      "/ar/dev/design-system",
    ]) {
      const response = await request.get(path, {
        headers: { "sec-fetch-mode": "navigate" },
        maxRedirects: 0,
      });
      expect(response.status(), path).toBe(404);
      expect(response.headers()["set-cookie"], path).toBeUndefined();
    }
    // Unprefixed, they are what they were.
    expect(
      (await request.get("/admin/login", { maxRedirects: 0 })).status(),
    ).toBe(200);
    expect(
      (await request.get("/dev/design-system", { maxRedirects: 0 })).status(),
    ).toBe(200);
  });

  const nextOf = (url: string) => new URL(url).searchParams.get("next");

  test("switching language on a sign-in page carries its return target (JS)", async ({
    browser,
  }) => {
    const { context, page } = await visitor(browser);
    await page.goto("/ar/login?next=%2Far%2Fcompare");
    await page
      .locator("header")
      .getByRole("button", { name: SITE_COPY.ar.switchLanguage })
      .click();
    await page.waitForURL((url) => url.pathname === "/login");
    expect(nextOf(page.url())).toBe("/compare");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page
      .locator("header")
      .getByRole("button", { name: SITE_COPY.en.switchLanguage })
      .click();
    await page.waitForURL((url) => url.pathname === "/ar/login");
    expect(nextOf(page.url())).toBe("/ar/compare");
    await context.close();
  });

  test("and without JavaScript, which also keeps the query string", async ({
    browser,
  }) => {
    const { context, page } = await visitor(
      browser,
      { width: 1440, height: 900 },
      { javaScriptEnabled: false },
    );
    await page.goto("/login?next=%2Fschools%2Fthames-language-institute");
    await page
      .locator("header")
      .getByRole("button", { name: SITE_COPY.en.switchLanguage })
      .click();
    await page.waitForURL((url) => url.pathname === "/ar/login");
    expect(nextOf(page.url())).toBe("/ar/schools/thames-language-institute");

    await page.goto("/schools?country=gb");
    await page
      .locator("header")
      .getByRole("button", { name: SITE_COPY.ar.switchLanguage })
      .click();
    await page.waitForURL((url) => url.pathname === "/schools");
    expect(new URL(page.url()).search).toBe("?country=gb");
    await page
      .locator("header")
      .getByRole("button", { name: SITE_COPY.en.switchLanguage })
      .click();
    await page.waitForURL((url) => url.pathname === "/ar/schools");
    expect(new URL(page.url()).search).toBe("?country=gb");
    await context.close();
  });

  test("the pages that were generic have a description of their own, in their language", async ({
    request,
  }) => {
    for (const locale of ["en", "ar"] as const) {
      const site = SITE_COPY[locale].siteDescription;
      const seen = new Set<string>();
      for (const path of [
        "/support",
        "/visa",
        "/advisor",
        "/login",
        "/register",
      ]) {
        const { body } = await html(request, inLanguage(path, locale));
        const description = attr(
          body,
          /<meta name="description" content="([^"]*)"/,
        )!;
        expect(description, `${locale} ${path}`).not.toBe(site);
        expect(seen.has(description), `${locale} ${path} is a duplicate`).toBe(
          false,
        );
        seen.add(description);
        if (locale === "ar") expect(description).toMatch(/[\u0600-\u06FF]/);
      }
    }
  });

  test("an unknown address's 404 says its language in the first bytes", async ({
    request,
  }) => {
    // Next streams a `notFound()` thrown inside a page (an unknown school)
    // behind a language-less `<html id="__next_error__">` shell: the
    // framework's, recorded in D-0057. An address no route owns is not.
    for (const [path, lang, dir] of [
      ["/no-such-page-anywhere", "en", "ltr"],
      ["/ar/no-such-page-anywhere", "ar", "rtl"],
    ] as const) {
      const { response, body } = await html(request, path);
      expect(response.status(), path).toBe(404);
      const root = htmlTag(body);
      expect(root, path).toContain(`lang="${lang}"`);
      expect(root, path).toContain(`dir="${dir}"`);
    }
  });
});
