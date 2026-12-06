import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";

/**
 * Motion pass 2, steps M1, M2 and M4 (docs/design/MOTION_PLAN.md): the dialog
 * backdrop leaves with its panel, the controls that had no press now have one,
 * and the menus enter. Frames are read from the page's own animation frames, so
 * a test sees an entrance without having to catch one by luck.
 */

type Locale = "en" | "ar";

const PHONE = { width: 390, height: 844 } as const;
const MENU_LABEL = { en: "Menu", ar: "القائمة" } as const;

async function openPage(
  browser: Browser,
  baseURL: string | undefined,
  options: BrowserContextOptions & { locale?: Locale } = {},
): Promise<Page> {
  const { locale = "en", ...rest } = options;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...rest,
  });
  await context.addCookies([
    { name: "bk_locale", value: locale, url: baseURL! },
  ]);
  return context.newPage();
}

/**
 * Click `open`, then read `opacity`, `translate`, the animation name and the
 * left edge of `selector` once per animation frame.
 */
const frames = (page: Page, selector: string, open: string, count = 24) =>
  page.evaluate(
    async ({ selector, open, count }) => {
      const panel = document.querySelector<HTMLElement>(selector)!;
      const samples: {
        opacity: string;
        translate: string;
        running: number;
        left: number;
      }[] = [];
      document.querySelector<HTMLElement>(open)!.click();
      await new Promise<void>((done) => {
        const tick = () => {
          const style = getComputedStyle(panel);
          samples.push({
            opacity: style.opacity,
            translate: style.translate,
            running: panel.getAnimations().length,
            left: Math.round(panel.getBoundingClientRect().left),
          });
          if (samples.length < count) requestAnimationFrame(tick);
          else done();
        };
        requestAnimationFrame(tick);
      });
      return samples;
    },
    { selector, open, count },
  );

test.describe("M1: a dialog's backdrop leaves with its panel", () => {
  test("it is gone when the panel is, not part-way through its fade", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    await page.getByTestId("open-dialog").click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toHaveCount(1);
    // Wait out the entrance so the backdrop starts its exit from full.
    await expect
      .poll(() =>
        dialog.evaluate((el) => getComputedStyle(el, "::backdrop").opacity),
      )
      .toBe("1");
    const closing = await page.evaluate(async () => {
      const el = document.querySelector<HTMLDialogElement>("dialog[open]")!;
      let last = "1";
      let own = "";
      let backdrop = "";
      const loop = () => {
        if (el.hasAttribute("data-closing") && !own) {
          own = getComputedStyle(el).transitionDuration;
          backdrop = getComputedStyle(el, "::backdrop").transitionDuration;
        }
        if (el.open) last = getComputedStyle(el, "::backdrop").opacity;
        if (el.open) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      // The Dialog's Escape: `cancel` asks the parent to close it.
      el.dispatchEvent(new Event("cancel", { cancelable: true }));
      await new Promise<void>((done) => {
        const wait = () => (el.open ? requestAnimationFrame(wait) : done());
        wait();
      });
      return { last, own, backdrop };
    });
    expect(closing.own).toBe("0.12s");
    expect(closing.backdrop).toBe(closing.own);
    // The last frame the backdrop was drawn: nearly gone (it was about 0.4).
    expect(Number(closing.last)).toBeLessThan(0.2);
    await page.context().close();
  });
});

test.describe("M2: press parity", () => {
  test("chips, a segmented option and the language switch shrink while pressed", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    const targets = [
      page.locator('label:has(input[name="ds-chip"])').first(),
      page.locator('label:has(input[name="ds-sort"])').first(),
      page
        .locator('header form[action="/api/v1/preferences/locale"] button')
        .first(),
    ];
    for (const target of targets) {
      await target.scrollIntoViewIfNeeded();
      const box = (await target.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await expect
        .poll(() => target.evaluate((el) => getComputedStyle(el).scale))
        .toBe("0.97");
      expect(
        await target.evaluate((el) => getComputedStyle(el).transitionProperty),
      ).toBe("scale");
      // Release away from the control, so it is not also chosen or switched.
      await page.mouse.move(2, 2);
      await page.mouse.up();
      await expect
        .poll(() => target.evaluate((el) => getComputedStyle(el).scale))
        .toBe("none");
    }
    await page.context().close();
  });

  test("with reduced motion nothing shrinks", async ({ browser, baseURL }) => {
    const page = await openPage(browser, baseURL, { reducedMotion: "reduce" });
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    // A chip (new) and a Button (its override had too little specificity).
    for (const target of [
      page.locator('label:has(input[name="ds-chip"])').first(),
      page.getByTestId("open-dialog"),
    ]) {
      await target.scrollIntoViewIfNeeded();
      const box = (await target.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      expect(
        await target.evaluate((el) => getComputedStyle(el).scale),
      ).not.toBe("0.97");
      await page.mouse.move(2, 2);
      await page.mouse.up();
    }
    await page.context().close();
  });

  test("the language switch says it is busy while the answer is on its way", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.route("**/api/v1/preferences/locale", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue().catch(() => {});
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const toggle = page
      .locator('header form[action="/api/v1/preferences/locale"] button')
      .first();
    await expect(toggle).not.toHaveAttribute("aria-busy", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-busy", "true");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await page.context().close();
  });
});

test.describe("M4: the menus enter", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`the phone menu enters (opacity and translate over 200 ms) and its icons trade places, ${locale}`, async ({
      browser,
      baseURL,
    }) => {
      const page = await openPage(browser, baseURL, {
        locale,
        viewport: PHONE,
      });
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      const samples = await frames(
        page,
        "header .bk-nav-panel",
        `header summary[aria-label="${MENU_LABEL[locale]}"]`,
      );
      // It starts from the closed look, passes through the middle, and rests.
      expect(samples[0].running).toBe(1);
      expect(Number(samples[0].opacity)).toBeLessThan(1);
      expect(
        samples.some((s) => Number(s.opacity) > 0 && Number(s.opacity) < 1),
      ).toBe(true);
      expect(samples.at(-1)).toMatchObject({ opacity: "1", running: 0 });
      expect(samples.at(-1)!.translate).toMatch(/^(none|0px)( 0px)?$/);
      // Only the block axis moves, so the panel is never off to one side.
      expect(new Set(samples.map((s) => s.left))).toEqual(new Set([0]));
      // The two icons have traded places: the menu glyph is gone, the x drawn.
      const icons = await page
        .locator('header summary[aria-label] svg[aria-hidden="true"]')
        .evaluateAll((all) =>
          all.slice(0, 2).map((icon) => getComputedStyle(icon).opacity),
        );
      expect(icons).toEqual(["0", "1"]);
      await page.context().close();
    });

    test(`a menu enters, then rests at the edge it started on, ${locale}`, async ({
      browser,
      baseURL,
    }) => {
      const page = await openPage(browser, baseURL, {
        locale,
        viewport: PHONE,
      });
      await page.goto("/dev/design-system");
      await page.waitForLoadState("networkidle");
      const menu = page.locator("main details:has(> .bk-menu-panel)").first();
      await menu.scrollIntoViewIfNeeded();
      // Put the trigger a few pixels from the edge its panel would hang over, so
      // the panel has to open on the other one: the case the edge rule is for.
      await menu.evaluate(
        (el, side) => {
          el.setAttribute("data-menu-under-test", "");
          el.setAttribute("style", `position:fixed;top:120px;${side}:4px`);
        },
        locale === "en" ? "left" : "right",
      );
      const samples = await frames(
        page,
        "[data-menu-under-test] > .bk-menu-panel",
        "[data-menu-under-test] > summary",
      );
      expect(samples[0].running).toBe(1);
      expect(Number(samples[0].opacity)).toBeLessThan(1);
      expect(samples.at(-1)).toMatchObject({ opacity: "1", running: 0 });
      // The edge was chosen before the first frame: it is flipped, and it does
      // not move sideways afterwards. (Headless Chromium ran the old `toggle`
      // listener before the first frame too, so this guards the behaviour; it
      // does not by itself prove the old one was late.)
      await expect(
        page.locator("[data-menu-under-test] > .bk-menu-panel"),
      ).toHaveAttribute("data-flipped", "");
      expect(new Set(samples.map((s) => s.left)).size).toBe(1);
      // And it is on the screen.
      const box = (await page
        .locator("[data-menu-under-test] > .bk-menu-panel")
        .boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(PHONE.width);
      await page.context().close();
    });

    test(`a menu near the edge is placed in the same microtask as the click, before any task or paint, ${locale}`, async ({
      browser,
      baseURL,
    }) => {
      const page = await openPage(browser, baseURL, {
        locale,
        viewport: PHONE,
      });
      await page.goto("/dev/design-system");
      await page.waitForLoadState("networkidle");
      const flipped = await page.evaluate(
        async (side) => {
          const menu = document.querySelector<HTMLElement>(
            "main details:has(> .bk-menu-panel)",
          )!;
          menu.setAttribute("style", `position:fixed;top:120px;${side}:4px`);
          const panel = menu.querySelector<HTMLElement>(".bk-menu-panel")!;
          const before = panel.hasAttribute("data-flipped");
          menu.querySelector("summary")!.click();
          // One microtask, no await on a task or a frame: a `toggle` listener
          // (a queued task) cannot have run by now, an observer of `open` has.
          await Promise.resolve();
          return { before, after: panel.hasAttribute("data-flipped") };
        },
        locale === "en" ? "left" : "right",
      );
      expect(flipped).toEqual({ before: false, after: true });
      await page.context().close();
    });

    test(`with reduced motion the phone menu has no animation, ${locale}`, async ({
      browser,
      baseURL,
    }) => {
      const page = await openPage(browser, baseURL, {
        locale,
        viewport: PHONE,
        reducedMotion: "reduce",
      });
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      const samples = await frames(
        page,
        "header .bk-nav-panel",
        `header summary[aria-label="${MENU_LABEL[locale]}"]`,
        8,
      );
      for (const sample of samples) {
        expect(sample).toMatchObject({ opacity: "1", running: 0 });
      }
      await page.context().close();
    });
  }
});
