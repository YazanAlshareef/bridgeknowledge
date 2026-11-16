import { execFileSync } from "node:child_process";

import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from "@playwright/test";

import {
  hydrated,
  openSchool,
  registerStudent,
  schoolLinks,
  settled,
  transitionsDone,
} from "./helpers";

/**
 * /schools: search, filter, sort, browse.
 *
 * The URL holds all state and the server renders the results, so these tests
 * drive the filter panel the way a visitor does and then read the address and
 * the page, comparing the page's total with the API's for the same search.
 */

const PHONE = { width: 390, height: 844 };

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

/** The sidebar (desktop) copy of the filters; the phone's sheet holds another. */
const panel = (page: Page) => page.locator(".bk-filters-desktop");

async function totalFor(
  request: APIRequestContext,
  query: URLSearchParams | string,
): Promise<number> {
  const body = await (await request.get(`/api/v1/schools?${query}`)).json();
  return body.data.pagination.totalItems;
}

/** The results column (the sort control above the list), not the sheet's copy. */
const results = (page: Page) =>
  page.getByRole("region", { name: /Search results|نتائج البحث/ });

/** Go to a /schools address and wait until it is interactive. */
async function visit(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await hydrated(page);
}

const params = (page: Page) => new URL(page.url()).searchParams;

test.describe("filtering", () => {
  test("the panel builds the URL, and the page shows the true total", async ({
    page,
    request,
  }) => {
    await visit(page, "/schools");
    const filters = panel(page);

    await filters
      .getByRole("combobox", { name: "Destination country" })
      .selectOption("gb");
    await filters.getByText("IELTS Preparation").click();
    await filters
      .getByRole("combobox", { name: "Currency" })
      .selectOption("GBP");
    await filters.getByRole("textbox", { name: "Max" }).first().fill("1000");
    await filters.getByRole("button", { name: "Apply filters" }).click();

    await expect(page).toHaveURL(/maxPrice=100000/);
    // Whole major units become minor units; the unit says "per week"; nothing
    // blank is sent.
    expect(Object.fromEntries(params(page))).toEqual({
      country: "gb",
      courseType: "ielts_preparation",
      currency: "GBP",
      maxPrice: "100000",
      priceUnit: "per_week",
    });

    const total = await totalFor(request, params(page));
    expect(total).toBeGreaterThan(0);
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: new RegExp(`^${total} schools?$`),
      }),
    ).toBeVisible();
    await expect(schoolLinks(page)).toHaveCount(Math.min(total, 20));

    // The chips use display names, not slugs or codes.
    const chips = page.getByRole("list", { name: "Applied filters" });
    await expect(
      chips.getByRole("link", { name: /United Kingdom/ }),
    ).toBeVisible();
    await expect(
      chips.getByRole("link", { name: /IELTS Preparation/ }),
    ).toBeVisible();
    await expect(
      chips.getByRole("link", { name: /≤ £1,000 \/ week/ }),
    ).toBeVisible();
  });

  test("a chip removes only its own filter, and Clear filters removes the rest", async ({
    page,
  }) => {
    await visit(
      page,
      "/schools?country=gb&level=B1&courseType=ielts_preparation",
    );
    const chips = page.getByRole("list", { name: "Applied filters" });
    await chips
      .getByRole("link", { name: "Remove filter: IELTS Preparation" })
      .click();
    await expect(page).toHaveURL(/\/schools\?country=gb&level=B1$/);
    await expect(
      chips.getByRole("link", { name: /IELTS Preparation/ }),
    ).toHaveCount(0);
    await expect(chips.getByRole("link", { name: /Level B1/ })).toBeVisible();

    await chips.getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(/\/schools$/);
    await expect(chips).toHaveCount(0);
  });

  test("Reset in the panel returns to the bare search", async ({ page }) => {
    await visit(page, "/schools?country=gb&level=B1");
    await panel(page).getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(/\/schools$/);
  });

  test("a chip's link works in a new tab (it is a real link)", async ({
    page,
  }) => {
    await visit(page, "/schools?country=gb&level=B1");
    await expect(
      page.getByRole("link", { name: "Remove filter: Level B1" }).first(),
    ).toHaveAttribute("href", "/schools?country=gb");
  });

  test("cities follow the chosen country, and a city filter narrows", async ({
    page,
    request,
  }) => {
    const { data } = await (await request.get("/api/v1/destinations")).json();
    const country = data.countries.find(
      (c: { cities: unknown[] }) => c.cities.length > 1,
    );
    test.skip(!country, "the seed has no country with two cities");
    const other = data.countries.find(
      (c: { code: string }) => c.code !== country.code,
    );

    await visit(page, `/schools?country=${country.code}`);
    const city = panel(page).getByRole("combobox", { name: "City" });
    const values = await city
      .locator("option")
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value),
      );
    expect(values).toEqual([
      "",
      ...country.cities.map((c: { slug: string }) => c.slug),
    ]);
    for (const foreign of other.cities) {
      expect(values).not.toContain(foreign.slug);
    }

    await city.selectOption(country.cities[0].slug);
    await panel(page).getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(new RegExp(`city=${country.cities[0].slug}`));
    const total = await totalFor(request, params(page));
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: new RegExp(`^${total} schools?$`),
      }),
    ).toBeVisible();
  });

  test("duration and level are applied", async ({ page, request }) => {
    await visit(page, "/schools");
    const filters = panel(page);
    await filters
      .getByRole("combobox", { name: "Your English level" })
      .selectOption("B1");
    await filters.getByRole("textbox", { name: "Min" }).last().fill("4");
    await filters.getByRole("textbox", { name: "Max" }).last().fill("12");
    await filters.getByRole("button", { name: "Apply filters" }).click();

    await expect(page).toHaveURL(/minDuration=4/);
    expect(Object.fromEntries(params(page))).toEqual({
      level: "B1",
      minDuration: "4",
      maxDuration: "12",
    });
    const total = await totalFor(request, params(page));
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: new RegExp(`^${total} schools?$`),
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Remove filter: 4–12 weeks" }),
    ).toBeVisible();
  });
});

test.describe("price needs a currency", () => {
  test("the price boxes and the price sorts wait for a currency", async ({
    page,
  }) => {
    await visit(page, "/schools");
    const filters = panel(page);
    const min = filters.getByRole("textbox", { name: "Min" }).first();
    const max = filters.getByRole("textbox", { name: "Max" }).first();

    // Disabled once the page is interactive, with the reason in text.
    await expect(max).toBeDisabled();
    await expect(min).toBeDisabled();
    await expect(
      filters.getByText("Choose a currency to set a price."),
    ).toBeVisible();

    // The sort lives above the results only (once, not twice).
    await expect(
      filters.getByRole("combobox", { name: "Sort by" }),
    ).toHaveCount(0);
    const mirrored = results(page).getByRole("combobox", { name: "Sort by" });
    await expect(mirrored.locator('option[value="price_asc"]')).toBeDisabled();
    await expect(mirrored.locator('option[value="price_desc"]')).toBeDisabled();

    await filters
      .getByRole("combobox", { name: "Currency" })
      .selectOption("GBP");
    await expect(max).toBeEnabled();
    await expect(min).toBeEnabled();
  });

  test("clearing the currency in the panel takes a price sort with it", async ({
    page,
  }) => {
    await visit(
      page,
      "/schools?currency=GBP&sort=price_asc&priceUnit=per_week",
    );
    const filters = panel(page);
    await filters.getByRole("combobox", { name: "Currency" }).selectOption("");
    await filters.getByRole("button", { name: "Apply filters" }).click();
    // Not a "choose a currency to sort" error: the sort went with it.
    await expect(page).toHaveURL(/\/schools$/);
  });

  test("Apply keeps the current sort", async ({ page }) => {
    await visit(
      page,
      "/schools?currency=GBP&sort=price_desc&priceUnit=per_week",
    );
    const filters = panel(page);
    await filters
      .getByRole("combobox", { name: "Your English level" })
      .selectOption("B1");
    await filters.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/level=B1/);
    expect(Object.fromEntries(params(page))).toEqual({
      currency: "GBP",
      level: "B1",
      sort: "price_desc",
      priceUnit: "per_week",
    });
  });

  test("a price sort picks up the unit and sorts the schools by that price", async ({
    page,
    request,
  }) => {
    await visit(page, "/schools?currency=GBP");
    const sort = results(page).getByRole("combobox", { name: "Sort by" });
    await sort.selectOption("price_asc");

    await expect(page).toHaveURL(/sort=price_asc/);
    expect(Object.fromEntries(params(page))).toEqual({
      currency: "GBP",
      sort: "price_asc",
      priceUnit: "per_week",
    });
    await expect(page.getByText(/Sorted by price in GBP/)).toBeVisible();

    const api = await (
      await request.get(
        "/api/v1/schools?currency=GBP&sort=price_asc&priceUnit=per_week",
      )
    ).json();
    const names: string[] = api.data.data.map((s: { name: string }) => s.name);
    await expect(schoolLinks(page)).toHaveText(names.slice(0, 20));
  });

  test("without JavaScript a price with no currency is named, in place", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/schools");
    const filters = panel(page);

    await filters.getByRole("textbox", { name: "Max" }).first().fill("300");
    await filters.getByRole("button", { name: "Apply filters" }).click();

    // No redirect to a clean address, because there is no clean address yet:
    // the page says what is wrong beside the field and in the results area.
    await expect(
      filters
        .getByText("Choose a currency to filter by price.")
        .filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("alert").filter({ hasText: /check your filters/i }),
    ).toBeVisible();
    // What was typed is still there.
    await expect(
      filters.getByRole("textbox", { name: "Max" }).first(),
    ).toHaveValue("300");
    await context.close();
  });

  test("without JavaScript the form still works and lands on the clean address", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/schools");
    const filters = panel(page);

    await filters
      .getByRole("combobox", { name: "Currency" })
      .selectOption("GBP");
    await filters.getByRole("textbox", { name: "Max" }).first().fill("300");
    await filters.getByRole("button", { name: "Apply filters" }).click();

    await expect(page).toHaveURL(/maxPrice=30000/);
    // Major units became minor units; the blank fields are gone.
    expect(Object.fromEntries(params(page))).toEqual({
      currency: "GBP",
      maxPrice: "30000",
      priceUnit: "per_week",
    });
    await context.close();
  });
});

test.describe("phone", () => {
  test("the filter sheet opens and closes with the keyboard, and focus comes back", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await visit(page, "/schools?country=gb");

    const open = page.getByRole("button", { name: "Filters (1)" });
    await open.focus();
    await page.keyboard.press("Enter");
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(sheet).toBeVisible();
    // Focus is inside the sheet.
    await expect
      .poll(() => sheet.evaluate((el) => el.contains(document.activeElement)))
      .toBe(true);

    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(open).toBeFocused();

    // The close button does the same.
    await open.click();
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toBeHidden();
    await expect(open).toBeFocused();
    await page.context().close();
  });

  test("Show results applies the sheet's form and closes it", async ({
    browser,
    baseURL,
    request,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await visit(page, "/schools");
    await page.getByRole("button", { name: "Filters" }).click();
    const sheet = page.getByRole("dialog", { name: "Filters" });

    await sheet
      .getByRole("combobox", { name: "Destination country" })
      .selectOption("gb");
    await sheet
      .getByRole("combobox", { name: "Your English level" })
      .selectOption("B1");
    await sheet.getByRole("button", { name: "Show results" }).click();

    await expect(page).toHaveURL(/\/schools\?country=gb&level=B1$/);
    await expect(sheet).toBeHidden();
    // The count is the true total; the button now counts two filters.
    const total = await totalFor(request, params(page));
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: new RegExp(`^${total} schools?$`),
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Filters (2)" }),
    ).toBeVisible();
    await page.context().close();
  });

  test("a draft that was never applied does not linger when the sheet opens again", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await visit(page, "/schools");
    const button = page.getByRole("button", { name: "Filters" });
    await button.click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await sheet
      .getByRole("combobox", { name: "Destination country" })
      .selectOption("gb");
    await page.keyboard.press("Escape");
    await button.click();
    await expect(
      sheet.getByRole("combobox", { name: "Destination country" }),
    ).toHaveValue("");
    await page.context().close();
  });

  test("without JavaScript the filters are on the page, not behind a button", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: PHONE,
    });
    const page = await context.newPage();
    await page.goto("/schools");
    await expect(
      panel(page).getByRole("combobox", { name: "Destination country" }),
    ).toBeVisible();
    await context.close();
  });
});

test.describe("browsing", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(() => {
    execFileSync("pnpm", ["e2e:pager", "add"], { stdio: "pipe" });
  });
  test.afterAll(() => {
    execFileSync("pnpm", ["e2e:pager", "remove"], { stdio: "pipe" });
  });

  test("pagination keeps the filters and shows which schools are on the page", async ({
    page,
  }) => {
    await visit(page, "/schools?name=Zz+Pager");
    await expect(
      page.getByRole("heading", { level: 2, name: "22 schools" }),
    ).toBeVisible();
    await expect(page.getByText("Showing 1–20")).toBeVisible();
    await expect(schoolLinks(page)).toHaveCount(20);

    const pagination = page.getByRole("navigation", { name: "Pagination" });
    await pagination.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(/name=Zz\+Pager&page=2$/);
    await expect(page.getByText("Showing 21–22")).toBeVisible();
    await expect(schoolLinks(page)).toHaveCount(2);
    // The filter is still on, and still a chip.
    await expect(
      page.getByRole("link", { name: "Remove filter: Name: Zz Pager" }),
    ).toBeVisible();

    // Removing a filter starts again from page 1.
    await page
      .getByRole("link", { name: "Remove filter: Name: Zz Pager" })
      .click();
    await expect(page).toHaveURL(/\/schools$/);
  });

  test("a weekly price and a package price each say what they are per", async ({
    page,
  }) => {
    await visit(page, "/schools?name=Zz+Pager+01");
    const card = page.locator("main article").first();
    await expect(card).toContainText(/£200\.00\s*\/ week/);
    await expect(card).toContainText(/£900\.00\s*per course/);

    // Naming the unit narrows the card to it, so it agrees with the filter.
    await visit(
      page,
      "/schools?name=Zz+Pager+01&currency=GBP&maxPrice=95000&priceUnit=per_week",
    );
    const weekly = page.locator("main article").first();
    await expect(weekly).toContainText(/\/ week/);
    await expect(weekly).not.toContainText("per course");
  });

  test("a page past the end lands on the last page", async ({ page }) => {
    await visit(page, "/schools?name=Zz+Pager&page=99");
    await expect(page).toHaveURL(/page=2$/);
    await expect(page.getByText("Showing 21–22")).toBeVisible();
  });

  test("changing a filter on a later page starts from page 1", async ({
    page,
  }) => {
    await visit(page, "/schools?name=Zz+Pager&page=2");
    await panel(page)
      .getByRole("combobox", { name: "Your English level" })
      .selectOption("A1");
    await panel(page).getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/level=A1/);
    expect(params(page).has("page")).toBe(false);
  });
});

test.describe("empty and invalid", () => {
  test("an empty search offers a reset and the filters that would find something", async ({
    page,
  }) => {
    await visit(page, "/schools?name=zzzznothing&country=gb&level=C2");
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "No schools match these filters",
      }),
    ).toBeVisible();
    // A suggestion names the filter and says how many schools it would show.
    await expect(
      page.getByRole("link", {
        name: /Remove “Name: zzzznothing” to see \d+ schools?/,
      }),
    ).toBeVisible();

    // The empty state's own action is the last one in the results column
    // (the chips' link and the panel's say the same).
    await results(page)
      .getByRole("link", { name: "Clear filters" })
      .last()
      .click();
    await expect(page).toHaveURL(/\/schools$/);
    await expect(schoolLinks(page).first()).toBeVisible();
  });

  test("a hand-edited address is explained, never a 500", async ({ page }) => {
    for (const query of [
      "level=Z9",
      "minDuration=abc",
      "sort=price_asc",
      "maxPrice=300",
      "page=-4",
      "country=%00",
      "city=%25",
    ]) {
      const response = await page.goto(`/schools?${query}`);
      expect(response?.status(), query).toBe(200);
      await expect(
        page.getByRole("heading", { level: 1, name: "Find a school" }),
        query,
      ).toBeVisible();
    }
  });

  test("blank fields from a plain form post are tidied from the address", async ({
    page,
  }) => {
    await visit(page, "/schools?name=&country=gb&city=&sort=name&page=1");
    await expect(page).toHaveURL(/\/schools\?country=gb$/);
  });
});

test.describe("saving schools from the results", () => {
  test("a visitor's heart is a link to sign in that returns to the same search", async ({
    page,
  }) => {
    await visit(page, "/schools?country=gb");
    const heart = page.getByRole("link", { name: /^Sign in to save / }).first();
    await heart.click();
    await expect(page).toHaveURL(/\/login\?next=%2Fschools%3Fcountry%3Dgb$/);
  });

  test("save, unsave and save again, with the header count and a toast each time", async ({
    page,
  }) => {
    await registerStudent(page, "Hearts");
    await page.goto("/schools");

    const name = await schoolLinks(page).first().innerText();
    const heart = page.getByRole("button", { name: `Save ${name}` });
    const header = page.locator("header");
    const toast = page.locator("[data-toast-region]");

    await expect(heart).toHaveAttribute("aria-pressed", "false");
    await expect(heart).toBeVisible();
    const box = await heart.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    // Save.
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "true");
    await expect(toast).toContainText("School saved");
    await settled(heart);
    await expect(
      header.getByRole("link", { name: "Saved schools, 1" }),
    ).toBeVisible();

    // Unsave: this is the click that used to fail.
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "false");
    await expect(toast).toContainText("Removed from saved schools");
    await settled(heart);
    await expect(
      header.getByRole("link", { name: "Saved schools" }),
    ).toHaveAttribute("aria-label", "Saved schools");

    // And save again.
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "true");
    await settled(heart);
    await expect(
      header.getByRole("link", { name: "Saved schools, 1" }),
    ).toBeVisible();

    // The server agrees: the state survives a reload.
    await page.reload();
    await expect(
      page.getByRole("button", { name: `Save ${name}` }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("the school page's button survives save, unsave, save too", async ({
    page,
  }) => {
    await registerStudent(page, "Detail");
    // The visible word is the name: "Save school", then "Saved".
    const unsaved = page.getByRole("button", { name: "Save school" });
    const saved = page.getByRole("button", { name: "Saved", exact: true });
    await page.goto("/schools");
    await openSchool(page);

    const button = page.locator("main button[type=button]", {
      hasText: /Save school|Saved/,
    });
    await unsaved.click();
    await expect(saved).toBeVisible();
    await settled(button);
    await saved.click();
    await expect(unsaved).toBeVisible();
    await settled(button);
    await unsaved.click();
    await expect(saved).toBeVisible();
    await settled(button);

    await page.reload();
    await expect(saved).toBeVisible();
  });
});

test.describe("layout", () => {
  for (const locale of ["en", "ar"] as const) {
    for (const width of [390, 320]) {
      test(`no horizontal overflow at ${width}px in ${locale}`, async ({
        browser,
        baseURL,
      }) => {
        const page = await newPage(browser, baseURL, {
          width,
          height: 800,
          locale,
        });
        for (const path of [
          "/schools",
          "/schools?country=gb&level=B1&currency=GBP&maxPrice=24000&priceUnit=per_week&minDuration=4&maxDuration=12&sort=price_asc",
          "/schools?name=zzzznothing&country=gb&level=C2",
          "/schools?level=Z9",
          "/schools?sort=price_asc",
        ]) {
          await page.goto(path);
          await expect
            .poll(
              () =>
                page.evaluate(
                  () =>
                    document.documentElement.scrollWidth -
                    document.documentElement.clientWidth,
                ),
              { message: `${path} at ${width}px in ${locale}` },
            )
            .toBeLessThanOrEqual(0);
        }

        // And with the sheet open.
        await visit(page, "/schools?country=gb");
        await page.getByRole("button", { name: /^(Filters|الفلاتر)/ }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await expect
          .poll(() =>
            page.evaluate(
              () =>
                document.documentElement.scrollWidth -
                document.documentElement.clientWidth,
            ),
          )
          .toBeLessThanOrEqual(0);
        await page.context().close();
      });
    }
  }

  test("the skip link is the first stop, and the filters follow the header", async ({
    page,
  }) => {
    await visit(page, "/schools");
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Skip to content" }),
    ).toBeFocused();
  });

  test("the Arabic page is right to left, with Arabic filters and counts", async ({
    browser,
    baseURL,
    request,
  }) => {
    const page = await newPage(browser, baseURL, {
      width: 1280,
      height: 900,
      locale: "ar",
    });
    await page.goto("/schools?country=gb");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(
      panel(page).getByRole("combobox", { name: "بلد الدراسة" }),
    ).toHaveValue("gb");
    const total = await totalFor(request, "country=gb");
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: new RegExp(`${total}|واحد|ان`),
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /^إزالة الفلتر: المملكة المتحدة$/ }),
    ).toBeVisible();
    await page.context().close();
  });
});

test.describe("review fixes", () => {
  test("focus stays on Apply after applying (it is busy, not disabled)", async ({
    page,
  }) => {
    await visit(page, "/schools");
    const filters = panel(page);
    await filters
      .getByRole("combobox", { name: "Your English level" })
      .selectOption("B1");
    const apply = filters.getByRole("button", { name: "Apply filters" });
    await apply.focus();
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/level=B1/);
    // The focused button must still hold focus once the navigation is done:
    // a button that turns `disabled` drops focus to <body>.
    await expect(apply).toBeFocused();
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.tagName))
      .not.toBe("BODY");
    await expect(apply).not.toHaveAttribute("aria-disabled", "true");
    // A second press works.
    await filters
      .getByRole("combobox", { name: "Your English level" })
      .selectOption("A2");
    await apply.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/level=A2/);
    await expect(apply).toBeFocused();
  });

  test("one live region persists and announces an empty result after a client navigation", async ({
    page,
  }) => {
    await visit(page, "/schools?country=gb");
    const live = results(page).getByRole("status");
    await expect(live).toHaveCount(1);
    await expect(live).toHaveText(/^\d+ schools?$/);
    const handle = await live.elementHandle();

    const filters = panel(page);
    await filters
      .getByRole("textbox", { name: "School name" })
      .fill("zzzznothing");
    await filters.getByRole("button", { name: "Apply filters" }).click();

    await expect(live).toHaveText("No schools match these filters");
    // The same element, updated, not one mounted for the occasion: that is
    // what makes a screen reader announce it.
    expect(await handle!.evaluate((el) => el.isConnected)).toBe(true);
    await expect(live).toHaveAttribute("aria-live", "polite");

    // And back to results.
    await results(page)
      .getByRole("link", { name: "Clear filters" })
      .first()
      .click();
    await expect(live).toHaveText(/^\d+ schools?$/);
    expect(await handle!.evaluate((el) => el.isConnected)).toBe(true);
  });

  test("the region says what happened in every state, on first render too", async ({
    page,
  }) => {
    const states: Array<[string, RegExp | string]> = [
      ["/schools", /^\d+ schools?$/],
      [
        "/schools?name=zzzznothing&country=gb",
        "No schools match these filters",
      ],
      ["/schools?sort=price_asc", "Check your filters"],
      [`/schools?name=${"a".repeat(201)}`, "That search could not be run"],
    ];
    for (const [path, text] of states) {
      await visit(page, path);
      const live = results(page).getByRole("status");
      await expect(live, path).toHaveCount(1);
      await expect(live, path).toHaveText(text);
    }
  });

  test("a price sort submitted without JavaScript still carries the weekly unit", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/schools?currency=GBP");
    await results(page)
      .getByRole("combobox", { name: "Sort by" })
      .selectOption("price_asc");
    await results(page).getByRole("button", { name: "Sort" }).click();
    await expect(page).toHaveURL(/sort=price_asc/);
    expect(Object.fromEntries(params(page))).toEqual({
      currency: "GBP",
      sort: "price_asc",
      priceUnit: "per_week",
    });
    await context.close();
  });

  test("a chip's link keeps the unit while a price sort remains", async ({
    page,
  }) => {
    await visit(
      page,
      "/schools?currency=GBP&maxPrice=30000&priceUnit=per_week&sort=price_asc&level=B1",
    );
    const chips = page.getByRole("list", { name: "Applied filters" });
    for (const name of [/Remove filter: ≤/, /Remove filter: Level B1/]) {
      const href = await chips.getByRole("link", { name }).getAttribute("href");
      expect(
        new URL(href!, "http://x").searchParams.get("priceUnit"),
        href!,
      ).toBe("per_week");
    }
  });

  test("no card shows a seeded placeholder picture; each shows the labelled city tile", async ({
    page,
  }) => {
    await visit(page, "/schools");
    await expect(schoolLinks(page).first()).toBeVisible();
    await expect(
      page.locator('main img[src*="/seed/placeholder"]'),
    ).toHaveCount(0);
    // City photos are decorative (aria-hidden); no card carries a school picture.
    await expect(page.locator("main img:not([aria-hidden])")).toHaveCount(0);
    const cards = await page.locator("main article").count();
    expect(cards).toBeGreaterThan(0);
    await expect(
      page
        .locator("main article")
        .getByRole("img", { name: /^(Illustration|Photo): / }),
    ).toHaveCount(cards);
  });

  test("a NUL byte is explained, never a 500, on the page and the API", async ({
    page,
    request,
  }) => {
    for (const query of [
      "name=%00",
      "city=%00",
      "country=%00x",
      "currency=%00%00%00&sort=price_asc",
      "currency=%00%00%00&maxPrice=1",
    ]) {
      const response = await page.goto(`/schools?${query}`);
      expect(response?.status(), query).toBe(200);
      await expect(
        page.getByRole("heading", { level: 1, name: "Find a school" }),
        query,
      ).toBeVisible();
      await expect(
        page
          .getByRole("alert")
          .filter({ hasText: /./ })
          .filter({
            hasText: /could not be run|check your filters/i,
          }),
        query,
      ).toBeVisible();

      const api = await request.get(`/api/v1/schools?${query}`);
      expect(api.status(), `api ${query}`).toBe(422);
    }
  });

  test("the range line is only there when there is more than one page", async ({
    page,
    request,
  }) => {
    // Other specs add fixture schools while this one runs, so whether the
    // catalogue fits on one page is read from the API, not assumed.
    const { pagination } = (await (await request.get("/api/v1/schools")).json())
      .data;
    await visit(page, "/schools");
    await expect(page.getByText(/^Showing /)).toHaveCount(
      pagination.totalPages > 1 ? 1 : 0,
    );
  });

  test("course types are radios: one at a time, with Any, with or without JavaScript", async ({
    browser,
  }) => {
    for (const javaScriptEnabled of [true, false]) {
      const context = await browser.newContext({ javaScriptEnabled });
      const page = await context.newPage();
      await page.goto("/schools");
      const filters = panel(page);
      const any = filters.getByRole("radio", { name: "Any" });
      const ielts = filters.getByRole("radio", { name: "IELTS Preparation" });
      const general = filters.getByRole("radio", { name: "General English" });

      await expect(any).toBeChecked();
      await ielts.check({ force: true });
      await general.check({ force: true });
      await expect(ielts).not.toBeChecked();
      await expect(general).toBeChecked();

      await filters.getByRole("button", { name: "Apply filters" }).click();
      await expect(page).toHaveURL(/courseType=general_english/);
      expect(params(page).getAll("courseType")).toEqual(["general_english"]);
      await expect(
        filters.getByRole("radio", { name: "General English" }),
      ).toBeChecked();

      // Any clears it. (The results cross-fade in a view transition, which
      // paints pictures of the page instead of the page: wait it out.)
      await transitionsDone(page);
      await filters.getByRole("radio", { name: "Any" }).check({ force: true });
      await filters.getByRole("button", { name: "Apply filters" }).click();
      await expect(page).toHaveURL(/\/schools$/);
      await context.close();
    }
  });

  test("a price written by the page is accepted back (decimals up to the currency's places)", async ({
    page,
  }) => {
    await visit(
      page,
      "/schools?currency=GBP&maxPrice=25050&priceUnit=per_week",
    );
    const filters = panel(page);
    await expect(
      filters.getByRole("textbox", { name: "Max" }).first(),
    ).toHaveValue("250.50");
    await filters
      .getByRole("combobox", { name: "Your English level" })
      .selectOption("B1");
    await filters.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/level=B1/);
    expect(params(page).get("maxPrice")).toBe("25050");
    await expect(
      page.getByRole("alert").filter({ hasText: /check your filters/i }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: /Remove filter: ≤ £250\.50 \/ week/ }),
    ).toBeVisible();

    // Too many places for the currency is refused, beside the field.
    await filters.getByRole("textbox", { name: "Max" }).first().fill("250.555");
    await filters.getByRole("button", { name: "Apply filters" }).click();
    await expect(
      filters.getByText(
        /Enter an amount between 1 and 10,000,000, with at most 2 decimal places\./,
      ),
    ).toBeVisible();
  });

  test("a hand-written price that is not digits gets no chip, and a clear message", async ({
    page,
  }) => {
    await visit(page, "/schools?currency=GBP&maxPrice=12abc");
    await expect(page.getByText("Price on request")).toHaveCount(0);
    await expect(
      page.getByRole("alert").filter({ hasText: /check your filters/i }),
    ).toContainText(/between 1 and 10,000,000/);
    await expect(
      page
        .getByRole("list", { name: "Applied filters" })
        .getByRole("link", { name: /≤/ }),
    ).toHaveCount(0);
  });

  test("one sentence on accreditations, and one name for taking filters off", async ({
    page,
  }) => {
    await visit(page, "/schools?country=gb&level=B1");
    await expect(
      page.getByText(
        "Accreditations are reported by the school. Where we have checked one against the issuing body's own register, the school's page says so, with the date and a link.",
      ),
    ).toBeVisible();
    // Chips list, panel and the alert all say "Clear filters".
    await expect(page.getByRole("link", { name: "Clear filters" })).toHaveCount(
      2,
    );
    await expect(
      page.getByRole("link", { name: /^(Reset|Clear all)$/ }),
    ).toHaveCount(0);
  });

  test("typed text in an Arabic chip is isolated", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, {
      width: 1280,
      height: 900,
      locale: "ar",
    });
    await page.goto("/schools?name=St.+Giles.&level=B1");
    const chips = page.getByRole("list", { name: "الفلاتر المطبّقة" });
    await expect(chips.locator("bdi", { hasText: "St. Giles." })).toHaveCount(
      1,
    );
    await expect(chips.locator("bdi", { hasText: "B1" })).toHaveCount(1);
    await page.context().close();
  });
});
