import { expect, test } from "@playwright/test";

test.describe("public homepage", () => {
  test("renders the value proposition and journey stages", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Study English abroad",
    );

    // Matched on the section's accessible name. The visible heading is "What
    // happens after you choose"; an earlier version of this test looked for
    // /journey/i, which stopped matching the moment that heading was reworded
    // while the list itself was unchanged.
    const journey = page.getByRole("region", {
      name: /what happens after you choose/i,
    });
    await expect(journey.getByRole("listitem")).toHaveCount(9);
  });

  test("links a course type to a working filtered search", async ({ page }) => {
    await page.goto("/");

    const courseTypes = page.getByRole("region", {
      name: /find the right kind of course/i,
    });
    await expect(courseTypes.getByRole("listitem")).toHaveCount(8);

    await courseTypes.getByRole("link", { name: /IELTS Preparation/i }).click();

    await expect(page).toHaveURL(/\/schools\?courseType=ielts_preparation/);
    // The filter bar reflects the incoming URL, not just the results — a
    // visitor arriving from this link can see what narrowed the list and
    // change or clear it from here.
    await expect(
      page.getByRole("combobox", { name: "Course type" }),
    ).toHaveValue("ielts_preparation");
  });

  test("states plainly that the platform is not a government authority", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText(/not a government authority/i)).toBeVisible();
  });

  test("shows the journey stages without JavaScript", async ({ browser }) => {
    // The stages are scroll-revealed. The reveal must be an enhancement, so
    // with JavaScript disabled the content has to be there and VISIBLE — not
    // present-but-transparent. This is the regression test for hiding in CSS
    // and revealing in JS, which rendered all nine as blank space.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    await page.goto("/");
    const journey = page.getByRole("region", {
      name: /what happens after you choose/i,
    });
    await expect(journey.getByRole("listitem").first()).toBeVisible();
    await expect(journey.getByRole("listitem")).toHaveCount(9);

    await context.close();
  });

  test("the search form reaches the results page without JavaScript", async ({
    browser,
  }) => {
    // A plain GET form, so the homepage's primary action works before (or
    // without) hydration.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    await page.goto("/");
    await page.getByLabel("Search by school name").fill("Thames");
    await page.getByRole("button", { name: "Search" }).click();

    await expect(page).toHaveURL(/\/schools\?.*name=Thames/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Find a school" }),
    ).toBeVisible();

    await context.close();
  });
});

test.describe("school search", () => {
  test("lists schools and opens one", async ({ page }) => {
    await page.goto("/schools");

    const firstSchool = page
      .getByRole("link", { name: /view school/i })
      .first();
    await expect(firstSchool).toBeVisible();
    await firstSchool.click();

    // Every card used to link to a page that did not exist.
    await expect(page).toHaveURL(/\/schools\/[a-z0-9-]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByText(/accreditations reported by the school/i).first(),
    ).toBeVisible();
  });

  test("keeps a filtered search in the URL", async ({ page }) => {
    await page.goto("/schools?country=gb");

    await expect(page.getByRole("combobox", { name: "Country" })).toHaveValue(
      "gb",
    );
    // Reloading the same address must reproduce the same search.
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Country" })).toHaveValue(
      "gb",
    );
  });

  test("says which currency a price sort is using", async ({ page }) => {
    await page.goto("/schools?sort=price_asc&currency=GBP");

    // Choosing a price sort silently narrows the results to one currency, so
    // the page has to say so rather than appear to have lost schools.
    await expect(page.getByText(/sorted by price in GBP/i)).toBeVisible();
    await expect(
      page.getByText(/never converted between currencies/i),
    ).toBeVisible();
  });

  test("explains a bad query string instead of erroring", async ({ page }) => {
    // A price sort with no currency is rejected by the API. A hand-edited or
    // stale link must not produce a 500 page.
    const response = await page.goto("/schools?sort=price_asc");

    expect(response?.status()).toBe(200);
    // Scoped by heading: Next renders its own empty `role="alert"` route
    // announcer on every page, so a bare alert lookup is ambiguous.
    const alert = page
      .getByRole("alert")
      .filter({ hasText: /that search could not be run/i });
    await expect(alert).toContainText(/currency/i);
  });

  test("returns 404 for a school that does not exist", async ({ page }) => {
    const response = await page.goto("/schools/no-such-school-anywhere");
    expect(response?.status()).toBe(404);
  });
});

test.describe("health endpoint", () => {
  test("reports database connectivity", async ({ request }) => {
    const response = await request.get("/api/v1/health");
    const body = await response.json();

    expect(body.data.checks.database.status).toBe("ok");
    expect(response.status()).toBe(200);
  });
});

test.describe("destinations endpoint", () => {
  test("only offers destinations that have schools", async ({ request }) => {
    const response = await request.get("/api/v1/destinations");
    expect(response.status()).toBe(200);

    const { data } = await response.json();
    expect(data.countries.length).toBeGreaterThan(0);
    expect(data.currencies.length).toBeGreaterThan(0);

    for (const country of data.countries) {
      expect(country.schoolCount).toBeGreaterThan(0);
      for (const city of country.cities) {
        expect(city.schoolCount).toBeGreaterThan(0);
      }
    }
  });
});
