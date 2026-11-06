import { mkdirSync } from "node:fs";
import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

import { promoteAndSignInAsAdmin } from "./admin-helpers";

/**
 * The Agent Race Track on the Control Room (D-0063): it shows what is really
 * true, the Demo switch is off and never touches the network, motion stops
 * under reduced motion, and it works by keyboard, on a phone, and in Arabic.
 *
 * Set TRACK_SHOTS_DIR to also write screenshots there (not used in CI).
 */

const PASSWORD = "a long enough password";
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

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
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a response body is whatever the API sent
        body: (await response.json().catch(() => null)) as any,
      };
    },
    [method, path, body] as const,
  );
}

async function adminPage(
  browser: Browser,
  baseURL: string | undefined,
  options: { width: number; height: number; locale: "en" | "ar" },
): Promise<{ page: Page; context: BrowserContext }> {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
  });
  const page = await context.newPage();
  await page.goto("/");
  const email = `e2e-track-${stamp()}@example.test`;
  const registered = await api(page, "POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Track",
    lastName: "Admin",
  });
  expect(registered.status).toBe(201);
  await api(page, "POST", "/api/v1/auth/logout");
  await promoteAndSignInAsAdmin(
    (m, p, b) => api(page, m, p, b),
    email,
    PASSWORD,
  );
  await context.addCookies([
    { name: "bk_locale", value: options.locale, url: baseURL! },
  ]);
  return { page, context };
}

const shots = process.env.TRACK_SHOTS_DIR;
async function shoot(page: Page, name: string) {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page
    .locator('[data-testid="agent-track"]')
    .screenshot({ path: join(shots, `${name}.png`) });
}

const mover = (page: Page, state: string) =>
  page.locator(`li[data-state="${state}"] [data-mover]`).first();
const translateOf = (page: Page, state: string) =>
  mover(page, state).evaluate((el) => (el as HTMLElement).style.translate);

test.describe("Agent race track", () => {
  test.setTimeout(120_000);

  test("shows one car for every agent the roster lists, from real state", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await adminPage(browser, baseURL, {
      width: 1440,
      height: 1000,
      locale: "en",
    });
    const roster = await api(page, "GET", "/api/v1/admin/agent-org");
    expect(roster.status).toBe(200);
    const agents = roster.body.data.agents as { key: string; track: string }[];
    expect(agents.length).toBeGreaterThan(0);

    await page.goto("/admin/agents");
    const track = page.getByTestId("agent-track");
    await expect(track).toBeVisible();
    await expect(track.locator("li[data-car]")).toHaveCount(agents.length);
    for (const agent of agents) {
      await expect(
        track.locator(`li[data-car="${agent.key}"]`),
      ).toHaveAttribute("data-state", agent.track);
    }
    await expect(page.locator("#track-summary")).not.toBeEmpty();
    await shoot(page, "en-1440");
    await context.close();
  });

  test("Demo is off by default, shows a banner when on, and never calls the API", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await adminPage(browser, baseURL, {
      width: 1440,
      height: 1000,
      locale: "en",
    });
    await page.goto("/admin/agents");
    const demo = page.getByRole("switch", { name: "Demo" });
    await expect(demo).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId("track-demo-banner")).toHaveCount(0);

    const requests: string[] = [];
    page.on("request", (request) => {
      if (/\/api\//.test(request.url())) requests.push(request.url());
    });
    await demo.click();
    await expect(demo).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("track-demo-banner")).toContainText(
      "Demo: not real activity",
    );
    await shoot(page, "en-1440-demo");
    await page.waitForTimeout(1500);
    await demo.click();
    await expect(page.getByTestId("track-demo-banner")).toHaveCount(0);
    expect(requests).toEqual([]);
    await context.close();
  });

  test("cars move in the Demo, and stand still under reduced motion", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await adminPage(browser, baseURL, {
      width: 1440,
      height: 1000,
      locale: "en",
    });
    await page.goto("/admin/agents");
    await page.getByRole("switch", { name: "Demo" }).click();
    await expect(
      page.locator('li[data-state="driving"]').first(),
    ).toBeVisible();
    const first = await translateOf(page, "driving");
    await page.waitForTimeout(900);
    const second = await translateOf(page, "driving");
    expect(second).not.toBe(first);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForTimeout(300);
    const still = await translateOf(page, "driving");
    await page.waitForTimeout(900);
    expect(await translateOf(page, "driving")).toBe(still);
    await context.close();
  });

  test("works by keyboard, and the List view is the plain alternative", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await adminPage(browser, baseURL, {
      width: 1440,
      height: 1000,
      locale: "en",
    });
    await page.goto("/admin/agents");
    const firstCar = page.locator("li[data-car] button").first();
    const key = await page
      .locator("li[data-car]")
      .first()
      .getAttribute("data-car");
    await firstCar.focus();
    await expect(firstCar).toBeFocused();
    await page.keyboard.press("Enter");
    const panel = page.getByTestId("track-panel");
    await expect(
      panel.getByRole("link", { name: "Open this agent" }),
    ).toHaveAttribute("href", `/admin/agents/${key}`);
    await page.keyboard.press("Escape");
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await expect(panel).toContainText("Choose a car to see its agent.");

    await page.getByRole("button", { name: "List", exact: true }).click();
    await expect(
      page.getByRole("list", { name: "Agents and their state" }),
    ).toBeVisible();
    await expect(page.locator("li[data-car]")).toHaveCount(0);
    await page.getByRole("button", { name: "Track", exact: true }).click();
    await expect(page.locator("li[data-car]").first()).toBeVisible();
    await context.close();
  });

  test("has no accessibility violations, in the Demo too", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await adminPage(browser, baseURL, {
      width: 1440,
      height: 1000,
      locale: "en",
    });
    await page.goto("/admin/agents");
    await expect(page.getByTestId("agent-track")).toBeVisible();
    const plain = await new AxeBuilder({ page })
      .include('[data-testid="agent-track"]')
      .analyze();
    expect(plain.violations).toEqual([]);
    await page.getByRole("switch", { name: "Demo" }).click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const demo = await new AxeBuilder({ page })
      .include('[data-testid="agent-track"]')
      .analyze();
    expect(demo.violations).toEqual([]);
    await context.close();
  });

  test("fits a phone, with no sideways scroll", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await adminPage(browser, baseURL, {
      width: 390,
      height: 844,
      locale: "en",
    });
    await page.goto("/admin/agents");
    await expect(page.getByTestId("agent-track")).toBeVisible();
    await page.getByRole("switch", { name: "Demo" }).click();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await shoot(page, "en-390-demo");
    await context.close();
  });

  test("in Arabic the track mirrors: cars drive toward the left, and nothing scrolls sideways", async ({
    browser,
    baseURL,
  }) => {
    for (const width of [390, 1440]) {
      const { page, context } = await adminPage(browser, baseURL, {
        width,
        height: width === 390 ? 844 : 1000,
        locale: "ar",
      });
      await page.goto("/admin/agents");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByTestId("agent-track")).toContainText(
        "مضمار الوكلاء",
      );
      await page.getByRole("switch", { name: "تجريبي" }).click();
      // Let the move to the finish line settle (the car travels for a moment).
      await page.waitForTimeout(700);
      const lane = page.locator('li[data-state="finish"]').first();
      if ((await lane.count()) > 0) {
        const carBox = (await lane.locator("button").boundingBox())!;
        const rowBox = (await lane.boundingBox())!;
        // In Arabic the finish is at the inline end, which is the left.
        expect(carBox.x + carBox.width / 2).toBeLessThan(
          rowBox.x + rowBox.width / 2,
        );
      }
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      await shoot(page, `ar-${width}-demo`);
      await context.close();
    }
  });
});
