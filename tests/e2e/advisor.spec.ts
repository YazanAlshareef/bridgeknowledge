import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * The Sales Advisor page (D-0037): a visitor answers a few questions and gets a
 * shortlist from the published catalogue, in English and Arabic, with the limits
 * of what it knows said out loud.
 */

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];

async function openAdvisor(
  page: Page,
  baseURL: string | undefined,
  locale: "en" | "ar",
) {
  await page
    .context()
    .addCookies([{ name: "bk_locale", value: locale, url: baseURL! }]);
  await page.goto("/advisor");
  // A press before hydration would submit nothing.
  await expect(
    page.getByRole("button", { name: /Shortlist schools|رشّح لي معاهد/ }),
  ).toBeEnabled();
}

const noSidewaysScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test.describe("Sales Advisor page", () => {
  test.setTimeout(60_000);

  test("shortlists real catalogue schools and says what it cannot know", async ({
    page,
    baseURL,
  }) => {
    await openAdvisor(page, baseURL, "en");
    await expect(
      page.getByRole("heading", { level: 1, name: /shortlist schools/ }),
    ).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations,
    ).toEqual([]);

    await page
      .getByLabel("Where do you want to study?")
      .selectOption({ label: "United Kingdom" });
    await page
      .getByLabel("What kind of course?")
      .selectOption({ label: "IELTS Preparation" });
    await page.getByRole("button", { name: "Shortlist schools" }).click();

    const result = page.locator('[data-outcome="recommendations"]');
    await expect(result).toBeVisible();
    const cards = result
      .getByRole("listitem")
      .filter({ has: page.getByRole("link") });
    await expect(cards.first()).toBeVisible();
    // Each recommendation is a real school page.
    const viewLinks = result.getByRole("link", { name: /^View this school/ });
    await expect(viewLinks.first()).toHaveAttribute("href", /^\/schools\//);
    // Cards repeat the visible words; each link's name must say which school.
    const names = await viewLinks.evaluateAll((links) =>
      links.map((l) => l.getAttribute("aria-label")),
    );
    expect(names.every((n) => n && /^View this school: .+/.test(n))).toBe(true);
    expect(new Set(names).size).toBe(names.length);
    await expect(result).toContainText("Not known");
    await expect(result).toContainText("not verified by us");
    await expect(result).toContainText(
      "Start dates and places left are not in our catalogue",
    );
    await expect(result).toContainText("No AI model is connected");
    await expect(result).not.toContainText(/guarantee/i);
    // The answer takes focus, so a screen reader hears it.
    await expect(page.locator("[tabindex='-1'][aria-live]")).toBeFocused();

    expect(
      (await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations,
    ).toEqual([]);
  });

  test("asks for a country before it will search, without sending anything", async ({
    page,
    baseURL,
  }) => {
    await openAdvisor(page, baseURL, "en");
    let sent = false;
    page.on("request", (request) => {
      if (request.url().includes("/api/v1/advisor")) sent = true;
    });
    await page.getByRole("button", { name: "Shortlist schools" }).click();
    // Said twice on purpose: in the error summary and beside the field.
    await expect(page.getByText("Choose a country first.")).toHaveCount(2);
    expect(sent).toBe(false);
  });

  test("switching language drops an answer and an error written in the old one", async ({
    page,
    baseURL,
  }) => {
    await openAdvisor(page, baseURL, "en");
    // An error written in English, then the switch.
    await page.getByRole("button", { name: "Shortlist schools" }).click();
    await expect(page.getByText("Choose a country first.")).toHaveCount(2);
    await page
      .locator("header")
      .getByRole("button", { name: "العربية" })
      .click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByText("Choose a country first.")).toHaveCount(0);

    // An answer written in Arabic, then the switch back: no Arabic is left on
    // the English page.
    await page.getByLabel("وين تبي تدرس؟").first().selectOption({ index: 1 });
    await page.getByRole("button", { name: "رشّح لي معاهد" }).click();
    const result = page.locator("[data-outcome]");
    await expect(result).toBeVisible();
    await page
      .locator("header")
      .getByRole("button", { name: "English" })
      .click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("[data-outcome]")).toHaveCount(0);
  });

  test("a budget no school meets says what would change it, and does not convert money", async ({
    page,
    baseURL,
  }) => {
    await openAdvisor(page, baseURL, "en");
    await page
      .getByLabel("Where do you want to study?")
      .selectOption({ label: "United Kingdom" });
    await page.getByLabel("Most you want to pay (whole amount)").fill("1");
    await page.getByLabel("Currency").selectOption("GBP");
    await page.getByRole("button", { name: "Shortlist schools" }).click();

    const result = page.locator('[data-outcome="no_match"]');
    await expect(result).toContainText("No school fits all of that");
    await expect(result).toContainText(/Without your budget: \d+ schools?\./);
    await expect(result).toContainText("We do not convert money");
  });

  test("a visa question is handed to a person, not answered", async ({
    page,
    baseURL,
  }) => {
    await openAdvisor(page, baseURL, "en");
    await page
      .getByLabel("Where do you want to study?")
      .selectOption({ label: "Canada" });
    await page
      .getByLabel("Anything else we should know?")
      .fill("Will you guarantee my visa?");
    await page.getByRole("button", { name: "Shortlist schools" }).click();
    await expect(
      page.getByText(/needs a person, not the advisor/),
    ).toBeVisible();
  });

  test("a bad request is refused by the API with a 422", async ({ page }) => {
    await page.goto("/");
    const status = await page.evaluate(async () => {
      const response = await fetch("/api/v1/advisor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ country: "gbr", surprise: true }),
      });
      return response.status;
    });
    expect(status).toBe(422);
  });

  test("in Arabic on a phone: right-to-left, no sideways scroll, and an answer", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    await context.addCookies([
      { name: "bk_locale", value: "ar", url: baseURL! },
    ]);
    const page = await context.newPage();
    await page.goto("/advisor");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const submit = page.getByRole("button", { name: "رشّح لي معاهد" });
    await expect(submit).toBeEnabled();
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0);

    await page.getByLabel("وين تبي تدرس؟").selectOption({ index: 1 });
    await submit.click();
    const result = page.locator('[data-outcome="recommendations"]');
    await expect(result).toBeVisible();
    await expect(result).toContainText("مواعيد البدء");
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0);
    expect(
      (await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations,
    ).toEqual([]);
    await context.close();
  });
});
