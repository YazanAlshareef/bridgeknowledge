import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * /how-it-works (W7a): public, in both languages, with the stages, what the
 * platform does and does not do, how parents and agents are linked, and the
 * FAQ that used to be on the homepage.
 */

const PHONE = { width: 390, height: 844 };
const SMALL_PHONE = { width: 320, height: 640 };
const DESKTOP = { width: 1440, height: 900 };

async function open(
  browser: Browser,
  baseURL: string | undefined,
  options: { width: number; height: number; locale: "en" | "ar" },
): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
  });
  await context.addCookies([
    { name: "bk_locale", value: options.locale, url: baseURL! },
  ]);
  const page = await context.newPage();
  await page.goto("/how-it-works");
  return page;
}

const overflowOf = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test.describe("how it works", () => {
  test("renders its sections for a visitor with no account", async ({
    page,
  }) => {
    const response = await page.goto("/how-it-works");
    expect(response!.status()).toBe(200);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "From first search to first day of class",
    );
    const stages = page.getByRole("region", {
      name: "The stages we keep track of",
    });
    await expect(stages.getByRole("listitem")).toHaveCount(9);

    const does = page.getByRole("region", {
      name: "What Bridge Knowledge does and does not do",
    });
    await expect(does).toContainText("not a government authority");
    await expect(does).toContainText("do not issue visas");
    await expect(does).toContainText("never converted");
    await expect(does).toContainText("reported by the school");
    await expect(does).toContainText(
      "Where we have checked one against the issuing body's own register",
    );

    const people = page.getByRole("region", {
      name: "Parents: the student decides",
    });
    await expect(
      people.getByRole("heading", { name: "For parents" }),
    ).toBeVisible();
    // Agency accounts are paused (D-0052): no agents section.
    await expect(
      people.getByRole("heading", { name: "For agents" }),
    ).toHaveCount(0);
    await expect(people).toContainText("only once the student accepts");

    // Closing call to action.
    await expect(
      page.getByRole("region", { name: "Ready to start?" }).getByRole("link", {
        name: "Create an account",
      }),
    ).toHaveAttribute("href", "/register");
  });

  test("the FAQ is here, opens and closes, and works without JavaScript", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    await context.addCookies([
      { name: "bk_locale", value: "en", url: baseURL! },
    ]);
    const page = await context.newPage();
    await page.goto("/how-it-works");

    const faq = page.getByRole("region", { name: "Questions families ask" });
    await expect(faq.locator("details")).toHaveCount(6);
    const visa = faq.locator("details", {
      hasText: "Can Bridge Knowledge get me a visa?",
    });
    await expect(visa).not.toHaveAttribute("open", "");
    await visa.locator("summary").click();
    await expect(visa).toHaveAttribute("open", "");
    await expect(visa).toContainText("no platform can grant one");
    await visa.locator("summary").click();
    await expect(visa).not.toHaveAttribute("open", "");

    // The parent answer no longer says linking is unavailable.
    await expect(faq).not.toContainText("isn't available yet");
    await expect(faq).toContainText("The student has to accept the link first");
    await context.close();
  });

  test("is linked from the header and the footer", async ({ page }) => {
    await page.goto("/schools");
    await page
      .getByRole("navigation", { name: "Primary" })
      .getByRole("link", { name: "How it works" })
      .click();
    await expect(page).toHaveURL(/\/how-it-works$/);

    await page.goto("/schools");
    await page
      .getByRole("navigation", { name: "Footer" })
      .getByRole("link", { name: "How it works" })
      .click();
    await expect(page).toHaveURL(/\/how-it-works$/);
  });

  test("is in the phone menu", async ({ browser, baseURL }) => {
    const page = await open(browser, baseURL, { ...PHONE, locale: "en" });
    await page.goto("/schools");
    await page.locator('header summary[aria-label="Menu"]').click();
    await page
      .locator("header")
      .getByRole("link", { name: "How it works" })
      .click();
    await expect(page).toHaveURL(/\/how-it-works$/);
    await page.context().close();
  });

  test("the skip link is the first Tab stop and lands in <main>", async ({
    page,
  }) => {
    await page.goto("/how-it-works");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    const inMain = await page.evaluate(() => {
      const main = document.getElementById("main");
      return Boolean(main && main.contains(document.activeElement));
    });
    expect(inMain).toBe(true);
    await expect(page.locator("main#main")).toHaveCount(1);
  });

  test("reads right to left in Arabic, with the Arabic FAQ", async ({
    browser,
    baseURL,
  }) => {
    const page = await open(browser, baseURL, { ...DESKTOP, locale: "ar" });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "من أول بحث إلى أول يوم دراسة",
    );
    await expect(
      page.getByRole("region", { name: "أسئلة تهم الطلاب وأهاليهم" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "المراحل اللي نتابعها معك" })
        .getByRole("listitem"),
    ).toHaveCount(9);
    await page.context().close();
  });

  for (const locale of ["en", "ar"] as const) {
    for (const size of [PHONE, SMALL_PHONE, DESKTOP]) {
      test(`never scrolls sideways at ${size.width}px (${locale})`, async ({
        browser,
        baseURL,
      }) => {
        const page = await open(browser, baseURL, { ...size, locale });
        // Open every answer: the longest content is the likeliest to overflow.
        for (const summary of await page
          .locator("main details summary")
          .all()) {
          await summary.click();
        }
        expect(await overflowOf(page)).toBeLessThanOrEqual(0);
        await page.context().close();
      });
    }
  }
});
