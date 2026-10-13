import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

/**
 * Visa guidance (D-0049): the page answers only from a verified, sourced
 * article, says plainly when it has none, hands refusals to a person, and
 * carries the "general information" notice every time, in both languages.
 */

const PASSWORD = "a long enough password";
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const word = () => `e2e${Math.random().toString(36).slice(2, 10)}`;
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];
const SOURCE = "https://example.test/official/student-visa";

async function api(page: Page, method: string, path: string, body?: object) {
  return page.evaluate(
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
}

async function admin(
  browser: Browser,
  baseURL: string | undefined,
): Promise<{ page: Page; context: BrowserContext }> {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  await page.goto("/");
  const email = `e2e-visa-${stamp()}@example.test`;
  const registered = await api(page, "POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Visa",
    lastName: "Admin",
  });
  expect(registered.status).toBe(201);
  await api(page, "POST", "/api/v1/auth/logout");
  execFileSync("pnpm", ["admin:promote", email], { stdio: "pipe" });
  const signedIn = await api(page, "POST", "/api/v1/auth/login", {
    email,
    password: PASSWORD,
  });
  expect(signedIn.status).toBe(200);
  await context.addCookies([{ name: "bk_locale", value: "en", url: baseURL! }]);
  return { page, context };
}

const noSidewaysScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test.describe("Visa guidance", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(120_000);

  const unique = word();
  let articleId: string | null = null;
  let staff: { page: Page; context: BrowserContext };

  test.beforeAll(async ({ browser, baseURL }) => {
    staff = await admin(browser, baseURL);
    const created = await api(staff.page, "POST", "/api/v1/admin/knowledge", {
      key: `visa-e2e-${unique}`,
      kind: "faq",
      audience: "public",
      titleEn: `${unique} funds evidence`,
      bodyEn: `The official page lists the funds a student shows. ${unique}`,
      sourceUrl: SOURCE,
      sourceNote: "Official student visa page",
      ownerName: "Visa team",
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    articleId = created.body.data.id as string;
    const verified = await api(
      staff.page,
      "POST",
      `/api/v1/admin/knowledge/${articleId}/verify`,
    );
    expect(verified.status, JSON.stringify(verified.body)).toBe(200);
  });

  test.afterAll(async () => {
    if (articleId) {
      await api(
        staff.page,
        "POST",
        `/api/v1/admin/knowledge/${articleId}/retire`,
      );
    }
    await staff.context.close();
  });

  test("a visitor with no matching source is told so, with the notice, and nothing is guessed", async ({
    page,
  }) => {
    await page.goto("/visa");
    await expect(
      page.getByRole("heading", { level: 1, name: "Visa guidance" }),
    ).toBeVisible();
    await page
      .getByLabel("Your question")
      .fill(`How long does the ${word()} narwhal permit take?`);
    await page.getByRole("button", { name: "Ask" }).click();
    const answer = page.locator("[data-outcome]");
    await expect(answer).toHaveAttribute("data-outcome", "no_source");
    await expect(answer).toContainText("We do not have a checked source");
    await expect(answer.locator("[data-notice]")).toContainText(
      "not legal or immigration advice",
    );
    await expect(answer.locator("[data-notice]")).toContainText(
      "not a government authority",
    );
    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);
  });

  test("a verified, sourced article is quoted with its official source", async ({
    page,
  }) => {
    await page.goto("/visa");
    await page
      .getByLabel("Your question")
      .fill(`What ${unique} funds evidence does a student show?`);
    await page.getByRole("button", { name: "Ask" }).click();
    const answer = page.locator("[data-outcome]");
    await expect(answer).toHaveAttribute("data-outcome", "answered");
    await expect(answer).toContainText("The official page lists the funds");
    const link = answer.getByRole("link", { name: SOURCE });
    await expect(link).toHaveAttribute("href", SOURCE);
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(answer.locator("[data-notice]")).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);
  });

  test("a refusal goes to a person, with no article, even when one matches", async ({
    page,
  }) => {
    await page.goto("/visa");
    await page
      .getByLabel("Your question")
      .fill(`My visa was refused. What ${unique} funds evidence now?`);
    await page.getByRole("button", { name: "Ask" }).click();
    const answer = page.locator("[data-outcome]");
    await expect(answer).toHaveAttribute("data-outcome", "needs_person");
    await expect(answer).toContainText("matter for a person");
    await expect(answer).not.toContainText("The official page lists the funds");
    await expect(
      answer.getByRole("link", { name: "Ask our team a different question" }),
    ).toHaveAttribute("href", "/support");
    await expect(answer.locator("[data-notice]")).toBeVisible();
  });

  test("the API validates its input and never returns an owner's name", async ({
    page,
  }) => {
    await page.goto("/visa");
    expect(
      (await api(page, "POST", "/api/v1/visa/answer", { question: "hi" }))
        .status,
    ).toBe(422);
    expect(
      (
        await api(page, "POST", "/api/v1/visa/answer", {
          question: "a real question",
          extra: 1,
        })
      ).status,
    ).toBe(422);
    const ok = await api(page, "POST", "/api/v1/visa/answer", {
      question: `What ${unique} funds evidence does a student show?`,
    });
    expect(ok.status).toBe(200);
    expect(JSON.stringify(ok.body)).not.toContain("Visa team");
  });

  test("/visa in Arabic on a phone is right-to-left, does not scroll sideways, answers in Arabic and has no accessibility violations", async ({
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
    await page.goto("/visa");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "إرشادات التأشيرة",
    );
    await page.getByLabel("سؤالك").fill(`${word()} مدة معالجة التصريح`);
    await page.getByRole("button", { name: "اسأل" }).click();
    const answer = page.locator("[data-outcome]");
    await expect(answer).toHaveAttribute("data-outcome", "no_source");
    await expect(answer.locator("[data-notice]")).toContainText(
      "ليست جهة حكومية",
    );
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);
    await context.close();
  });
});
