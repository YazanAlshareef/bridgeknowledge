import { expect, test } from "@playwright/test";

/** Real-data QA fixes that show only in a browser (items 5, 6, 8 and /register focus). */

test("the first control on /register shows a visible focus ring", async ({
  page,
}) => {
  await page.goto("/register");
  const radio = page.locator('input[name="role"]').first();
  await radio.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(radio).toBeFocused();
  const label = radio.locator("xpath=ancestor::label");
  const outline = await label.evaluate((el) => {
    const s = getComputedStyle(el);
    return { width: s.outlineWidth, style: s.outlineStyle };
  });
  expect(outline.style).not.toBe("none");
  expect(parseFloat(outline.width)).toBeGreaterThan(0);
});

test("Arabic prices use the same currency symbols as English", async ({
  page,
  baseURL,
}) => {
  await page
    .context()
    .addCookies([{ name: "bk_locale", value: "ar", url: baseURL! }]);
  await page.goto("/schools");
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/UK£|AU\$|\bUS\$/);
});

test("a page past the last one lands on the last page", async ({ page }) => {
  await page.goto("/schools?page=99");
  await expect(page).not.toHaveURL(/page=99/);
  await expect(page.locator("main article").first()).toBeVisible();
});

test("'/ week' stays on one line at 390px (Q11)", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(`${baseURL}/schools`);
  const rects = await page
    .locator("main span.whitespace-nowrap", { hasText: "/ week" })
    .evaluateAll((els) => els.map((el) => el.getClientRects().length));
  expect(rects.length).toBeGreaterThan(0);
  for (const count of rects) expect(count).toBe(1);
  await context.close();
});
