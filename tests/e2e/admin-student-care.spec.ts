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
 * Student care (D-0048): who may open the screen, the journey from a stalled
 * step to a closed task, and the same screen in Arabic on a phone. The care
 * task is opened by the real scan (`pnpm e2e:care`) for a real application
 * made through the API; nothing here sends a message, and the page must say so.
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
  const email = `e2e-care-${stamp()}@example.test`;
  const registered = await api(page, "POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Care",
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

const references: string[] = [];

/** A student's real application, made to look stalled, with its task opened by the scan. */
async function stalledApplication(
  browser: Browser,
  baseURL: string | undefined,
): Promise<string> {
  const student = await account(browser, baseURL, {
    admin: false,
    width: 1280,
    height: 800,
    locale: "en",
  });
  const schools = await api(student.page, "GET", "/api/v1/schools");
  const slug = schools.body.data.data[0].slug as string;
  const detail = await api(student.page, "GET", `/api/v1/schools/${slug}`);
  const course = detail.body.data.courses[0];
  const created = await api(student.page, "POST", "/api/v1/applications", {
    courseId: course.id,
    ...(course.priceUnit === "per_week"
      ? { durationWeeks: course.minWeeks ?? 2 }
      : {}),
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const reference = created.body.data.reference as string;
  references.push(reference);
  execFileSync("pnpm", ["--silent", "e2e:care", "add", reference], {
    stdio: "pipe",
  });
  await student.context.close();
  return reference;
}

const noSidewaysScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test.describe("Student care", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(120_000);

  test.afterAll(() => {
    for (const reference of references) {
      execFileSync("pnpm", ["--silent", "e2e:care", "remove", reference], {
        stdio: "pipe",
      });
    }
  });

  test("anonymous visitors are sent to sign in; the API answers 401", async ({
    page,
  }) => {
    await page.goto("/admin/student-care");
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.goto("/");
    expect((await api(page, "GET", "/api/v1/admin/care-tasks")).status).toBe(
      401,
    );
    expect(
      (
        await api(
          page,
          "POST",
          "/api/v1/admin/care-tasks/00000000-0000-4000-8000-000000000000",
          { action: "done" },
        )
      ).status,
    ).toBe(401);
  });

  test("a student gets a 404 page and a 403 from the API", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: false,
      width: 1280,
      height: 800,
      locale: "en",
    });
    expect((await page.goto("/admin/student-care"))?.status()).toBe(404);
    expect((await api(page, "GET", "/api/v1/admin/care-tasks")).status).toBe(
      403,
    );
    expect(
      (
        await api(
          page,
          "POST",
          "/api/v1/admin/care-tasks/00000000-0000-4000-8000-000000000000",
          { action: "done" },
        )
      ).status,
    ).toBe(403);
    await context.close();
  });

  test("an administrator sees the task, says it was not sent, and closes it", async ({
    browser,
    baseURL,
  }) => {
    const reference = await stalledApplication(browser, baseURL);
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 1000,
      locale: "en",
    });
    await page.goto("/admin/student-care");
    await expect(
      page.getByRole("heading", { level: 1, name: "Student care" }),
    ).toBeVisible();

    const card = page
      .locator("[data-care-task]")
      .filter({ hasText: reference });
    await expect(card).toHaveAttribute("data-status", "open");
    await expect(card).toContainText("Visa");
    await expect(card).toContainText("Blocked for 3 days or more");
    await expect(card).toContainText("Nothing has been sent.");

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);

    await card.getByLabel("Note (optional)").fill("Phoned the family.");
    await card
      .getByRole("button", { name: new RegExp(`^Mark done: .*${reference}`) })
      .click();
    await expect(card).toHaveAttribute("data-status", "done");
    await expect(card).toContainText("Phoned the family.");

    const done = await api(page, "GET", "/api/v1/admin/care-tasks?status=done");
    expect(
      (done.body.data as { applicationReference: string }[]).some(
        (t) => t.applicationReference === reference,
      ),
    ).toBe(true);
    await context.close();
  });

  test("the API refuses an unknown action and a task that is already closed", async ({
    browser,
    baseURL,
  }) => {
    const reference = await stalledApplication(browser, baseURL);
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    const open = await api(page, "GET", "/api/v1/admin/care-tasks?status=open");
    const task = (
      open.body.data as { id: string; applicationReference: string }[]
    ).find((t) => t.applicationReference === reference)!;
    const url = `/api/v1/admin/care-tasks/${task.id}`;
    expect((await api(page, "POST", url, { action: "send" })).status).toBe(422);
    expect((await api(page, "POST", url, { action: "dismiss" })).status).toBe(
      200,
    );
    expect((await api(page, "POST", url, { action: "done" })).status).toBe(409);
    await context.close();
  });

  test("/admin/student-care in Arabic on a phone is right-to-left, does not scroll sideways, and has no accessibility violations", async ({
    browser,
    baseURL,
  }) => {
    const reference = await stalledApplication(browser, baseURL);
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 390,
      height: 844,
      locale: "ar",
    });
    await page.goto("/admin/student-care");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const card = page
      .locator("[data-care-task]")
      .filter({ hasText: reference });
    await expect(card).toBeVisible();
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);
    await context.close();
  });
});
