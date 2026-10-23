import { expect, test, type Page } from "@playwright/test";

import {
  caller,
  newPage,
  studentWithSaved,
  type Viewport,
} from "./a11y-helpers";
import { courseReady, schoolReady } from "./helpers";

/**
 * Accessibility behaviour that axe cannot see (W9): what the page behind a
 * full-screen menu does, how big the primary targets are, reflow at 200% and
 * 400% zoom, forced colours, and where focus is after an overlay closes.
 */

const PHONE: Viewport = { width: 390, height: 844 };
const DESKTOP: Viewport = { width: 1440, height: 900 };
/** 1280px at 200% and 400% zoom (WCAG 1.4.10: 320 CSS pixels, no 2D scroll). */
const ZOOM_200: Viewport = { width: 640, height: 512 };
const ZOOM_400: Viewport = { width: 320, height: 256 };

async function inLocale(
  page: Page,
  baseURL: string | undefined,
  locale: "en" | "ar",
): Promise<void> {
  await page
    .context()
    .addCookies([{ name: "bk_locale", value: locale, url: baseURL! }]);
}

test.describe("the page behind the phone menu", () => {
  test("is inert while the menu is open, and given back when it closes", async ({
    browser,
  }) => {
    const page = await newPage(browser, PHONE);
    await page.goto("/");
    const summary = page.locator("header summary:visible");
    // Wait for the menu's script: it is what adds `inert`.
    await expect(page.locator("main")).toBeVisible();
    await summary.click();
    await expect(page.locator("header details[open]")).toHaveCount(1);

    // Everything beside the header is out of reach: main, the footer, the
    // skip link. The header itself is not (the brand and the heart sit in it).
    await expect(page.locator("main")).toHaveAttribute("inert", "");
    await expect(page.locator("footer")).toHaveAttribute("inert", "");
    await expect(page.locator("header")).not.toHaveAttribute("inert", "");
    // The toast region and announcer stay live: a message is still spoken.
    await expect(page.locator("[data-toast-announcer]")).not.toHaveAttribute(
      "inert",
      "",
    );

    // Tab never lands in the page behind: every stop is in the header.
    await summary.focus();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      const inHeader = await page.evaluate(() =>
        Boolean(document.activeElement?.closest("header")),
      );
      if (!inHeader) break;
    }
    const behind = await page.evaluate(() =>
      Boolean(document.activeElement?.closest("main, footer")),
    );
    expect(behind, "focus reached the page behind the menu").toBe(false);

    // Escape closes it, returns focus to the button, and gives the page back.
    await summary.focus();
    await page.keyboard.press("Escape");
    await expect(page.locator("header details[open]")).toHaveCount(0);
    await expect(page.locator("main")).not.toHaveAttribute("inert", "");
    await expect(page.locator("footer")).not.toHaveAttribute("inert", "");
    await expect(summary).toBeFocused();
    await page.context().close();
  });

  test("a link in the menu opens the next page with nothing left inert", async ({
    browser,
  }) => {
    const page = await newPage(browser, PHONE);
    await page.goto("/");
    await expect(page.locator("main")).toBeVisible();
    await page.locator("header summary:visible").click();
    await page
      .locator("header details[open] a", { hasText: /How it works/ })
      .click();
    await page.waitForURL(/\/how-it-works/);
    await expect(page.locator("main")).not.toHaveAttribute("inert", "");
    await expect(page.locator("[inert]")).toHaveCount(0);
    await page.context().close();
  });

  test("without JavaScript the menu is a plain disclosure and nothing is inert", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: PHONE,
      javaScriptEnabled: false,
    });
    const page = await context.newPage();
    await page.goto("/");
    await page.locator("header summary:visible").click();
    await expect(page.locator("header details[open]")).toHaveCount(1);
    await expect(page.locator("[inert]")).toHaveCount(0);
    await context.close();
  });
});

test.describe("target size", () => {
  /** The box of every element a locator matches, in CSS pixels. */
  async function boxes(page: Page, selector: string) {
    return page.locator(selector).evaluateAll((elements) =>
      elements.map((element) => {
        const box = element.getBoundingClientRect();
        return {
          name:
            element.getAttribute("aria-label") ||
            element.textContent?.trim().slice(0, 30) ||
            element.tagName,
          width: Math.round(box.width),
          height: Math.round(box.height),
        };
      }),
    );
  }

  function atLeast44(
    found: Array<{ name: string; width: number; height: number }>,
  ) {
    expect(found.length).toBeGreaterThan(0);
    for (const box of found) {
      expect(box.height, `${box.name} height`).toBeGreaterThanOrEqual(44);
      expect(box.width, `${box.name} width`).toBeGreaterThanOrEqual(44);
    }
  }

  test("the header's actions are 44px under a mouse", async ({
    browser,
    baseURL,
  }) => {
    for (const locale of ["en", "ar"] as const) {
      const page = await newPage(browser, DESKTOP);
      await inLocale(page, baseURL, locale);
      await page.goto("/login");
      const found = await boxes(
        page,
        "header form button:visible, header a[href$='/register']:visible, header a[href$='/login']:visible",
      );
      for (const box of found) {
        expect(box.height, `${locale}: ${box.name}`).toBeGreaterThanOrEqual(44);
      }
      expect(found.length).toBeGreaterThanOrEqual(2);
      await page.context().close();
    }
  });

  test("Close in a sheet and in a dialog, the week presets and the compare remove button are 44px under a mouse", async ({
    browser,
  }) => {
    const page = await studentWithSaved(browser, 2, DESKTOP);

    // Compare remove: an icon button per school.
    await page.goto("/compare");
    await expect(page.getByRole("table")).toBeVisible();
    atLeast44(await boxes(page, "main table button[aria-label]"));

    // The filter sheet's Close, with a mouse at phone width.
    await page.setViewportSize(PHONE);
    await page.goto("/schools");
    await expect(page.locator('aside[data-hydrated="true"]')).toBeAttached();
    await page.locator("aside button[aria-haspopup=dialog]").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    atLeast44(await boxes(page, "dialog[open] button[aria-label='Close']"));
    await page.keyboard.press("Escape");

    // The weeks presets on a per-week course.
    await page.setViewportSize(DESKTOP);
    await page.goto("/schools");
    await page.locator("main article h3 a").first().click();
    await page.waitForURL(/\/schools\/[a-z0-9-]+$/);
    await schoolReady(page);
    await page
      .locator("main article")
      .first()
      .getByRole("link", { name: /^View course/ })
      .click();
    await page.waitForURL(/\/courses\//);
    await courseReady(page);
    const presets = await boxes(page, "#apply fieldset label");
    atLeast44(presets);
    await page.context().close();
  });
});

test.describe("reflow at 200% and 400% zoom", () => {
  const pages = [
    "/",
    "/schools",
    "/schools?courseType=general_english&level=b1&maxPrice=40000&currency=GBP&priceUnit=per_week",
    "/how-it-works",
    "/login",
    "/register",
    "/compare",
  ];

  for (const viewport of [ZOOM_200, ZOOM_400]) {
    test(`nothing scrolls sideways at ${viewport.width}px, in both languages`, async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(180_000);
      const page = await studentWithSaved(browser, 3, viewport);
      const slugs: string[] = [];
      await page.goto("/schools");
      const href = await page
        .locator("main article h3 a")
        .first()
        .getAttribute("href");
      slugs.push(href!);
      for (const locale of ["en", "ar"] as const) {
        await inLocale(page, baseURL, locale);
        for (const path of [...pages, ...slugs, "/dashboard"]) {
          await page.goto(path);
          // Let late content (a font swap, a reveal) settle.
          await page.evaluate(() => document.fonts.ready);
          const overflow = await page.evaluate(
            () =>
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
          );
          expect(
            overflow,
            `${locale} ${path} at ${viewport.width}px scrolls sideways`,
          ).toBeLessThanOrEqual(0);
        }
      }
      await page.context().close();
    });
  }
});

test.describe("focus is never lost to the body", () => {
  /** What has focus, as a short name; "body" is the failure. */
  const focusName = (page: Page) =>
    page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return "body";
      return (
        el.getAttribute("aria-label") ||
        el.textContent?.trim().slice(0, 30) ||
        el.localName
      );
    });

  test("a sheet and a dialog take focus in and give it back", async ({
    browser,
  }) => {
    const page = await newPage(browser, PHONE);
    await page.goto("/schools");
    await expect(page.locator('aside[data-hydrated="true"]')).toBeAttached();
    const opener = page.locator("aside button[aria-haspopup=dialog]");
    await opener.focus();
    await page.keyboard.press("Enter");
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    expect(
      await page.evaluate(() =>
        Boolean(document.activeElement?.closest("dialog")),
      ),
      "focus did not move into the sheet",
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(opener).toBeFocused();
    await page.context().close();
  });

  test("the account menu returns focus to its trigger on Escape and after a pick", async ({
    browser,
  }) => {
    const page = await studentWithSaved(browser, 0, DESKTOP);
    await page.goto("/");
    const trigger = page
      .locator("header summary", { hasText: /Account/ })
      .first();
    await expect(page.locator("main")).toBeVisible();
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("header details[open]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator("header details[open]")).toHaveCount(0);
    expect(await focusName(page)).not.toBe("body");
    await expect(trigger).toBeFocused();
    await page.context().close();
  });

  test("dismissing a toast from the keyboard does not drop focus on the body", async ({
    browser,
  }) => {
    const page = await newPage(browser, DESKTOP);
    await page.goto("/dev/design-system");
    const danger = page.getByRole("button", { name: "Danger" });
    await danger.scrollIntoViewIfNeeded();
    await danger.focus();
    await page.keyboard.press("Enter");
    const dismiss = page
      .locator("[data-toast-region]")
      .getByRole("button", { name: "Dismiss" });
    await dismiss.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-toast-region] > div")).toHaveCount(0);
    expect(await focusName(page)).not.toBe("body");
    await page.context().close();
  });
});

test.describe("the focus ring on every surface", () => {
  /**
   * Tab through a page and, for every stop, measure the ring against what it is
   * drawn on: the colour of the outline over the first opaque background
   * above the control. A ring drawn on a wrapper (a chip, a segment, the range
   * box) is read from the wrapper.
   */
  async function ringProblems(page: Page): Promise<string[]> {
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
      window.scrollTo(0, 0);
    });
    const problems: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < 160; i++) {
      await page.keyboard.press("Tab");
      // The ring's colour is transitioned (`transition-colors` covers
      // `outline-color`): measure it once it has arrived.
      // Bounded in the page: an animation that never ends cannot hold the test.
      await page.evaluate(() =>
        Promise.race([
          Promise.all(
            document
              .getAnimations()
              .filter(
                (a) => a.effect?.getComputedTiming().iterations !== Infinity,
              )
              .map((a) => a.finished.catch(() => null)),
          ),
          new Promise((resolve) => setTimeout(resolve, 1500)),
        ]),
      );
      const result = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return { done: true } as const;
        let mark = el.getAttribute("data-ring-id");
        if (!mark) {
          mark = String(Math.random());
          el.setAttribute("data-ring-id", mark);
        }
        const parse = (
          value: string,
        ): [number, number, number, number] | null => {
          const rgb = value.match(/rgba?\(([^)]+)\)/);
          if (rgb) {
            const [r, g, b, a = "1"] = rgb[1].split(/[ ,/]+/).filter(Boolean);
            return [Number(r), Number(g), Number(b), Number(a)];
          }
          const srgb = value.match(/color\(srgb ([^)]+)\)/);
          if (srgb) {
            const [r, g, b, a = "1"] = srgb[1].split(/[ /]+/).filter(Boolean);
            return [
              Number(r) * 255,
              Number(g) * 255,
              Number(b) * 255,
              Number(a),
            ];
          }
          return null;
        };
        const hasRing = (node: Element) => {
          const style = getComputedStyle(node);
          return (
            style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0
          );
        };
        // The element that draws the ring: itself, or the wrapper around a
        // visually hidden input.
        let ringEl: Element = el;
        for (
          let node: Element | null = el;
          node && node !== document.body;
          node = node.parentElement
        ) {
          if (hasRing(node)) {
            ringEl = node;
            break;
          }
        }
        if (!hasRing(ringEl)) {
          return {
            done: false,
            mark,
            name: el.getAttribute("aria-label") || el.localName,
            problem: "no outline on it or a wrapper",
          } as const;
        }
        const ring = parse(getComputedStyle(ringEl).outlineColor);
        // Backgrounds from the root down to the ring's parent, blended.
        const chain: Element[] = [];
        for (
          let node: Element | null = ringEl.parentElement;
          node;
          node = node.parentElement
        ) {
          chain.unshift(node);
        }
        let base: [number, number, number] = [255, 255, 255];
        let image = false;
        for (const node of chain) {
          const style = getComputedStyle(node);
          if (style.backgroundImage !== "none") image = true;
          const bg = parse(style.backgroundColor);
          if (bg && bg[3] > 0) {
            base = [0, 1, 2].map(
              (k) => bg[k] * bg[3] + base[k] * (1 - bg[3]),
            ) as [number, number, number];
          }
        }
        const lum = (c: number[]) => {
          const [r, g, b] = c.map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        if (!ring) {
          return {
            done: false,
            mark,
            name: el.localName,
            problem: "ring colour unreadable",
          } as const;
        }
        const ringOver = [0, 1, 2].map(
          (k) => ring[k] * ring[3] + base[k] * (1 - ring[3]),
        );
        const a = lum(ringOver);
        const b = lum(base);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        return {
          done: false,
          mark,
          name:
            el.getAttribute("aria-label") ||
            el.textContent?.trim().slice(0, 24) ||
            el.localName,
          ratio,
          image,
        } as const;
      });
      if (result.done) break;
      if (seen.has(result.mark)) break;
      seen.add(result.mark);
      if ("problem" in result) {
        problems.push(`${result.name}: ${result.problem}`);
      } else if (!result.image && result.ratio < 3) {
        problems.push(`${result.name}: ring ${result.ratio.toFixed(2)}:1`);
      }
    }
    if (seen.size < 10)
      problems.push(`only ${seen.size} tab stops were measured`);
    return problems;
  }

  for (const scheme of ["light", "dark"] as const) {
    test(`is 3:1 against what it is drawn on, ${scheme}`, async ({
      browser,
    }) => {
      test.setTimeout(240_000);
      const page = await studentWithSaved(browser, 3, DESKTOP);
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      const found: string[] = [];
      for (const path of ["/", "/schools", "/how-it-works", "/compare"]) {
        await page.goto(path);
        await expect(page.locator("main")).toBeVisible();
        found.push(...(await ringProblems(page)).map((p) => `${path} ${p}`));
      }
      await page.goto("/schools");
      await page.locator("main article h3 a").first().click();
      await page.waitForURL(/\/schools\/[a-z0-9-]+$/);
      await schoolReady(page);
      found.push(...(await ringProblems(page)).map((p) => `school ${p}`));
      expect(found).toEqual([]);
      await page.context().close();
    });
  }
});

test.describe("text spacing (WCAG 1.4.12)", () => {
  /**
   * Line height 1.5, letter spacing 0.12em, word spacing 0.16em and paragraph
   * spacing 2em, forced on everything, as the success criterion specifies.
   * Nothing may be cut off by the box it is in, and the page may not scroll
   * sideways. (A `line-clamp` on a card's description shortens text by design;
   * the full text is on the school's page.)
   */
  const SPACING = `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }`;

  for (const locale of ["en", "ar"] as const) {
    for (const width of [320, 360]) {
      test(`city cards keep their words inside, ${locale} at ${width}px`, async ({
        browser,
        baseURL,
      }) => {
        // The spacing probe injects a <style>, which the site's CSP refuses;
        // the policy is exercised in legal-and-discovery.spec.ts.
        const context = await browser.newContext({
          viewport: { width, height: 800 },
          bypassCSP: true,
        });
        await context.addCookies([
          { name: "bk_locale", value: locale, url: baseURL! },
        ]);
        const page = await context.newPage();
        for (const path of ["/", "/schools"]) {
          await page.goto(path);
          await page.addStyleTag({ content: SPACING });
          const clipped = await page.evaluate(() => {
            const out: string[] = [];
            for (const card of document.querySelectorAll<HTMLElement>(
              '[role="img"][data-band]',
            )) {
              const box = card.getBoundingClientRect();
              for (const text of card.querySelectorAll<HTMLElement>("p")) {
                const rect = text.getBoundingClientRect();
                if (
                  rect.right > box.right + 1 ||
                  rect.left < box.left - 1 ||
                  rect.bottom > box.bottom + 1 ||
                  text.scrollWidth > text.clientWidth + 1
                ) {
                  out.push(text.textContent ?? "");
                }
              }
            }
            return out;
          });
          expect(clipped, `${path}: words cut off by their card`).toEqual([]);
          const sideways = await page.evaluate(
            () =>
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
          );
          expect(sideways, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
        }
        await context.close();
      });
    }
  }
});

test.describe("the toast announcer", () => {
  test("only ever has messages added to it, never re-read or re-inserted", async ({
    browser,
  }) => {
    const page = await newPage(browser, DESKTOP);
    await page.goto("/dev/design-system");
    const announcer = page.locator("[data-toast-announcer]");
    // role=status is atomic by default and would read the whole region each time.
    await expect(announcer).toHaveAttribute("aria-atomic", "false");
    await page.evaluate(() => {
      const target = document.querySelector("[data-toast-announcer]")!;
      const log: string[] = [];
      (window as unknown as { __announced: string[] }).__announced = log;
      new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.addedNodes)
            log.push(`+${node.textContent}`);
          for (const node of record.removedNodes)
            log.push(`-${node.textContent}`);
        }
      }).observe(target, { childList: true });
    });

    const success = page.getByRole("button", { name: "Success", exact: true });
    const danger = page.getByRole("button", { name: "Danger", exact: true });
    await success.scrollIntoViewIfNeeded();
    await success.click();
    await danger.click();
    // The same message again while it is still showing: it moves to the end of
    // the drawn list, but not in the announcer.
    await success.click();
    await expect(page.locator("[data-toast-region] > div")).toHaveCount(2);

    const log = await page.evaluate(
      () => (window as unknown as { __announced: string[] }).__announced,
    );
    expect(log).toEqual(["+School saved.", "+Could not save. Try again."]);
    await page.context().close();
  });
});

test.describe("forced colours", () => {
  test("a checked segment is told apart from the others by its border", async ({
    browser,
  }) => {
    const page = await newPage(browser, DESKTOP);
    await page.emulateMedia({
      forcedColors: "active",
      reducedMotion: "reduce",
    });
    await page.goto("/dev/design-system");
    const widths = await page.evaluate(() => {
      const read = (selector: string) => {
        const span = document.querySelector<HTMLElement>(selector);
        return span ? getComputedStyle(span).borderTopWidth : "missing";
      };
      return {
        checked: read('input[name="ds-sort"]:checked + span'),
        unchecked: read('input[name="ds-sort"]:not(:checked) + span'),
      };
    });
    expect(widths.checked).not.toBe("missing");
    expect(widths.unchecked).not.toBe("missing");
    expect(
      parseFloat(widths.checked),
      "the checked segment's border is thicker than the others'",
    ).toBeGreaterThan(parseFloat(widths.unchecked));
    await page.context().close();
  });
});

test.describe("the journey rail", () => {
  test("marks exactly one step as the current one", async ({ browser }) => {
    const page = await studentWithSaved(browser, 0, DESKTOP);
    const call = caller(page);
    const school = await call(
      "GET",
      "/api/v1/schools/bayfront-school-of-english",
    );
    const course = school.body.data.courses[0];
    const created = await call("POST", "/api/v1/applications", {
      courseId: course.id,
      ...(course.priceUnit === "per_week" ? { durationWeeks: 2 } : {}),
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    await page.goto(`/applications/${created.body.data.id}`);
    await expect(page.locator('ol > li[aria-current="step"]')).toHaveCount(1);
    await page.context().close();
  });
});
