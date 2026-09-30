import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * The page shell: skip link, header, footer, and the designed 404.
 *
 * Everything here is about chrome that is on every page, so it is driven the
 * way a visitor drives it: by keyboard where a keyboard is the point, and at
 * phone width where the layout changes.
 */

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

async function newPage(
  browser: Browser,
  baseURL: string | undefined,
  options: { width: number; height: number; locale?: "en" | "ar" },
): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
  });
  await context.addCookies([
    { name: "bk_locale", value: options.locale ?? "en", url: baseURL! },
  ]);
  return context.newPage();
}

async function registerStudent(page: Page): Promise<void> {
  await page.goto("/register");
  await page.getByLabel("First name").fill("Shell");
  await page.getByLabel("Last name").fill("Student");
  await page
    .getByLabel("Email")
    .fill(
      `e2e-shell-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
    );
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);
}

test.describe("skip link", () => {
  test("is the first Tab stop, and Enter moves focus into <main>", async ({
    page,
  }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");

    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    // Visible once focused, not clipped away.
    const box = await skip.boundingBox();
    expect(box!.width).toBeGreaterThan(40);
    expect(box!.height).toBeGreaterThanOrEqual(36);

    await page.keyboard.press("Enter");
    const inMain = await page.evaluate(() => {
      const main = document.getElementById("main");
      return Boolean(main && main.contains(document.activeElement));
    });
    expect(inMain).toBe(true);
  });

  test("every page has a #main to land on, in Arabic too", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, { ...DESKTOP, locale: "ar" });
    for (const path of ["/", "/schools", "/login", "/register", "/no-such"]) {
      await page.goto(path);
      await expect(page.locator("main#main")).toHaveCount(1);
      await expect(page.locator("main#main")).toHaveAttribute("tabindex", "-1");
    }
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "انتقل إلى المحتوى" }),
    ).toBeFocused();
    await page.context().close();
  });
});

test.describe("header", () => {
  test("phone: the Menu button opens a full-height panel, Escape closes it", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await page.goto("/");

    const button = page.locator('header summary[aria-label="Menu"]');
    await expect(button).toBeVisible();
    // The desktop navigation is not on a phone.
    await expect(
      page.locator("header nav").first().getByRole("link", {
        name: "Find a school",
      }),
    ).toBeHidden();

    await button.click();
    const panel = page.locator("header details[open] > div");
    await expect(
      panel.getByRole("link", { name: "Find a school" }),
    ).toBeVisible();
    // Fills the screen under the 64px header, not just the header's height.
    const box = await panel.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(63);
    expect(box!.height).toBeGreaterThan(PHONE.height - 80);
    // The page behind does not scroll while it is open.
    expect(
      await page.evaluate(() => document.documentElement.style.overflow),
    ).toBe("hidden");
    // Rows are thumb-sized.
    const row = await panel
      .getByRole("link", { name: "Find a school" })
      .boundingBox();
    expect(row!.height).toBeGreaterThanOrEqual(44);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(button).toBeFocused();
    expect(
      await page.evaluate(() => document.documentElement.style.overflow),
    ).toBe("");
    await page.context().close();
  });

  test("phone: following a link in the panel closes it", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await page.goto("/");
    await page.locator('header summary[aria-label="Menu"]').click();
    await page
      .locator("header details[open] > div")
      .getByRole("link", { name: "Find a school" })
      .click();
    await expect(page).toHaveURL(/\/schools$/);
    await expect(page.locator("header details[open]")).toHaveCount(0);
    await page.context().close();
  });

  test("phone: the menu works without JavaScript", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      viewport: PHONE,
      javaScriptEnabled: false,
    });
    await context.addCookies([
      { name: "bk_locale", value: "en", url: baseURL! },
    ]);
    const page = await context.newPage();
    await page.goto("/");
    await page.locator('header summary[aria-label="Menu"]').click();
    await expect(
      page
        .locator("header details[open] > div")
        .getByRole("link", { name: "Create account" }),
    ).toBeVisible();
    await context.close();
  });

  test("desktop: Destinations opens with the catalogue, Escape closes it", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, DESKTOP);
    await page.goto("/");

    const trigger = page.locator("header summary", {
      hasText: "Destinations",
    });
    await trigger.click();
    const panel = page.locator("header details[open] > div");
    await expect(
      panel.getByRole("link", { name: "All destinations" }),
    ).toBeVisible();
    // Every country link is a real search (the catalogue has a school for it).
    const href = await panel
      .locator('a[href^="/schools?country="]')
      .first()
      .getAttribute("href");
    expect(href).toMatch(/^\/schools\?country=[a-z]{2}$/);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();

    // The phone menu button is not on desktop.
    await expect(
      page.locator('header summary[aria-label="Menu"]'),
    ).toBeHidden();
    await page.context().close();
  });

  test("desktop: a visitor is offered Sign in and Create account, and no Saved link", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, DESKTOP);
    await page.goto("/");
    const header = page.locator("header");
    await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(
      header.getByRole("link", { name: "Create account" }),
    ).toBeVisible();
    await expect(header.locator('a[href="/compare"]')).toHaveCount(0);
    await page.context().close();
  });

  test("a signed-in student sees Saved, and its count follows what they save", async ({
    page,
  }) => {
    await registerStudent(page);
    const header = page.locator("header");

    // The heart is there with no number while nothing is saved.
    const saved = header.getByRole("link", { name: "Saved schools" });
    await expect(saved).toBeVisible();
    await expect(saved).toHaveAttribute("href", "/compare");
    await expect(saved).toHaveAttribute("aria-label", "Saved schools");

    for (const [index, count] of [
      [0, 1],
      [1, 2],
    ] as const) {
      await page.goto("/schools");
      await page
        .getByRole("link", { name: /view school/i })
        .nth(index)
        .click();
      await page.getByRole("button", { name: "Save school" }).click();
      await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
      await expect(
        header.getByRole("link", { name: `Saved schools, ${count}` }),
      ).toBeVisible();
    }

    // The account menu holds the dashboard link and Sign out.
    await header.locator("summary", { hasText: "Account" }).click();
    await expect(header.getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(
      header.getByRole("button", { name: "Sign out" }),
    ).toBeVisible();
  });

  test("the header stays put while the page scrolls", async ({ page }) => {
    await page.goto("/schools");
    await page.evaluate(() => window.scrollTo(0, 400));
    const top = await page
      .locator("header")
      .evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBe(0);
    const height = await page
      .locator("header")
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(height).toBe(64);
  });
});

test.describe("footer", () => {
  test("carries the compliance line and the language switch, in both languages", async ({
    browser,
    baseURL,
  }) => {
    for (const [locale, compliance, toggle] of [
      ["en", /not a government authority/, "عربي"],
      ["ar", /ليست جهة حكومية/, "English"],
    ] as const) {
      const page = await newPage(browser, baseURL, { ...DESKTOP, locale });
      await page.goto("/");
      const footer = page.locator("footer");
      await expect(footer.getByText(compliance)).toBeVisible();
      await expect(footer.getByRole("button", { name: toggle })).toBeVisible();
      await expect(footer.getByText(/© \d{4}/)).toBeVisible();
      await page.context().close();
    }
  });

  test("is an ink band: dark in the page's light theme, with a visible focus ring", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, DESKTOP);
    await page.goto("/");
    const footer = page.locator("footer");
    const background = await footer.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    // The band token, not paper.
    expect(background).not.toBe("rgb(246, 244, 239)");
    const [r, g, b] = background.match(/\d+/g)!.map(Number);
    expect(r! + g! + b!).toBeLessThan(120);

    // A keyboard press first, so the focus that follows is a keyboard focus
    // and `:focus-visible` applies.
    await page.keyboard.press("Tab");
    const link = footer.getByRole("link", { name: "Find a school" });
    await link.focus();
    // The light band ring (#8FA0FF), not cobalt. Polled: outline-color is
    // part of the link's colour transition.
    await expect
      .poll(() => link.evaluate((el) => getComputedStyle(el).outlineColor))
      .toBe("rgb(143, 160, 255)");
    await page.context().close();
  });
});

test.describe("404", () => {
  test("an unknown address answers 404 with the designed page", async ({
    page,
  }) => {
    const response = await page.goto("/no-such-page");
    expect(response!.status()).toBe(404);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "We couldn't find that page",
      }),
    ).toBeVisible();
    await expect(page.getByText("404")).toBeVisible();
    await expect(
      page.locator("main").getByRole("link", { name: "Find a school" }),
    ).toHaveAttribute("href", "/schools");
    await expect(
      page.locator("main").getByRole("link", { name: "Go home" }),
    ).toHaveAttribute("href", "/");
    // The site chrome is still around it.
    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();
  });

  test("says it in Arabic when the visitor reads Arabic", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, { ...PHONE, locale: "ar" });
    const response = await page.goto("/no-such-page");
    expect(response!.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "ما لقينا هذه الصفحة" }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.context().close();
  });
});

test.describe("no horizontal overflow at 390px", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`/, /schools and a school page, in ${locale}`, async ({
      browser,
      baseURL,
    }) => {
      const page = await newPage(browser, baseURL, { ...PHONE, locale });

      await page.goto("/schools");
      const slugHref = await page
        .locator('a[href^="/schools/"]')
        .first()
        .getAttribute("href");
      expect(slugHref).toMatch(/^\/schools\/[a-z0-9-]+$/);

      for (const path of ["/", "/schools", slugHref!, "/no-such-page"]) {
        await page.goto(path);
        const { scroll, client } = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
        }));
        expect(scroll, `${locale} ${path} scrollWidth`).toBeLessThanOrEqual(
          client,
        );
        // With the phone menu open, too: the panel is fixed to the viewport.
        await page
          .locator(
            `header summary[aria-label="${locale === "ar" ? "القائمة" : "Menu"}"]`,
          )
          .click();
        const open = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
        }));
        expect(open.scroll, `${locale} ${path} menu open`).toBeLessThanOrEqual(
          open.client,
        );
        await page.keyboard.press("Escape");
      }
      await page.context().close();
    });
  }
});

test("pages arrive in the first response, not behind a loading fallback", async ({
  request,
}) => {
  // A `loading.tsx` streams the page inside a Suspense boundary: without
  // JavaScript the content stays in a hidden div and the visitor sees only
  // the skeleton, and a `notFound()` inside it answers 200. Neither is
  // acceptable, so no boundary may appear on the pages that matter most.
  for (const path of ["/", "/schools"]) {
    const html = await (await request.get(path)).text();
    expect(html, `${path} has a Suspense boundary`).not.toContain(
      '<template id="B:',
    );
    expect(html, `${path} ships a busy region`).not.toContain(
      'aria-busy="true"',
    );
  }
});

test("the favicon is served", async ({ request }) => {
  const response = await request.get("/icon.svg");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/svg+xml");
});
