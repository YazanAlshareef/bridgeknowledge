import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

import { openSchool, settled } from "./helpers";

/**
 * Save two schools, then see them side by side.
 *
 * The homepage promises a comparison. This proves the promise has a working
 * page behind it, reached the way a visitor would reach it.
 */

test("saves two schools and compares them side by side", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("First name").fill("Compare");
  await page.getByLabel("Last name").fill("Student");
  await page
    .getByLabel("Email")
    .fill(
      `e2e-compare-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
    );
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);

  // One saved school is not a comparison: no link yet, and the page says why.
  await expect(
    page.getByRole("link", { name: "Compare saved schools" }),
  ).toHaveCount(0);

  const names: string[] = [];
  for (const index of [0, 1]) {
    await page.goto("/schools");
    await openSchool(page, index);
    names.push(await page.getByRole("heading", { level: 1 }).innerText());
    const save = page.locator("main button", { hasText: /Save school|Saved/ });
    await save.click();
    await expect(save).toHaveText(/Saved/);
    // The heart flips at once; wait for the server's answer before leaving
    // the page, or the request is abandoned.
    await settled(save);
  }

  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Compare saved schools" }).click();
  await expect(page).toHaveURL(/\/compare$/);

  const table = page.getByRole("table", {
    name: "Comparison of selected schools",
  });
  for (const name of names) {
    await expect(table.getByRole("link", { name })).toBeVisible();
  }
  // A price row, with each school's own currency.
  await expect(
    table.getByRole("rowheader", { name: "Starting tuition" }),
  ).toBeVisible();
});

test("sends an anonymous visitor to sign in first", async ({ page }) => {
  await page.goto("/compare");
  await expect(page).toHaveURL(/\/login\?next=\/compare/);
});

/*
 * W7a: the comparison as a table from `lg` and stacked cards below it, and a
 * remove button on every school.
 */

const PHONE = { width: 390, height: 844 };
const SMALL_PHONE = { width: 320, height: 640 };
const DESKTOP = { width: 1440, height: 900 };

/** A signed-in browser context with two schools saved, made over the API. */
async function savedTwo(
  browser: Browser,
  baseURL: string | undefined,
  options: { width: number; height: number; locale: "en" | "ar" },
): Promise<{
  page: Page;
  context: BrowserContext;
  names: string[];
  /** Fact rows the table and each card show for these two schools. */
  expectedRows: number;
}> {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
  });
  await context.addCookies([
    { name: "bk_locale", value: options.locale, url: baseURL! },
  ]);
  const page = await context.newPage();
  await page.goto("/");

  // From inside the page, so the session cookie lands in the browser's own
  // jar: the session cookie is `Secure`, which the API request context does
  // not send over plain http, and a browser does for localhost.
  const call = (method: string, path: string, body?: object) =>
    page.evaluate(
      async ([m, p, b]) => {
        const response = await fetch(p as string, {
          method: m as string,
          headers: { "content-type": "application/json" },
          body: b ? JSON.stringify(b) : undefined,
        });
        return {
          status: response.status,
          body: await response.json().catch(() => null),
        };
      },
      [method, path, body] as const,
    );

  const registered = await call("POST", "/api/v1/auth/register", {
    email: `e2e-compare-api-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
    password: "a long enough password",
    role: "student",
    firstName: "Compare",
    lastName: "Phone",
    preferredLocale: options.locale,
  });
  expect(registered.status).toBe(201);

  const listed = await call("GET", "/api/v1/schools?pageSize=3");
  const picked = listed.body.data.data.slice(0, 2) as Array<{
    id: string;
    name: string;
    lessonsPerWeek: { min: number; max: number } | null;
    weeks: { min: number; max: number | null } | null;
    ageRange: { min: number | null; max: number | null } | null;
    courseTypes: string[];
  }>;
  for (const school of picked) {
    const saved = await call("POST", "/api/v1/shortlist", {
      schoolId: school.id,
    });
    expect(saved.status).toBe(201);
  }

  // The compare page hides a fact no compared school publishes (D-0081 cycle,
  // PR 109), so the row count depends on the picked schools' data, not on a
  // fixed number. Each predicate is true when the fact is unpublished.
  const unpublishedFacts = [
    (school: (typeof picked)[number]) => !school.lessonsPerWeek,
    (school: (typeof picked)[number]) => !school.weeks,
    (school: (typeof picked)[number]) => !school.ageRange,
    (school: (typeof picked)[number]) => school.courseTypes.length === 0,
  ];
  const hiddenRows = unpublishedFacts.filter((unpublished) =>
    picked.every(unpublished),
  ).length;

  return {
    page,
    context,
    names: picked.map((school) => school.name),
    expectedRows: 8 - hiddenRows,
  };
}

const overflowOf = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test.describe("compare layouts", () => {
  for (const locale of ["en", "ar"] as const) {
    for (const size of [PHONE, SMALL_PHONE]) {
      test(`stacks one card per school at ${size.width}px (${locale}) and never scrolls sideways`, async ({
        browser,
        baseURL,
      }) => {
        const { page, context, names, expectedRows } = await savedTwo(
          browser,
          baseURL,
          { ...size, locale },
        );
        await page.goto("/compare");

        // No table below lg: the cards are the comparison.
        await expect(page.getByRole("table")).toHaveCount(0);
        await expect(page.locator("main article")).toHaveCount(2);
        for (const name of names) {
          await expect(
            page.locator("main article").getByRole("link", { name }),
          ).toBeVisible();
        }
        // Each card is the same fact rows as a description list.
        const firstCard = page.locator("main article").first();
        await expect(firstCard.locator("dt")).toHaveCount(expectedRows);
        await expect(page.locator("html")).toHaveAttribute(
          "dir",
          locale === "ar" ? "rtl" : "ltr",
        );

        expect(await overflowOf(page)).toBeLessThanOrEqual(0);
        await context.close();
      });
    }

    test(`draws a table with a sticky first column on a desktop (${locale})`, async ({
      browser,
      baseURL,
    }) => {
      const { page, context, names, expectedRows } = await savedTwo(
        browser,
        baseURL,
        { ...DESKTOP, locale },
      );
      await page.goto("/compare");

      const table = page.getByRole("table");
      await expect(table).toBeVisible();
      // The cards are still in the page, but not drawn.
      await expect(page.locator("main article").first()).toBeHidden();
      for (const name of names) {
        await expect(table.getByRole("link", { name })).toBeVisible();
      }
      // One row per fact, and each school's header carries its city tile.
      await expect(table.getByRole("rowheader")).toHaveCount(expectedRows);
      // The picture is decorative inside a header (the column is named by the
      // school alone, W9), so it is not in the accessibility tree.
      await expect(table.locator("[data-band]")).toHaveCount(2);
      await expect(table.getByRole("img")).toHaveCount(0);
      const headerName = await table
        .getByRole("columnheader")
        .nth(1)
        .evaluate((el) => {
          const by = el.getAttribute("aria-labelledby");
          return by
            ? (document.getElementById(by)?.textContent ?? "").trim()
            : "";
        });
      expect(names, `a school's name heads its column`).toContain(headerName);

      const sticky = await table
        .getByRole("rowheader")
        .first()
        .evaluate((el) => getComputedStyle(el).position);
      expect(sticky).toBe("sticky");

      // The label column sits on the inline-start edge: left in English,
      // right in Arabic.
      const label = await table.getByRole("rowheader").first().boundingBox();
      const school = await table.getByRole("columnheader").nth(1).boundingBox();
      if (locale === "ar") expect(label!.x).toBeGreaterThan(school!.x);
      else expect(label!.x).toBeLessThan(school!.x);

      expect(await overflowOf(page)).toBeLessThanOrEqual(0);
      await context.close();
    });
  }

  test("a school's price lines are each in their own currency, never converted", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await savedTwo(browser, baseURL, {
      ...DESKTOP,
      locale: "en",
    });
    await page.goto("/compare");
    const tuition = page
      .getByRole("table")
      .getByRole("row")
      .filter({
        has: page.getByRole("rowheader", { name: "Starting tuition" }),
      });
    await expect(tuition).toBeVisible();
    // Every figure carries a currency symbol or code and what it is per.
    const cells = tuition.getByRole("cell");
    for (let index = 0; index < (await cells.count()); index++) {
      await expect(cells.nth(index)).toHaveText(/[£$€]|[A-Z]{3}/);
      await expect(cells.nth(index)).toHaveText(/\/ week|per course|per night/);
    }
    // And the page never ranks them.
    await expect(
      page.getByText(/cheapest|lowest price|best value/i),
    ).toHaveCount(0);
    await context.close();
  });
});

test("removes a school from the comparison, with a toast, until none are left", async ({
  browser,
  baseURL,
}) => {
  const { page, context, names } = await savedTwo(browser, baseURL, {
    ...DESKTOP,
    locale: "en",
  });
  await page.goto("/compare");
  const table = page.getByRole("table");
  // Wait for hydration: a press before it would do nothing.
  await expect(table.getByRole("link", { name: names[0]! })).toBeVisible();

  await page
    .getByRole("button", { name: `Remove ${names[0]} from saved schools` })
    .click();
  await expect(
    page.locator("[data-toast-region]").getByText("Removed from saved schools"),
  ).toBeVisible();
  await expect(table.getByRole("link", { name: names[0]! })).toHaveCount(0);
  // One saved school is not a comparison, and the page says so. It is a card
  // now, not a one-column table (see "one saved school" below).
  await expect(
    page.locator("main article").getByRole("link", { name: names[1]! }),
  ).toBeVisible();
  await expect(
    page.getByText("You have saved one school. Save another"),
  ).toBeVisible();
  // Focus went to the heading rather than into the void.
  await expect(page.locator("#compare-title")).toBeFocused();

  await page
    .getByRole("button", { name: `Remove ${names[1]} from saved schools` })
    .click();
  await expect(
    page.getByRole("heading", { name: "No saved schools yet" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Browse schools" }).click();
  await expect(page).toHaveURL(/\/schools$/);

  // The API agrees: the shortlist is empty.
  const shortlist = await page.evaluate(async () =>
    (await fetch("/api/v1/shortlist")).json(),
  );
  expect(shortlist.data).toHaveLength(0);
  await context.close();
});

test("removes a school from the stacked cards on a phone, in Arabic", async ({
  browser,
  baseURL,
}) => {
  const { page, context, names } = await savedTwo(browser, baseURL, {
    ...PHONE,
    locale: "ar",
  });
  await page.goto("/compare");
  const card = page.locator("main article").filter({ hasText: names[0]! });
  await expect(card.getByRole("link", { name: names[0]! })).toBeVisible();

  await page
    .getByRole("button", { name: `أزل ${names[0]} من المعاهد المحفوظة` })
    .click();
  await expect(
    page
      .locator("[data-toast-region]")
      .getByText("تمت الإزالة من المعاهد المحفوظة"),
  ).toBeVisible();
  await expect(page.locator("main article")).toHaveCount(1);
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);
  await context.close();
});

test("the empty state offers the way to a search", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("First name").fill("Empty");
  await page.getByLabel("Last name").fill("Compare");
  await page
    .getByLabel("Email")
    .fill(
      `e2e-compare-empty-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
    );
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/compare");
  await expect(
    page.getByRole("heading", { name: "No saved schools yet" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Browse schools" }),
  ).toHaveAttribute("href", "/schools");
});

test.describe("one saved school", () => {
  test("is a card of a sane size at 1440, not a one-column table with a page-wide tile", async ({
    browser,
    baseURL,
  }) => {
    const { page, context, names } = await savedTwo(browser, baseURL, {
      ...DESKTOP,
      locale: "en",
    });
    // Down to one: remove the first school from the table.
    await page.goto("/compare");
    await expect(
      page.getByRole("table").getByRole("link", { name: names[0]! }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: `Remove ${names[0]} from saved schools` })
      .click();
    await expect(
      page.getByText("You have saved one school. Save another"),
    ).toBeVisible();

    // No table for one school; the card is what is left.
    await expect(page.getByRole("table")).toHaveCount(0);
    const card = page.locator("main article");
    await expect(card).toHaveCount(1);
    await expect(card.getByRole("link", { name: names[1]! })).toBeVisible();
    const tile = (await card.getByRole("img").boundingBox())!;
    expect(tile.width).toBeLessThan(420);
    expect(tile.height).toBeLessThan(330);
    expect(await overflowOf(page)).toBeLessThanOrEqual(0);

    // And it is the same on a fresh load.
    await page.reload();
    await expect(page.getByRole("table")).toHaveCount(0);
    const again = (await page
      .locator("main article")
      .getByRole("img")
      .boundingBox())!;
    expect(again.width).toBeLessThan(420);
    await context.close();
  });
});
