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
 * Price changes (D-0047): who may open the screen, the whole journey from
 * proposal to a live price, the refusals on the way, and the same screen in
 * Arabic on a phone. It uses a throwaway DRAFT course (`pnpm e2e:price`), never
 * a seeded one, because applying a price really changes it.
 */

const PASSWORD = "a long enough password";
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];
const COURSE = "ZZ E2E price course";

interface Fixture {
  courseId: string;
  name: string;
}

function runFixture(action: "add" | "remove"): Fixture | null {
  const out = execFileSync("pnpm", ["--silent", "e2e:price", action], {
    encoding: "utf8",
  });
  if (action === "remove") return null;
  const line = out
    .split("\n")
    .reverse()
    .find((l) => l.startsWith("{"));
  return JSON.parse(line!) as Fixture;
}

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
  const email = `e2e-price-${stamp()}@example.test`;
  const registered = await api(page, "POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Price",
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

const coursePrice = async (page: Page, courseId: string) => {
  const list = await api(
    page,
    "GET",
    `/api/v1/admin/price-proposals?courses=1&q=${encodeURIComponent(COURSE)}`,
  );
  return (list.body.data as { id: string; priceMinor: number }[]).find(
    (c) => c.id === courseId,
  )?.priceMinor;
};

const noSidewaysScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test.describe("Price changes", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(120_000);

  let fixture: Fixture;
  test.beforeAll(() => {
    fixture = runFixture("add")!;
  });
  test.afterAll(() => {
    runFixture("remove");
  });

  test("anonymous visitors are sent to sign in; the API answers 401", async ({
    page,
  }) => {
    await page.goto("/admin/pricing");
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.goto("/");
    expect(
      (await api(page, "GET", "/api/v1/admin/price-proposals")).status,
    ).toBe(401);
    expect(
      (
        await api(page, "POST", "/api/v1/admin/price-proposals", {
          courseId: fixture.courseId,
          proposedPriceMinor: 1,
          reason: "Trying without signing in.",
        })
      ).status,
    ).toBe(401);
  });

  test("a student gets a 404 page and a 403 from the API, and cannot change a price", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: false,
      width: 1280,
      height: 800,
      locale: "en",
    });
    expect((await page.goto("/admin/pricing"))?.status()).toBe(404);
    expect(
      (await api(page, "GET", "/api/v1/admin/price-proposals")).status,
    ).toBe(403);
    const attempt = await api(page, "POST", "/api/v1/admin/price-proposals", {
      courseId: fixture.courseId,
      proposedPriceMinor: 1,
      reason: "A student must not be able to do this.",
    });
    expect(attempt.status).toBe(403);
    await context.close();
  });

  test("an administrator proposes, approves and applies a price, and each step says what really happened", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 1000,
      locale: "en",
    });
    await page.goto("/admin/pricing");
    await expect(
      page.getByRole("heading", { level: 1, name: "Price changes" }),
    ).toBeVisible();

    // An amount that is not exact is refused before anything is sent.
    await page.getByLabel("Course").selectOption(fixture.courseId);
    const amount = page.getByLabel(/^New price/);
    await amount.fill("12.505");
    await expect(
      page.getByText("Enter an exact amount in this currency's units"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Propose change" }),
    ).toBeDisabled();

    // A good amount shows exactly what will be proposed.
    await amount.fill("1,100");
    await expect(page.locator("[data-preview]")).toContainText("€1,100.00");
    await page
      .getByLabel("Reason")
      .fill("Supplier confirmed the 2027 rate in writing.");
    await page.getByRole("button", { name: "Propose change" }).click();
    await expect(
      page.getByText("Proposed. The price has not changed yet."),
    ).toBeVisible();

    const card = page.locator("[data-proposal]").filter({ hasText: COURSE });
    await expect(card).toHaveAttribute("data-status", "proposed");
    expect(await coursePrice(page, fixture.courseId)).toBe(100_000);

    // Approving changes nothing on the course either.
    await card.getByRole("button", { name: `Approve: ${COURSE}` }).click();
    await expect(card).toHaveAttribute("data-status", "approved");
    await expect(card).toContainText("Approved, not applied");
    expect(await coursePrice(page, fixture.courseId)).toBe(100_000);

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);

    // Only applying makes it real.
    await card
      .getByRole("button", { name: `Apply to the course: ${COURSE}` })
      .click();
    await expect(card).toHaveAttribute("data-status", "applied");
    expect(await coursePrice(page, fixture.courseId)).toBe(110_000);
    await expect(card).toContainText("€1,000.00");
    await expect(card).toContainText("€1,100.00");
    await context.close();
  });

  test("a large change needs a written note, and a proposal can be withdrawn", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 1000,
      locale: "en",
    });
    // 1,100.00 to 1,500.00 is more than 25%.
    const proposed = await api(page, "POST", "/api/v1/admin/price-proposals", {
      courseId: fixture.courseId,
      proposedPriceMinor: 150_000,
      reason: "New contract rate from the school's director.",
    });
    expect(proposed.status).toBe(201);
    const id = proposed.body.data.id as string;
    await page.goto("/admin/pricing");
    const card = page.locator(`[data-proposal="${id}"]`);
    await expect(card).toContainText("Large change");
    await card.getByRole("button", { name: `Approve: ${COURSE}` }).click();
    await expect(
      card.getByText("Required to approve a large change.").last(),
    ).toBeVisible();
    await expect(card).toHaveAttribute("data-status", "proposed");

    await card
      .getByLabel("Decision note")
      .fill("Confirmed by phone with the director.");
    await card.getByRole("button", { name: `Approve: ${COURSE}` }).click();
    await expect(card).toHaveAttribute("data-status", "approved");

    await card.getByRole("button", { name: `Withdraw: ${COURSE}` }).click();
    await expect(card).toHaveAttribute("data-status", "withdrawn");
    expect(await coursePrice(page, fixture.courseId)).toBe(110_000);
    await context.close();
  });

  test("the API refuses a second open proposal, a zero price and an unknown action", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    const base = {
      courseId: fixture.courseId,
      reason: "Checking what the server refuses.",
    };
    expect(
      (
        await api(page, "POST", "/api/v1/admin/price-proposals", {
          ...base,
          proposedPriceMinor: 0,
        })
      ).status,
    ).toBe(422);
    const first = await api(page, "POST", "/api/v1/admin/price-proposals", {
      ...base,
      proposedPriceMinor: 112_000,
    });
    expect(first.status).toBe(201);
    expect(
      (
        await api(page, "POST", "/api/v1/admin/price-proposals", {
          ...base,
          proposedPriceMinor: 113_000,
        })
      ).status,
    ).toBe(409);
    const id = first.body.data.id as string;
    expect(
      (
        await api(page, "POST", `/api/v1/admin/price-proposals/${id}`, {
          action: "set_price",
        })
      ).status,
    ).toBe(422);
    // Not approved yet, so it cannot be applied.
    expect(
      (
        await api(page, "POST", `/api/v1/admin/price-proposals/${id}`, {
          action: "apply",
        })
      ).status,
    ).toBe(409);
    expect(await coursePrice(page, fixture.courseId)).toBe(110_000);
    await context.close();
  });

  test("/admin/pricing in Arabic on a phone is right-to-left, does not scroll sideways, and has no accessibility violations", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 390,
      height: 844,
      locale: "ar",
    });
    await page.goto("/admin/pricing");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("[data-proposal]").first()).toBeVisible();
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);
    await context.close();
  });
});
