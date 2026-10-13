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
 * Marketing (D-0050): who may open the screen, the whole journey from a draft
 * to "posted by a person", the copy rules that block approval, and the same
 * screen in Arabic on a phone. Nothing is posted by the platform, and the page
 * must say so.
 */

const PASSWORD = "a long enough password";
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const word = () => `e2e${Math.random().toString(36).slice(2, 10)}`;
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];
const ZERO = "00000000-0000-4000-8000-000000000000";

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

async function account(
  browser: Browser,
  baseURL: string | undefined,
  options: {
    admin: boolean;
    width: number;
    height: number;
    locale: "en" | "ar";
  },
): Promise<{ page: Page; context: BrowserContext }> {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
  });
  const page = await context.newPage();
  await page.goto("/");
  const email = `e2e-mkt-${stamp()}@example.test`;
  const registered = await api(page, "POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Mkt",
    lastName: options.admin ? "Admin" : "Student",
  });
  expect(registered.status).toBe(201);
  if (options.admin) {
    await api(page, "POST", "/api/v1/auth/logout");
    execFileSync("pnpm", ["admin:promote", email], { stdio: "pipe" });
    const signedIn = await api(page, "POST", "/api/v1/auth/login", {
      email,
      password: PASSWORD,
    });
    expect(signedIn.status).toBe(200);
  }
  await context.addCookies([
    { name: "bk_locale", value: options.locale, url: baseURL! },
  ]);
  return { page, context };
}

const noSidewaysScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test.describe("Marketing drafts", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(120_000);

  test("anonymous visitors are sent to sign in; the API answers 401", async ({
    page,
  }) => {
    await page.goto("/admin/marketing");
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.goto("/");
    expect((await api(page, "GET", "/api/v1/admin/marketing")).status).toBe(
      401,
    );
    expect(
      (
        await api(page, "POST", "/api/v1/admin/marketing", {
          mode: "create",
          channel: "website",
          title: "x",
          body: "y",
        })
      ).status,
    ).toBe(401);
  });

  test("a student gets a 404 page and a 403 from the API, and cannot write or approve", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: false,
      width: 1280,
      height: 800,
      locale: "en",
    });
    expect((await page.goto("/admin/marketing"))?.status()).toBe(404);
    expect((await api(page, "GET", "/api/v1/admin/marketing")).status).toBe(
      403,
    );
    expect(
      (
        await api(page, "POST", "/api/v1/admin/marketing", {
          mode: "create",
          channel: "website",
          title: "A title",
          body: "A body",
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await api(page, "POST", `/api/v1/admin/marketing/${ZERO}`, {
          action: "approve",
        })
      ).status,
    ).toBe(403);
    await context.close();
  });

  test("an administrator has the agent prepare a draft, approves it, and marks it posted", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 1000,
      locale: "en",
    });
    await page.goto("/admin/marketing");
    await expect(
      page.getByRole("heading", { level: 1, name: "Marketing drafts" }),
    ).toBeVisible();

    await page.getByLabel("School").selectOption({ index: 1 });
    await page.getByRole("button", { name: "Prepare draft" }).click();
    await expect(
      page.getByText("Draft prepared. Nothing has been posted."),
    ).toBeVisible();

    const card = page
      .locator("[data-draft]")
      .filter({ hasText: "Prepared by the agent" })
      .first();
    await expect(card).toHaveAttribute("data-status", "draft");
    const id = (await card.getAttribute("data-draft"))!;
    const reference = (await card.textContent())!.match(/MKT-[A-Z0-9]{8}/)![0];
    await expect(card).not.toContainText("Fix before approving");

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);

    const mine = page.locator(`[data-draft="${id}"]`);
    await mine.getByRole("button", { name: `Approve: ${reference}` }).click();
    await expect(mine).toHaveAttribute("data-status", "approved");
    await expect(mine).toContainText("The platform does not post anything");

    await mine
      .getByRole("button", { name: `I posted this myself: ${reference}` })
      .click();
    await expect(mine).toHaveAttribute("data-status", "published");
    await expect(mine.getByRole("button")).toHaveCount(0);
    await context.close();
  });

  test("copy that breaks a rule shows why, cannot be approved, and can be edited until it can", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 1000,
      locale: "en",
    });
    const token = word();
    await page.goto("/admin/marketing");
    await page.getByLabel("Title").first().fill(`${token} the best school`);
    await page
      .getByLabel("Text")
      .fill("We guarantee your visa approval. Hurry!");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(
      page.getByText("Draft saved. Nothing has been posted."),
    ).toBeVisible();

    const card = page.locator("[data-draft]").filter({ hasText: token });
    await expect(card).toContainText("Fix before approving");
    await expect(card).toContainText("Promises or guarantees an outcome");
    await expect(card).toContainText("Promises or sells a visa outcome");
    await expect(card).toContainText("Uses pressure or false urgency");
    const id = (await card.getAttribute("data-draft"))!;
    const reference = (await card.textContent())!.match(/MKT-[A-Z0-9]{8}/)![0];

    // The button explains; the server also refuses.
    await card.getByRole("button", { name: `Approve: ${reference}` }).click();
    await expect(card).toContainText("Edit the text to fix the points above");
    await expect(card).toHaveAttribute("data-status", "draft");
    const refused = await api(page, "POST", `/api/v1/admin/marketing/${id}`, {
      action: "approve",
    });
    expect(refused.status).toBe(422);

    await card.getByRole("button", { name: `Edit: ${reference}` }).click();
    await card.getByLabel("Title").fill(`${token} a school in Leeds`);
    await card
      .getByLabel("Text")
      .fill("It lists four courses. See the details and compare.");
    await card
      .getByRole("button", { name: `Save changes: ${reference}` })
      .click();
    await expect(card).not.toContainText("Fix before approving");

    await card.getByRole("button", { name: `Approve: ${reference}` }).click();
    await expect(card).toHaveAttribute("data-status", "approved");
    // Approved copy is frozen.
    const frozen = await api(page, "POST", `/api/v1/admin/marketing/${id}`, {
      action: "edit",
      body: "Sneaky change",
    });
    expect(frozen.status).toBe(409);
    await context.close();
  });

  test("the API refuses an unknown mode, action and field, and a step that skips approval", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    expect(
      (await api(page, "POST", "/api/v1/admin/marketing", { mode: "send" }))
        .status,
    ).toBe(422);
    const created = await api(page, "POST", "/api/v1/admin/marketing", {
      mode: "create",
      channel: "email",
      title: `${word()} plain title`,
      body: "A plain body.",
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const url = `/api/v1/admin/marketing/${created.body.data.id as string}`;
    expect((await api(page, "POST", url, { action: "send" })).status).toBe(422);
    expect(
      (await api(page, "POST", url, { action: "approve", status: "x" })).status,
    ).toBe(422);
    // A draft cannot be marked posted: it was never approved.
    expect((await api(page, "POST", url, { action: "publish" })).status).toBe(
      409,
    );
    expect(
      (
        await api(page, "POST", "/api/v1/admin/marketing", {
          mode: "create",
          channel: "sms",
          title: "t",
          body: "b",
        })
      ).status,
    ).toBe(422);
    await context.close();
  });

  test("/admin/marketing in Arabic on a phone is right-to-left, does not scroll sideways, and has no accessibility violations", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 390,
      height: 844,
      locale: "ar",
    });
    // Make sure there is a draft with a warning on the page to check.
    const made = await api(page, "POST", "/api/v1/admin/marketing", {
      mode: "create",
      channel: "social",
      locale: "ar",
      title: `${word()} عنوان`,
      body: "نضمن لك القبول.",
    });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    await page.goto("/admin/marketing");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "مسودات التسويق",
    );
    const card = page.locator(`[data-draft="${made.body.data.id as string}"]`);
    await expect(card).toBeVisible();
    await expect(card).toContainText("أصلح قبل الاعتماد");
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);
    await context.close();
  });
});
