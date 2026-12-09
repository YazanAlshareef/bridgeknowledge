import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";

/**
 * Motion pass 2, step M1 (docs/design/MOTION_PLAN.md), read in a real browser:
 * the dialog backdrop leaves with its panel, a pressed Button honours reduced
 * motion, the Filters sheet gives focus back, and a Menu near the screen's edge
 * is placed before anything can be painted.
 */

type Locale = "en" | "ar";

const PHONE = { width: 390, height: 844 } as const;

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

test.describe("a dialog's backdrop leaves with its panel", () => {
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

test.describe("the press honours reduced motion", () => {
  async function pressedScale(page: Page) {
    const button = page.getByTestId("open-dialog");
    await button.scrollIntoViewIfNeeded();
    const box = (await button.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    // Held past the 120 ms transition, so a late shrink would show too.
    await page.waitForTimeout(300);
    const scale = await button.evaluate((el) => getComputedStyle(el).scale);
    // Released away from the button, so it does not also open the dialog.
    await page.mouse.move(2, 2);
    await page.mouse.up();
    return scale;
  }

  test("a Button shrinks while pressed with motion on", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    expect(await pressedScale(page)).toBe("0.97");
    await page.context().close();
  });

  test("and does not with prefers-reduced-motion: reduce", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, { reducedMotion: "reduce" });
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    expect(await pressedScale(page)).not.toBe("0.97");
    await page.context().close();
  });
});

test.describe("the Filters sheet gives focus back", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`after Escape focus is on the Filters button, ${locale}`, async ({
      browser,
      baseURL,
    }) => {
      const page = await openPage(browser, baseURL, {
        locale,
        viewport: PHONE,
      });
      await page.goto("/schools");
      await expect(page.locator('aside[data-hydrated="true"]')).toBeAttached();
      const filters = page.locator('aside button[aria-haspopup="dialog"]');
      // A tap, not a keyboard focus: the opener must be what had focus then.
      await filters.click();
      const sheet = page.getByRole("dialog");
      await expect(sheet).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await expect(filters).toBeFocused();
      await page.context().close();
    });
  }
});

test.describe("a Menu near the edge is placed before anything is painted", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`data-flipped is set one microtask after the click, before any task or frame, ${locale}`, async ({
      browser,
      baseURL,
    }) => {
      const page = await openPage(browser, baseURL, {
        locale,
        viewport: PHONE,
      });
      await page.goto("/dev/design-system");
      await page.waitForLoadState("networkidle");
      const state = await page.evaluate(
        async (side) => {
          const menu = document.querySelector<HTMLElement>(
            "main details:has(> div[data-surface].absolute)",
          )!;
          // A few pixels from the edge the panel would hang over: it has to
          // open from the other edge.
          menu.setAttribute("style", `position:fixed;top:120px;${side}:4px`);
          const panel = menu.querySelector<HTMLElement>("div[data-surface]")!;
          const before = panel.hasAttribute("data-flipped");
          menu.querySelector("summary")!.click();
          // One microtask, no wait for a task or a frame: a `toggle` listener (a
          // queued task) cannot have run by now, an observer of `open` has.
          await Promise.resolve();
          return { before, after: panel.hasAttribute("data-flipped") };
        },
        locale === "en" ? "left" : "right",
      );
      expect(state).toEqual({ before: false, after: true });
      await page.context().close();
    });
  }
});
