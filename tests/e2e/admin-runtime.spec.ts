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
 * Background work and the blocker register (D-0046): who may open them, what
 * they honestly say when nothing has run, the controls an administrator uses,
 * and the same pages in Arabic on a phone.
 */

const PASSWORD = "a long enough password";
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];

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

/** An account signed in on a page (from inside it: the cookie is Secure). */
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
  const email = `e2e-runtime-${stamp()}@example.test`;
  const registered = await api(page, "POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Runtime",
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

test.describe("Background work and blockers", () => {
  test.setTimeout(120_000);

  test("anonymous visitors are sent to sign in; the APIs answer 401", async ({
    page,
  }) => {
    for (const path of ["/admin/runtime", "/admin/blockers"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
    }
    await page.goto("/");
    expect((await api(page, "GET", "/api/v1/admin/runtime")).status).toBe(401);
    expect((await api(page, "GET", "/api/v1/admin/blockers")).status).toBe(401);
    expect(
      (await api(page, "POST", "/api/v1/admin/runtime", { action: "pause" }))
        .status,
    ).toBe(401);
  });

  test("the worker tick refuses everyone without the secret", async ({
    page,
  }) => {
    await page.goto("/");
    const bare = await page.evaluate(async () => {
      const response = await fetch("/api/v1/internal/worker/tick");
      return { status: response.status, body: await response.json() };
    });
    // 503 when this deployment has no secret, 401 when it has one. Never 200.
    expect([401, 503]).toContain(bare.status);
    const wrong = await page.evaluate(async () => {
      const response = await fetch("/api/v1/internal/worker/tick", {
        headers: { authorization: "Bearer not-the-secret" },
      });
      return response.status;
    });
    expect([401, 503]).toContain(wrong);
  });

  test("a student gets a 404 page and a 403 from the APIs, and cannot pause the platform", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: false,
      width: 1280,
      height: 800,
      locale: "en",
    });
    for (const path of ["/admin/runtime", "/admin/blockers"]) {
      expect((await page.goto(path))?.status()).toBe(404);
    }
    expect((await api(page, "GET", "/api/v1/admin/runtime")).status).toBe(403);
    expect((await api(page, "GET", "/api/v1/admin/blockers")).status).toBe(403);
    expect(
      (await api(page, "POST", "/api/v1/admin/runtime", { action: "pause" }))
        .status,
    ).toBe(403);
    await context.close();
  });

  test("an administrator sees the runtime as it is, and an unknown action is refused", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    await page.goto("/admin/runtime");
    await expect(
      page.getByRole("heading", { level: 1, name: "Background work" }),
    ).toBeVisible();
    for (const name of [
      "Worker",
      "Platform control",
      "Queue",
      "Model use today (UTC)",
      "Findings",
      "Scheduled checks",
      "Recent jobs",
    ]) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    }
    // The worker status is one of the four honest words, read from the database.
    const status = await page
      .locator("[data-worker-status]")
      .getAttribute("data-worker-status");
    expect(["never_run", "healthy", "delayed", "stopped"]).toContain(status);
    if (status === "never_run") {
      await expect(
        page.getByText("nothing runs in the background"),
      ).toBeVisible();
    }
    // With no model configured here the page says so; with no price it never invents a cost.
    await expect(page.getByText("Not estimated (no prices set)")).toBeVisible();

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);

    const unknown = await api(page, "POST", "/api/v1/admin/runtime", {
      action: "delete_everything",
    });
    expect(unknown.status).toBe(422);
    await context.close();
  });

  test("an administrator can pause and resume background work, and the page tells the truth either way", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    try {
      await page.goto("/admin/runtime");
      await page
        .getByRole("button", { name: "Pause all background work" })
        .click();
      await expect(page.locator("[data-paused]")).toHaveAttribute(
        "data-paused",
        "true",
      );
      await expect(page.getByText(/No job starts/)).toBeVisible();
      await page
        .getByRole("button", { name: "Resume background work" })
        .click();
      await expect(page.locator("[data-paused]")).toHaveAttribute(
        "data-paused",
        "false",
      );
    } finally {
      // Never leave the shared platform paused for the next test.
      await api(page, "POST", "/api/v1/admin/runtime", { action: "resume" });
    }
    await context.close();
  });

  test("the blocker register lists the known blockers, is searchable, and a status can be changed and put back", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    await page.goto("/admin/blockers");
    await expect(
      page.getByRole("heading", { level: 1, name: "Blocker register" }),
    ).toBeVisible();
    await expect(page.locator("[data-blocker]")).toHaveCount(16, {
      timeout: 10_000,
    });
    await expect(page.locator('[data-blocker="BLK-001"]')).toContainText(
      "Gemini key and model are not set",
    );

    // Search finds the right one and only matching ones.
    await page.getByLabel("Search blockers").fill("email provider");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page.locator('[data-blocker="BLK-008"]')).toBeVisible();
    await expect(page.locator("[data-blocker]")).not.toHaveCount(16);

    // A wildcard is text, not a pattern.
    await page.goto("/admin/blockers?q=%25");
    await expect(page.getByText("No blocker matches.")).toBeVisible();

    // Change one and put it back.
    await page.goto("/admin/blockers?q=BLK-016");
    const card = page.locator('[data-blocker="BLK-016"]');
    await card
      .getByLabel("Status", { exact: true })
      .selectOption("workaround_available");
    await card.getByLabel(/^Note/).fill("Chosen by the e2e test");
    await card.getByRole("button", { name: /Save status/ }).click();
    await expect(card).toContainText("Workaround available");
    await expect(card.getByRole("status").last()).toContainText("Saved.");
    await card
      .getByLabel("Status", { exact: true })
      .selectOption("waiting_for_owner");
    await card.getByLabel(/^Note/).fill("");
    await card.getByRole("button", { name: /Save status/ }).click();
    await expect(card).toContainText("Waiting for owner");

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);
    await context.close();
  });

  test("a blocker with a nonsense status is refused by the API", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 800,
      locale: "en",
    });
    await page.goto("/admin/blockers");
    const list = await api(page, "GET", "/api/v1/admin/blockers?open=1");
    expect(list.status).toBe(200);
    const id = list.body.data[0].id as string;
    const bad = await api(page, "PATCH", `/api/v1/admin/blockers/${id}`, {
      status: "finished-ish",
    });
    expect(bad.status).toBe(422);
    await context.close();
  });

  for (const path of ["/admin/runtime", "/admin/blockers"]) {
    test(`${path} in Arabic on a phone is right-to-left, does not scroll sideways, and has no accessibility violations`, async ({
      browser,
      baseURL,
    }) => {
      const { page, context } = await account(browser, baseURL, {
        admin: true,
        width: 390,
        height: 844,
        locale: "ar",
      });
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0);
      const results = await new AxeBuilder({ page })
        .withTags(AXE_TAGS)
        .analyze();
      expect(results.violations).toEqual([]);
      await context.close();
    });
  }
});
