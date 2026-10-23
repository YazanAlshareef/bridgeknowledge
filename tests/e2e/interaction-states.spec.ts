import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";

import { APPLICATION_COPY } from "@/components/application/application-copy";

import { caller, PASSWORD, stamp } from "./a11y-helpers";

/**
 * Cursors, text selection, copy and interaction states (Wave 1, D-0055).
 *
 * What a person sees on the screen is the computed style, so that is what is
 * read: `getComputedStyle(el).cursor` for each kind of control, and a real
 * triple-click followed by `getSelection()` for the cards. The operating
 * system's drawn pointer is not observable from a browser test.
 */

type Locale = "en" | "ar";
type Scheme = "light" | "dark";
interface View {
  locale: Locale;
  scheme: Scheme;
  width: number;
  height: number;
}

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const LOCALES: Locale[] = ["en", "ar"];
const SCHEMES: Scheme[] = ["light", "dark"];
const VIEWPORTS = [PHONE, DESKTOP];

const VIEWS: View[] = LOCALES.flatMap((locale) =>
  SCHEMES.flatMap((scheme) =>
    VIEWPORTS.map((viewport) => ({ locale, scheme, ...viewport })),
  ),
);
const name = (view: View) => `${view.locale}, ${view.scheme}, ${view.width}px`;

const AXE_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];

/**
 * A page in a fresh context. The clipboard is granted so the copy button can be
 * read back, and CSP is bypassed because axe injects its own script.
 */
async function open(
  browser: Browser,
  baseURL: string | undefined,
  view: Partial<View> & { touch?: boolean } = {},
): Promise<Page> {
  const context = await browser.newContext({
    // A phone: `pointer: coarse` and `hover: none`, as a touch screen reports.
    ...(view.touch ? { hasTouch: true, isMobile: true } : {}),
    baseURL,
    viewport: { width: view.width ?? 1440, height: view.height ?? 900 },
    colorScheme: view.scheme ?? "light",
    bypassCSP: true,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await context.addCookies([
    { name: "bk_locale", value: view.locale ?? "en", url: baseURL! },
  ]);
  return context.newPage();
}

const cursorOf = (locator: Locator) =>
  locator.evaluate((el) => getComputedStyle(el).cursor);

// ---------------------------------------------------------------------------
// Cursors
// ---------------------------------------------------------------------------

for (const locale of LOCALES) {
  test.describe(`cursors, ${locale}`, () => {
    let page: Page;

    test.beforeAll(async ({ browser, baseURL }) => {
      page = await open(browser, baseURL, { locale });
      await page.goto("/dev/design-system");
    });
    test.afterAll(async () => {
      await page.context().close();
    });

    const POINTER: Array<[string, (p: Page) => Locator]> = [
      [
        "a button",
        (p) =>
          p.locator("#buttons button:not([disabled]):not([aria-busy])").first(),
      ],
      [
        "an icon button",
        (p) => p.locator("#buttons button[aria-label]").first(),
      ],
      [
        "an icon inside a button",
        (p) =>
          p
            .locator("#buttons button:not([aria-busy]):not([disabled]) svg")
            .first(),
      ],
      ["a tab", (p) => p.getByRole("tab").first()],
      [
        "a filter chip",
        (p) => p.locator("label:has(input[name=ds-chip])").first(),
      ],
      [
        "a filter chip's input",
        (p) => p.locator("input[name=ds-chip]").first(),
      ],
      [
        "the language toggle",
        (p) =>
          p
            .locator("header form[action='/api/v1/preferences/locale'] button")
            .first(),
      ],
      ["a select", (p) => p.locator("select[name=ds-country]")],
      ["a checkbox", (p) => p.locator("input[name=ds-agree]")],
      ["a checkbox's row", (p) => p.locator("label:has(input[name=ds-agree])")],
      ["a radio", (p) => p.locator("input[name=ds-course]").first()],
      [
        "a radio's row",
        (p) => p.locator("label:has(input[name=ds-course])").first(),
      ],
      ["a label with for", (p) => p.locator("main label[for]").first()],
      ["a link", (p) => p.locator("main a[href='#type']").first()],
      ["a summary", (p) => p.locator("#accordion summary").first()],
    ];
    for (const [label, find] of POINTER) {
      test(`${label} shows a pointer`, async () => {
        expect(await cursorOf(find(page))).toBe("pointer");
      });
    }

    const NOT_ALLOWED: Array<[string, (p: Page) => Locator]> = [
      [
        "a disabled button",
        (p) => p.locator("#buttons button[disabled]").first(),
      ],
      ["a disabled input", (p) => p.locator("input[name=ds-disabled-input]")],
      [
        "a disabled textarea",
        (p) => p.locator("textarea[name=ds-disabled-message]"),
      ],
      [
        "a disabled select",
        (p) => p.locator("select[name=ds-disabled-country]"),
      ],
      ["a disabled checkbox", (p) => p.locator("input[name=ds-disabled]")],
      [
        "a disabled checkbox's row",
        (p) => p.locator("label:has(input[name=ds-disabled])"),
      ],
    ];
    for (const [label, find] of NOT_ALLOWED) {
      test(`${label} shows not-allowed`, async () => {
        expect(await cursorOf(find(page))).toBe("not-allowed");
      });
    }

    test("a disabled field is dimmed and sunk, not only given a cursor", async () => {
      for (const selector of [
        "input[name=ds-disabled-input]",
        "textarea[name=ds-disabled-message]",
        "select[name=ds-disabled-country]",
      ]) {
        const style = await page.locator(selector).evaluate((el) => {
          const live = getComputedStyle(el);
          const probe = document.createElement("span");
          probe.style.backgroundColor = "var(--bk-surface-sunken)";
          document.body.append(probe);
          const sunken = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return {
            opacity: live.opacity,
            background: live.backgroundColor,
            sunken,
          };
        });
        expect(style.opacity, selector).toBe("0.7");
        expect(style.background, selector).toBe(style.sunken);
      }
    });

    test("a loading button shows progress, and so does what is inside it", async () => {
      const loading = page.locator("#buttons button[aria-busy=true]").first();
      expect(await cursorOf(loading)).toBe("progress");
      expect(await cursorOf(loading.locator("svg").first())).toBe("progress");
    });

    test("a loading button is not pointer-events: none, so the cursor is its own", async () => {
      const loading = page.locator("#buttons button[aria-busy=true]").first();
      expect(
        await loading.evaluate((el) => getComputedStyle(el).pointerEvents),
      ).not.toBe("none");
    });

    test("a label for a disabled field shows not-allowed, and for an enabled one a pointer", async () => {
      for (const selector of [
        "input[name=ds-disabled-input]",
        "textarea[name=ds-disabled-message]",
        "select[name=ds-disabled-country]",
      ]) {
        const id = await page.locator(selector).getAttribute("id");
        expect(
          await cursorOf(page.locator(`label[for="${id}"]`)),
          selector,
        ).toBe("not-allowed");
      }
      const enabled = await page
        .locator("input[name=ds-name]")
        .getAttribute("id");
      expect(await cursorOf(page.locator(`label[for="${enabled}"]`))).toBe(
        "pointer",
      );
    });

    test("a date field shows the text cursor, its picker button a pointer", async () => {
      // A date input is added to the page here, not kept on it: its segments are
      // several Tab stops on one element, which the reference page's Tab-walk
      // test (design-system.spec.ts) reads as a repeat and stops at.
      await page.evaluate(() => {
        const input = document.createElement("input");
        input.type = "date";
        input.name = "ds-date";
        document.querySelector("main")!.append(input);
      });
      const date = page.locator("input[name=ds-date]");
      expect.soft(await cursorOf(date), "date field").toBe("text");
      const cursor = await cursorOf(date);
      await date.evaluate((el) => el.remove());
      expect.soft(cursor, "date field again").toBe("text");
      // Chrome does not report computed style for its own picker button, so the
      // rule that sets it is read from the stylesheet instead.
      const picker = await page.evaluate(() => {
        const out: string[] = [];
        const walk = (list: CSSRuleList) => {
          for (const rule of Array.from(list)) {
            if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules);
            if (/calendar-picker-indicator/.test(rule.cssText)) {
              out.push(rule.cssText);
            }
          }
        };
        for (const sheet of Array.from(document.styleSheets))
          walk(sheet.cssRules);
        return out.join("\n");
      });
      expect
        .soft(picker, "picker button")
        .toMatch(/calendar-picker-indicator[^}]*cursor:\s*pointer/);
    });

    test("a select inside a busy form shows progress", async () => {
      const select = page.locator("select[name=ds-country]");
      await select.evaluate((el) =>
        el.closest("form, div")!.setAttribute("aria-busy", "true"),
      );
      expect(await cursorOf(select)).toBe("progress");
      await select.evaluate((el) =>
        el.closest("form, div")!.removeAttribute("aria-busy"),
      );
      expect(await cursorOf(select)).toBe("pointer");
    });

    test("ordinary text keeps the text cursor", async () => {
      expect(await cursorOf(page.locator("main p").first())).toMatch(
        /^(auto|text)$/,
      );
    });
  });
}

test("a click on a loading button is ignored, a click on another button is not", async ({
  browser,
  baseURL,
}) => {
  const page = await open(browser, baseURL);
  await page.goto("/dev/design-system");
  const loading = page.locator("#buttons button[aria-busy=true]").first();
  const normal = page
    .locator("#buttons button:not([disabled]):not([aria-busy])")
    .first();
  await page.evaluate(() => {
    const counts = { busy: 0, normal: 0 };
    (window as unknown as { __clicks: typeof counts }).__clicks = counts;
    document
      .querySelector("#buttons button[aria-busy=true]")!
      .addEventListener("click", () => (counts.busy += 1));
    document
      .querySelector("#buttons button:not([disabled]):not([aria-busy])")!
      .addEventListener("click", () => (counts.normal += 1));
  });
  // `force`: the button is aria-disabled, which Playwright treats as not
  // enabled; the point is that a real click on it is swallowed.
  await loading.click({ force: true });
  await loading.focus();
  await page.keyboard.press("Enter");
  await normal.click();
  const counts = await page.evaluate(
    () =>
      (window as unknown as { __clicks: { busy: number; normal: number } })
        .__clicks,
  );
  expect(counts).toEqual({ busy: 0, normal: 1 });
  await page.context().close();
});

test("every interactive element on the main pages shows the right cursor", async ({
  browser,
  baseURL,
}) => {
  const page = await open(browser, baseURL);
  const wrong: string[] = [];
  for (const path of [
    "/",
    "/schools",
    "/dev/design-system",
    "/login",
    "/register",
    "/how-it-works",
  ]) {
    await page.goto(path);
    wrong.push(
      ...(await page.evaluate((where) => {
        const SELECTOR =
          'button, [role="button"], [role="tab"], summary, select, a[href], label[for], input[type="checkbox"], input[type="radio"]';
        const out: string[] = [];
        for (const el of document.querySelectorAll(SELECTOR)) {
          // The range field draws its box on a label and says "text" on purpose.
          if (el.matches(".cursor-text")) continue;
          const control = (el as HTMLLabelElement).control;
          const expected = el.matches('[aria-busy="true"]')
            ? "progress"
            : el.matches(':disabled, [aria-disabled="true"]') ||
                (control && control.matches(":disabled"))
              ? "not-allowed"
              : "pointer";
          const actual = getComputedStyle(el).cursor;
          if (actual !== expected) {
            out.push(
              `${where} <${el.tagName.toLowerCase()} class="${(el.getAttribute("class") ?? "").slice(0, 60)}"> is ${actual}, expected ${expected}`,
            );
          }
        }
        return out;
      }, path)),
    );
  }
  expect(wrong).toEqual([]);
  await page.context().close();
});

// ---------------------------------------------------------------------------
// Selection, caret, autofill, tap highlight
// ---------------------------------------------------------------------------

/** A CSS colour as the browser resolves it, as `rgb(...)`/`rgba(...)`. */
const resolve = (page: Page, value: string) =>
  page.evaluate((v) => {
    const probe = document.createElement("span");
    probe.style.color = v;
    document.body.append(probe);
    const out = getComputedStyle(probe).color;
    probe.remove();
    return out;
  }, value);

function channels(rgb: string): [number, number, number] {
  const m = rgb.match(/[\d.]+/g)!.map(Number);
  return [m[0], m[1], m[2]];
}
function luminance(rgb: string): number {
  const [r, g, b] = channels(rgb).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

for (const scheme of SCHEMES) {
  test.describe(`selection and form chrome, ${scheme}`, () => {
    test("selected text is on the selection tokens and stays at 4.5:1, on paper and on an ink band", async ({
      browser,
      baseURL,
    }) => {
      const page = await open(browser, baseURL, { scheme });
      await page.goto("/");
      const selection = (selector: string, outsideBand = false) =>
        page.evaluate(
          ([sel, outside]) => {
            const el = Array.from(
              document.querySelectorAll(sel as string),
            ).find((candidate) => !outside || !candidate.closest(".bg-band"))!;
            const s = getComputedStyle(el, "::selection");
            return { color: s.color, background: s.backgroundColor };
          },
          [selector, outsideBand] as const,
        );

      const onPaper = await selection("main p", true);
      expect(onPaper.background).toBe(
        await resolve(page, "var(--bk-selection)"),
      );
      expect(onPaper.color).toBe(
        await resolve(page, "var(--bk-selection-ink)"),
      );
      expect(
        contrast(onPaper.color, onPaper.background),
      ).toBeGreaterThanOrEqual(4.5);

      const onBand = await selection(".bg-band h1, .bg-band p");
      expect(onBand.background).toBe(
        await resolve(page, "var(--bk-band-accent)"),
      );
      expect(onBand.color).toBe(await resolve(page, "var(--bk-band)"));
      expect(contrast(onBand.color, onBand.background)).toBeGreaterThanOrEqual(
        4.5,
      );
      await page.context().close();
    });

    test("a light surface inside a band selects like paper (a menu, a dialog)", async ({
      browser,
      baseURL,
    }) => {
      const page = await open(browser, baseURL, { scheme });
      await page.goto("/");
      const nested = await page.evaluate(() => {
        const band = document.querySelector(".bg-band")!;
        const surface = document.createElement("div");
        surface.setAttribute("data-surface", "");
        surface.textContent = "x";
        band.append(surface);
        const s = getComputedStyle(surface, "::selection");
        const out = { color: s.color, background: s.backgroundColor };
        surface.remove();
        return out;
      });
      expect(nested.background).toBe(
        await resolve(page, "var(--bk-selection)"),
      );
      await page.context().close();
    });

    test("the caret is the accent, and the tap highlight is a tint of it", async ({
      browser,
      baseURL,
    }) => {
      const page = await open(browser, baseURL, { scheme });
      await page.goto("/login");
      const caret = await page
        .locator("input[type=email], input[type=text]")
        .first()
        .evaluate((el) => getComputedStyle(el).caretColor);
      expect(caret).toBe(await resolve(page, "var(--bk-accent)"));
      const tap = await page.evaluate(() => ({
        actual: getComputedStyle(document.documentElement).getPropertyValue(
          "-webkit-tap-highlight-color",
        ),
      }));
      expect(tap.actual).toBe(await resolve(page, "var(--bk-tap-highlight)"));
      // ...which is the accent at 18%, so it is a tint and not an opaque flash.
      const [r, g, b] = channels(await resolve(page, "var(--bk-accent)"));
      expect(tap.actual.replace(/\s/g, "")).toMatch(
        new RegExp(`^rgba\\(${r},${g},${b},0\\.18`),
      );

      await page.context().close();
    });

    test("an autofilled field is held on the surface and ink tokens", async ({
      browser,
      baseURL,
    }) => {
      // Real autofill cannot be triggered from a test. What can be read is the
      // rule the browser would apply: it has to exist, be the standard and the
      // prefixed form, and be written in tokens.
      const page = await open(browser, baseURL, { scheme });
      await page.goto("/login");
      const rules = await page.evaluate(() => {
        const out: string[] = [];
        const walk = (list: CSSRuleList) => {
          for (const rule of Array.from(list)) {
            if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules);
            if (/autofill/.test(rule.cssText)) out.push(rule.cssText);
          }
        };
        for (const sheet of Array.from(document.styleSheets))
          walk(sheet.cssRules);
        return out;
      });
      const text = rules.join("\n");
      // The build maps the prefixed name onto the standard one for its targets.
      expect(text).toMatch(/:(-webkit-)?autofill/);
      expect(text).toMatch(/-webkit-text-fill-color:\s*var\(--bk-ink\)/);
      expect(text).toMatch(/var\(--bk-surface\)/);
      expect(text).not.toMatch(/#[0-9a-f]{3,8}\b/i);
      await page.context().close();
    });
  });
}

// ---------------------------------------------------------------------------
// School cards
// ---------------------------------------------------------------------------

const norm = (text: string) => text.replace(/\s+/g, " ").trim();
const selectedText = (page: Page) =>
  page.evaluate(() => window.getSelection()?.toString() ?? "");

/** Triple-click selects the whole paragraph or block under the pointer. */
async function selectBlock(page: Page, target: Locator): Promise<string> {
  await target.scrollIntoViewIfNeeded();
  await target.click({ clickCount: 3 });
  return norm(await selectedText(page));
}

/**
 * Keyboard to a link: put focus on it, step back one stop and forward again with
 * real key presses, so the link is reached by Tab (and `:focus-visible` applies)
 * without walking the whole page on a slow machine.
 */
async function tabTo(page: Page, link: Locator): Promise<void> {
  await link.focus();
  await page.keyboard.press("Shift+Tab");
  expect(await link.evaluate((el) => el === document.activeElement)).toBe(
    false,
  );
  await page.keyboard.press("Tab");
  expect(await link.evaluate((el) => el === document.activeElement)).toBe(true);
}

for (const view of VIEWS) {
  test(`a school card can be selected and copied from, ${name(view)}`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const page = await open(browser, baseURL, view);
    await page.goto("/schools");
    const card = page.locator("main article").first();
    const pieces: Array<[string, Locator]> = [
      ["the city", card.locator("p.flex span.font-medium").first()],
      ["the price", card.locator("div.text-start p").nth(1)],
      ["a fact", card.locator("dd").first()],
      ["the summary", card.locator("p.line-clamp-2").first()],
    ];
    for (const [label, piece] of pieces) {
      if ((await piece.count()) === 0) continue;
      const wanted = norm(await piece.innerText());
      expect(wanted.length, label).toBeGreaterThan(0);
      expect.soft(await cursorOf(piece), `${label} cursor`).toBe("text");
      expect
        .soft(
          await piece.evaluate((el) => getComputedStyle(el).userSelect),
          `${label} user-select`,
        )
        .toBe("text");
      const got = await selectBlock(page, piece);
      expect.soft(got, `${label} was selected`).toContain(wanted.slice(0, 12));
      // Selecting is not following the link.
      await page.waitForTimeout(300);
      expect
        .soft(new URL(page.url()).pathname, `${label} stayed on /schools`)
        // The Arabic page is /ar/schools (D-0057).
        .toBe(view.locale === "ar" ? "/ar/schools" : "/schools");
    }

    // The name is the link; the cards are keyboard-reachable with the same ring.
    const link = card.locator("h3 a");
    await tabTo(page, link);
    const ring = await link.evaluate((el) => {
      const s = getComputedStyle(el);
      const probe = document.createElement("span");
      probe.style.color = "var(--bk-focus)";
      el.parentElement!.append(probe);
      const expected = getComputedStyle(probe).color;
      probe.remove();
      return {
        style: s.outlineStyle,
        width: s.outlineWidth,
        offset: s.outlineOffset,
        color: s.outlineColor,
        expected,
      };
    });
    expect(ring).toEqual({
      style: "solid",
      width: "2px",
      offset: "2px",
      color: ring.expected,
      expected: ring.expected,
    });
    expect(await cursorOf(link)).toBe("pointer");

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(
      results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`),
    ).toEqual([]);
    await page.context().close();
  });
}

for (const locale of LOCALES) {
  for (const viewport of VIEWPORTS) {
    test(`clicking the blank parts of a school card still opens it, ${locale}, ${viewport.width}px`, async ({
      browser,
      baseURL,
    }) => {
      const page = await open(browser, baseURL, { locale, ...viewport });
      await page.goto("/schools");
      const card = page.locator("main article").first();
      const href = await card.locator("h3 a").getAttribute("href");
      const box = (await card.boundingBox())!;
      // The padding on each edge of the card and along its foot (the save heart
      // is above the link, in the top corner at the end).
      const spots = [
        { x: 8, y: box.height / 2 },
        { x: box.width - 8, y: box.height / 2 },
        { x: box.width / 2, y: box.height - 8 },
      ];
      for (const position of spots) {
        await page.goto("/schools");
        await page.locator("main article").first().click({ position });
        await page.waitForURL(`**${href}`);
      }
      await page.context().close();
    });
  }
}

// ---------------------------------------------------------------------------
// Application cards
// ---------------------------------------------------------------------------

interface World {
  email: string;
  applicationId: string;
}
let world: World;

test.describe("application cards", () => {
  test.beforeAll(async ({ browser, baseURL }) => {
    test.setTimeout(90_000);
    const page = await open(browser, baseURL);
    await page.goto("/");
    const call = caller(page);
    const email = `e2e-states-${stamp()}@example.test`;
    const registered = await call("POST", "/api/v1/auth/register", {
      email,
      password: PASSWORD,
      role: "student",
      firstName: "Selecter",
      lastName: "States",
    });
    expect(registered.status, JSON.stringify(registered.body)).toBe(201);
    const listed = await call("GET", "/api/v1/schools?pageSize=1");
    const slug = listed.body.data.data[0].slug as string;
    const detail = await call("GET", `/api/v1/schools/${slug}`);
    const course = detail.body.data.courses[0];
    const created = await call("POST", "/api/v1/applications", {
      courseId: course.id,
      ...(course.priceUnit === "per_week"
        ? { durationWeeks: course.minWeeks ?? 2 }
        : {}),
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    world = { email, applicationId: created.body.data.id as string };
    await page.context().close();
  });

  async function dashboard(
    browser: Browser,
    baseURL: string | undefined,
    view: View & { touch?: boolean },
  ): Promise<{ page: Page; card: Locator; reference: string }> {
    const page = await open(browser, baseURL, view);
    await page.goto("/");
    const login = await caller(page)("POST", "/api/v1/auth/login", {
      email: world.email,
      password: PASSWORD,
    });
    expect(login.status).toBe(200);
    // Signing in resets the language to the account's; the visitor's choice for
    // this test is set again afterwards, as the accessibility sweep does.
    await page
      .context()
      .addCookies([{ name: "bk_locale", value: view.locale, url: baseURL! }]);
    await page.goto("/dashboard");
    const card = page
      .locator("main li")
      .filter({ has: page.locator('a[href^="/applications/"]') })
      .first();
    const reference = norm(await card.getByText(/^BK-/).first().innerText());
    return { page, card, reference };
  }

  for (const view of VIEWS) {
    test(`the reference and total can be selected, and the reference copied, ${name(view)}`, async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(90_000);
      const copy = APPLICATION_COPY[view.locale];
      const { page, card, reference } = await dashboard(browser, baseURL, view);
      const here = new URL(page.url()).pathname;

      // The reference.
      const ref = card.getByText(reference, { exact: true });
      expect.soft(await cursorOf(ref)).toBe("text");
      expect.soft(await selectBlock(page, ref)).toBe(reference);
      await page.waitForTimeout(300);
      expect.soft(new URL(page.url()).pathname).toBe(here);

      // The quoted total.
      // The figure itself: the line is full width and its gap opens the card.
      const total = card.locator("p.tabular-nums > span").last();
      const wanted = norm(await total.innerText());
      expect.soft(await selectBlock(page, total)).toContain(wanted.slice(-6));
      await page.waitForTimeout(300);
      expect.soft(new URL(page.url()).pathname).toBe(here);

      // The link is the title, still named by the whole card.
      const link = card.locator('a[href^="/applications/"]');
      await expect.soft(link).toHaveCount(1);
      await expect
        .soft(page.getByRole("link", { name: new RegExp(reference) }))
        .toHaveCount(1);
      await tabTo(page, link);
      expect
        .soft(await link.evaluate((el) => getComputedStyle(el).outlineStyle))
        .toBe("solid");

      // Copy.
      const button = card.getByRole("button", {
        name: copy.copyReference(reference),
      });
      expect.soft(await cursorOf(button)).toBe("pointer");
      await button.click();
      expect
        .soft(await page.evaluate(() => navigator.clipboard.readText()))
        .toBe(reference);
      await expect
        .soft(page.locator("[data-toast-region]"))
        .toContainText(copy.referenceCopied);
      await expect
        .soft(page.locator("[data-toast-announcer]"))
        .toContainText(copy.referenceCopied);
      expect.soft(new URL(page.url()).pathname).toBe(here);

      const results = await new AxeBuilder({ page })
        .withTags(AXE_TAGS)
        .analyze();
      expect(
        results.violations.map(
          (v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`,
        ),
      ).toEqual([]);
      await page.context().close();
    });
  }

  for (const locale of LOCALES) {
    for (const width of [390, 320]) {
      for (const touch of [true, false]) {
        test(`the copy button is a 44px target, ${locale}, ${width}px, ${touch ? "touch" : "mouse"}`, async ({
          browser,
          baseURL,
        }) => {
          const { page, card, reference } = await dashboard(browser, baseURL, {
            locale,
            scheme: "light",
            width,
            height: 844,
            touch,
          });
          // The emulation did what it says: a phone reports a coarse pointer.
          expect(
            await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
          ).toBe(touch);
          const button = card.getByRole("button", {
            name: APPLICATION_COPY[locale].copyReference(reference),
          });
          const box = (await button.boundingBox())!;
          expect(box.width, "width").toBeGreaterThanOrEqual(44);
          expect(box.height, "height").toBeGreaterThanOrEqual(44);
          // And it did not widen the page.
          expect(
            await page.evaluate(
              () =>
                document.documentElement.scrollWidth <=
                document.documentElement.clientWidth,
            ),
          ).toBe(true);
          await page.context().close();
        });
      }
    }
  }

  test("a failed copy says so, in a toast that stays", async ({
    browser,
    baseURL,
  }) => {
    const view: View = { locale: "en", scheme: "light", ...DESKTOP };
    const copy = APPLICATION_COPY.en;
    const { page, card, reference } = await dashboard(browser, baseURL, view);
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: () => Promise.reject(new Error("denied")) },
        configurable: true,
      });
    });
    await card
      .getByRole("button", { name: copy.copyReference(reference) })
      .click();
    await expect(page.locator("[data-toast-region]")).toContainText(
      copy.copyFailed,
    );
    await page.context().close();
  });

  for (const locale of LOCALES) {
    for (const viewport of VIEWPORTS) {
      test(`clicking the blank parts of an application card still opens it, ${locale}, ${viewport.width}px`, async ({
        browser,
        baseURL,
      }) => {
        const view: View = { locale, scheme: "light", ...viewport };
        const { page, card } = await dashboard(browser, baseURL, view);
        const box = (await card.boundingBox())!;
        for (const position of [
          { x: 8, y: box.height / 2 },
          { x: box.width - 8, y: box.height / 2 },
        ]) {
          await page.goto("/dashboard");
          await page
            .locator("main li")
            .filter({ has: page.locator('a[href^="/applications/"]') })
            .first()
            .click({ position });
          await page.waitForURL(`**/applications/${world.applicationId}`);
        }
        await page.context().close();
      });
    }
  }
});

test("the sort select on /schools shows progress while its form is busy", async ({
  browser,
  baseURL,
}) => {
  const page = await open(browser, baseURL);
  await page.goto("/schools");
  const select = page.locator("select[name=sort]");
  expect(await cursorOf(select)).toBe("pointer");
  // SortControl sets aria-busy on its <form> while the new order loads; the
  // state is React's, so it is set by hand here for as long as the cursor is read.
  await select.evaluate((el) =>
    el.closest("form")!.setAttribute("aria-busy", "true"),
  );
  expect(await cursorOf(select)).toBe("progress");
  await page.context().close();
});
