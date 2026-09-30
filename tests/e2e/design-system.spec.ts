import { expect, test } from "@playwright/test";

/**
 * The reference page is also the only place the interactive primitives (native
 * dialog, sheet, tabs) run in a real browser, so their keyboard behaviour is
 * asserted here rather than trusted.
 */
test.describe("/dev/design-system", () => {
  test("renders, and the dialog traps focus in and returns it on Escape", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    await expect(
      page.getByRole("heading", { level: 1, name: "Design system" }),
    ).toBeVisible();

    const trigger = page.getByTestId("open-dialog");
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("dialog", { name: "Remove from shortlist?" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.evaluate((el) => el.contains(document.activeElement)),
    ).resolves.toBe(true);
    // The page behind must not scroll while it is open.
    await expect(
      page.evaluate(() => document.documentElement.style.overflow),
    ).resolves.toBe("hidden");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(
      page.evaluate(() => document.documentElement.style.overflow),
    ).resolves.toBe("");
  });

  test("the sheet opens, and a click on its backdrop closes it", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const trigger = page.getByTestId("open-sheet");
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();

    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(sheet).toBeVisible();
    await expect(
      sheet.getByRole("button", { name: "Show results" }),
    ).toBeVisible();

    // The sheet is at the bottom (phone) or the right edge (desktop), so the
    // top-left corner is always backdrop.
    await page.mouse.click(5, 5);
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("controlled tabs move with the arrow keys, Home and End", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const list = page.getByRole("tablist", { name: "Sample tabs" });
    await list.scrollIntoViewIfNeeded();

    const first = list.getByRole("tab", { name: "Overview" });
    const second = list.getByRole("tab", { name: "Courses" });
    const third = list.getByRole("tab", { name: "Accommodation" });

    await first.focus();
    await expect(first).toHaveAttribute("aria-selected", "true");

    await page.keyboard.press("ArrowRight");
    await expect(second).toHaveAttribute("aria-selected", "true");
    await expect(first).toHaveAttribute("aria-selected", "false");
    await expect(second).toBeFocused();
    await expect(page.getByTestId("tabs-value")).toContainText("tab-1");

    await page.keyboard.press("End");
    await expect(third).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(first).toHaveAttribute("aria-selected", "true");
  });

  test("in Arabic the arrow keys follow the reading direction", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    await context.addCookies([
      { name: "bk_locale", value: "ar", url: baseURL! },
    ]);
    const page = await context.newPage();
    await page.goto("/dev/design-system");

    const list = page.getByRole("tablist", { name: "تبويبات تجريبية" });
    await list.scrollIntoViewIfNeeded();
    const tabs = list.getByRole("tab");
    await tabs.first().focus();

    // ArrowLeft is "next" in right-to-left.
    await page.keyboard.press("ArrowLeft");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowRight");
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");

    await context.close();
  });

  test("the menu closes on Escape and returns focus to its trigger", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const summary = page.locator("#overlays summary").first();
    await summary.scrollIntoViewIfNeeded();
    await summary.click();
    await expect(page.locator("#overlays details[open]").first()).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.locator("#overlays details[open]")).toHaveCount(0);
    await expect(summary).toBeFocused();
  });

  test("a toast is announced in the live region and can be dismissed", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const success = page.getByRole("button", { name: "Success" });
    await success.scrollIntoViewIfNeeded();
    await success.click();

    const region = page.locator('[role="status"][aria-live="polite"]');
    await expect(region).toContainText("Saved to your shortlist.");
    await region.getByRole("button", { name: "Dismiss" }).click();
    await expect(region).not.toContainText("Saved to your shortlist.");
  });

  test("never scrolls sideways on a phone, in either language", async ({
    browser,
    baseURL,
  }) => {
    for (const locale of ["en", "ar"]) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
      });
      await context.addCookies([
        { name: "bk_locale", value: locale, url: baseURL! },
      ]);
      const page = await context.newPage();
      await page.goto("/dev/design-system");

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(overflow, `horizontal overflow in ${locale}`).toBeLessThanOrEqual(
        0,
      );
      await context.close();
    }
  });

  test("is kept out of search engines", async ({ page }) => {
    await page.goto("/dev/design-system");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
  });
});
