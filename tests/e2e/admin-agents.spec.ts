import { execFileSync } from "node:child_process";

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
 * The AI Agent Control Room (D-0036): who may open it, what it honestly says
 * when nothing is attached, the approval decision a person makes, and the same
 * pages in Arabic on a phone.
 *
 * The planned agents have no runtime, so the activity these tests look at comes
 * from `pnpm e2e:agent add`: a clearly named test agent driven through the real
 * reporter. It is removed afterwards.
 */

const PASSWORD = "a long enough password";
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// These have real code (D-0037, D-0038, D-0046, D-0048) and attach themselves
// the first time a visitor uses them or the worker runs their scheduled check
// (the runtime spec calls the real tick), so whether they are still planned
// depends on what ran before. The others have no code and must say so.
const BUILT = [
  "Sales Advisor Agent",
  "Omnichannel Support Agent",
  "Complaints Resolution Agent",
  "Admissions Agent",
  "Pricing and Database Agent",
  "Student Care Agent",
  "Visa Agent",
  "Marketing Agent",
];

const PLANNED = [
  "Marketing Agent",
  "Omnichannel Support Agent",
  "Sales Advisor Agent",
  "Admissions Agent",
  "Visa Agent",
  "Student Care Agent",
  "Complaints Resolution Agent",
  "Pricing and Database Agent",
];

interface Fixture {
  agentKey: string;
  waitingExecutionId: string;
  failedExecutionId: string;
  approvalId: string;
}

function runFixture(action: "add" | "remove"): Fixture | null {
  const out = execFileSync("pnpm", ["--silent", "e2e:agent", action], {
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
  const email = `e2e-agents-${stamp()}@example.test`;
  const registered = await api(page, "POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Agents",
    lastName: options.admin ? "Admin" : "Student",
  });
  expect(registered.status).toBe(201);
  if (options.admin) {
    await api(page, "POST", "/api/v1/auth/logout");
    await promoteAndSignInAsAdmin(
      (m, p, b) => api(page, m, p, b),
      email,
      PASSWORD,
    );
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

test.describe("AI Agent Control Room", () => {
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
    for (const path of [
      "/admin/agents",
      "/admin/agents/history",
      "/admin/agents/marketing",
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
    }
    await page.goto("/");
    for (const path of [
      "/api/v1/admin/agents",
      "/api/v1/admin/agent-overview",
      "/api/v1/admin/agent-approvals",
    ]) {
      expect((await api(page, "GET", path)).status).toBe(401);
    }
  });

  test("a student gets a 404 page and a 403 from the API, and cannot decide an approval", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: false,
      width: 1280,
      height: 800,
      locale: "en",
    });
    const response = await page.goto("/admin/agents");
    expect(response?.status()).toBe(404);
    expect((await api(page, "GET", "/api/v1/admin/agents")).status).toBe(403);
    const decided = await api(
      page,
      "POST",
      `/api/v1/admin/agent-approvals/${fixture.approvalId}`,
      { decision: "approve" },
    );
    expect(decided.status).toBe(403);
    await context.close();
  });

  test("an administrator sees all eight planned agents, honestly marked, with no accessibility violations", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    await page.goto("/admin/agents");
    await expect(
      page.getByRole("heading", { level: 1, name: "AI Agent Control Room" }),
    ).toBeVisible();
    // The agent watch (D-0074): one verdict in words, and the way to the detail.
    const watch = page.getByRole("region", { name: "Is everything running?" });
    await expect(watch).toBeVisible();
    await expect(watch).toContainText(
      /All running|Running, but needs attention|Stopped|Switched off/,
    );
    await expect(
      watch.getByRole("link", { name: "Open the runtime page" }),
    ).toHaveAttribute("href", "/admin/runtime");
    const directory = page.getByRole("region", { name: "Agents" });
    for (const name of PLANNED) {
      const card = directory.getByRole("listitem").filter({ hasText: name });
      await expect(card).toBeVisible();
      // The Sales Advisor has real code (D-0037) and attaches itself the first
      // time a visitor uses it, so whether it is still planned depends on what
      // else ran first. The other four have no code and must say so.
      if (BUILT.includes(name)) continue;
      await expect(card).toContainText("Planned");
      await expect(card).toContainText("Not running");
    }
    // The test agent attached a runtime and is waiting on a person, so its
    // card says both, as two separate facts.
    const testCard = directory
      .getByRole("listitem")
      .filter({ hasText: "E2E test agent" });
    await expect(testCard).toContainText("Connected");
    await expect(testCard).toContainText("Waiting for approval");

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(results.violations).toEqual([]);
    await context.close();
  });

  test("approving asks first, names the action, and the decision is recorded on the execution", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    await page.goto("/admin/agents");
    const button = page.getByRole("button", {
      name: "Approve: E2E test agent, email.send_marketing",
    });
    await expect(button).toBeEnabled();
    await button.click();

    const dialog = page.getByRole("dialog", { name: "Approve this action?" });
    await expect(dialog).toContainText("email.send_marketing");
    await expect(dialog).toContainText(
      "Send the autumn newsletter to all subscribers",
    );
    // Cancelling decides nothing.
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();

    await button.click();
    await dialog.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(button).toHaveCount(0);

    await page.goto(`/admin/agents/executions/${fixture.waitingExecutionId}`);
    await expect(page.getByRole("list").getByText("Approved")).not.toHaveCount(
      0,
    );
    const approvals = page.getByRole("region", { name: "Approvals" });
    await expect(approvals).toContainText("Approved, not yet used");
    await context.close();
  });

  test("integration health: planned systems are not built, an unconfigured one is not configured, and only a real check verifies", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    await page.goto("/admin/agents");
    const row = (key: string) => page.locator(`[data-integration="${key}"]`);
    await expect(row("email")).toContainText("Not built");
    await expect(row("email").getByRole("button")).toHaveCount(0);
    await expect(row("gemini")).toContainText("Not configured");

    const check = row("catalogue").getByRole("button", {
      name: /Run a check: School catalogue/,
    });
    await expect(check).toBeEnabled();
    await check.click();
    await expect(row("catalogue")).toContainText("Verified");
    await expect(row("catalogue")).toContainText("Passed");
    await context.close();
  });

  test("the history filters by status and shows a failure in words", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    await page.goto("/admin/agents/history?status=failed&q=winter");
    const row = page.locator(`[data-execution="${fixture.failedExecutionId}"]`);
    await expect(row).toContainText("Draft the winter post");
    await expect(row).toContainText("Failed");
    await expect(row).toContainText("The drafting service did not answer");
    await page.goto("/admin/agents/history?q=nothing-matches-this-zzz");
    await expect(page.getByText("No executions match.")).toBeVisible();
    await context.close();
  });

  test("pausing is only requested while work is running, and the page says so", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    await page.goto(`/admin/agents/${fixture.agentKey}`);
    const pause = page.getByRole("button", { name: "Pause", exact: true });
    await expect(pause).toBeEnabled();
    await pause.click();
    await page
      .getByRole("dialog", { name: "Pause this agent?" })
      .getByRole("button", { name: "Pause", exact: true })
      .click();
    await expect(
      page.getByText(/Pause requested, not yet confirmed/),
    ).toBeVisible();
    await context.close();
  });

  for (const path of [
    "/admin/agents",
    "/admin/agents/history",
    "/admin/agents/marketing",
  ]) {
    test(`in Arabic on a phone, ${path} is right-to-left and does not scroll sideways`, async ({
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
        .withTags([
          "wcag2a",
          "wcag2aa",
          "wcag21aa",
          "wcag22aa",
          "best-practice",
        ])
        .analyze();
      expect(results.violations).toEqual([]);
      await context.close();
    });
  }

  test("the overview endpoint carries the number the live view compares", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 800,
      locale: "en",
    });
    await page.goto("/admin/agents");
    const overview = await api(page, "GET", "/api/v1/admin/agent-overview");
    expect(overview.status).toBe(200);
    expect(overview.body.data.latestSeq).toBeGreaterThan(0);
    await expect(page.getByTestId("live-refresh")).toHaveAttribute(
      "data-state",
      "live",
    );
    await context.close();
  });

  test("a person can pause the automatic updates, and resume them", async ({
    browser,
    baseURL,
  }) => {
    const { page, context } = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 800,
      locale: "en",
    });
    // A fake clock that still runs: the poll interval is 15 s, so jump ahead.
    await page.clock.install();
    await page.goto("/admin/agents");
    const live = page.getByTestId("live-refresh");
    await expect(live).toHaveAttribute("data-state", "live");

    await live.getByRole("button", { name: "Pause updates" }).click();
    await expect(live).toHaveAttribute("data-state", "paused");
    await expect(live).toContainText("Paused");

    let polled = 0;
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/admin/agent-overview")) polled += 1;
    });
    // Four poll intervals pass. Paused means no request at all.
    await page.clock.fastForward(60_000);
    await page.waitForTimeout(300);
    expect(polled).toBe(0);

    // Control: resuming asks at once, so the counter above can see a request.
    await live.getByRole("button", { name: "Resume updates" }).click();
    await expect.poll(() => polled).toBeGreaterThan(0);
    await expect(live).toHaveAttribute("data-state", /live|updating/);
    await expect(
      live.getByRole("button", { name: "Pause updates" }),
    ).toBeVisible();
    await context.close();
  });
});
