import { execFileSync } from "node:child_process";

import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

/**
 * The administrator's claims queue (W7a): a decision is confirmed in a dialog
 * that names the school and the claimant, cancelling puts focus back, and a
 * saved decision is announced and moves focus to the heading (the card the
 * focus was on has left the page).
 */

const PASSWORD = "a long enough password";
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

interface Claim {
  email: string;
  school: string;
}

/**
 * An admin signed in on a page with two pending claims, made from inside the
 * page (the session cookie is Secure: an API request context would not keep it).
 */
async function adminWithClaims(
  browser: Browser,
  baseURL: string | undefined,
  options: { width: number; height: number; locale: "en" | "ar" },
): Promise<{
  page: Page;
  context: BrowserContext;
  claims: [Claim, Claim];
}> {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
  });
  const page = await context.newPage();
  await page.goto("/");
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

  const listed = await call("GET", "/api/v1/schools?pageSize=2");
  const schools = listed.body.data.data as Array<{ id: string; name: string }>;

  const claims: Claim[] = [];
  for (const school of schools.slice(0, 2)) {
    const email = `e2e-claim-${stamp()}@example.test`;
    const registered = await call("POST", "/api/v1/auth/register", {
      email,
      password: PASSWORD,
      role: "school",
      firstName: "Claim",
      lastName: "Maker",
      schoolId: school.id,
    });
    expect(registered.status).toBe(201);
    await call("POST", "/api/v1/auth/logout");
    claims.push({ email, school: school.name });
  }

  const adminEmail = `e2e-claims-admin-${stamp()}@example.test`;
  await call("POST", "/api/v1/auth/register", {
    email: adminEmail,
    password: PASSWORD,
    role: "student",
    firstName: "Claims",
    lastName: "Admin",
  });
  execFileSync("pnpm", ["admin:promote", adminEmail], { stdio: "pipe" });
  const signedIn = await call("POST", "/api/v1/auth/login", {
    email: adminEmail,
    password: PASSWORD,
  });
  expect(signedIn.status).toBe(200);
  // Signing in sets the account's language; put the one under test back.
  await context.addCookies([
    { name: "bk_locale", value: options.locale, url: baseURL! },
  ]);

  await page.goto("/admin/claims");
  return { page, context, claims: claims as [Claim, Claim] };
}

const cardOf = (page: Page, claim: Claim) =>
  page.getByRole("listitem").filter({ hasText: claim.email });

test.describe("admin claim decisions", () => {
  test.setTimeout(90_000);

  test("every button names its school, so repeated cards are different buttons", async ({
    browser,
    baseURL,
  }) => {
    const { page, context, claims } = await adminWithClaims(browser, baseURL, {
      width: 1440,
      height: 900,
      locale: "en",
    });
    for (const claim of claims) {
      const card = cardOf(page, claim);
      await expect(
        card.getByRole("button", { name: `Approve: ${claim.school}` }),
      ).toBeVisible();
      await expect(
        card.getByRole("button", { name: `Reject: ${claim.school}` }),
      ).toBeVisible();
    }
    await context.close();
  });

  test("Approve asks first, naming the school and the claimant; cancel changes nothing and returns focus", async ({
    browser,
    baseURL,
  }) => {
    const { page, context, claims } = await adminWithClaims(browser, baseURL, {
      width: 1440,
      height: 900,
      locale: "en",
    });
    const [claim] = claims;
    const button = cardOf(page, claim).getByRole("button", {
      name: `Approve: ${claim.school}`,
    });
    // Wait for hydration: a press before it would do nothing.
    await expect(button).toBeEnabled();
    await button.click();

    const dialog = page.getByRole("dialog", { name: "Approve this claim?" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(claim.school);
    await expect(dialog).toContainText(claim.email);
    // Nothing was sent: the claim is still in the queue behind the dialog.
    await expect(cardOf(page, claim)).toHaveCount(1);

    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
    await expect(cardOf(page, claim)).toHaveCount(1);

    // Escape cancels too, with the same focus return.
    await button.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
    await context.close();
  });

  test("a confirmed approval is announced, the card leaves, and focus goes to the heading", async ({
    browser,
    baseURL,
  }) => {
    const { page, context, claims } = await adminWithClaims(browser, baseURL, {
      width: 1440,
      height: 900,
      locale: "en",
    });
    const [claim, other] = claims;
    const button = cardOf(page, claim).getByRole("button", {
      name: `Approve: ${claim.school}`,
    });
    await expect(button).toBeEnabled();
    await button.click();
    await page
      .getByRole("dialog", { name: "Approve this claim?" })
      .getByRole("button", { name: "Approve" })
      .click();

    await expect(
      page.locator("[data-toast-announcer]").filter({
        // The school is isolated in the sentence (U+2068 ... U+2069).
        hasText: new RegExp(`Approved the claim for .?${claim.school}.?\\.`),
      }),
    ).toBeVisible();
    await expect(cardOf(page, claim)).toHaveCount(0);
    await expect(cardOf(page, other)).toHaveCount(1);
    await expect(page.locator("#claims-title")).toBeFocused();
    await context.close();
  });

  test("a rejection is confirmed the same way", async ({
    browser,
    baseURL,
  }) => {
    const { page, context, claims } = await adminWithClaims(browser, baseURL, {
      width: 1440,
      height: 900,
      locale: "en",
    });
    const [claim] = claims;
    const button = cardOf(page, claim).getByRole("button", {
      name: `Reject: ${claim.school}`,
    });
    await expect(button).toBeEnabled();
    await button.click();
    const dialog = page.getByRole("dialog", { name: "Reject this claim?" });
    await expect(dialog).toContainText(claim.email);
    await dialog.getByRole("button", { name: "Reject" }).click();
    await expect(
      page.locator("[data-toast-announcer]").filter({
        hasText: new RegExp(`Rejected the claim for .?${claim.school}.?\\.`),
      }),
    ).toBeVisible();
    await expect(cardOf(page, claim)).toHaveCount(0);
    await context.close();
  });

  test("in Arabic on a phone: the dialog, the announcement and no sideways scroll", async ({
    browser,
    baseURL,
  }) => {
    const { page, context, claims } = await adminWithClaims(browser, baseURL, {
      width: 390,
      height: 844,
      locale: "ar",
    });
    const [claim] = claims;
    const button = cardOf(page, claim).getByRole("button", {
      name: `وافق: ${claim.school}`,
    });
    await expect(button).toBeEnabled();
    await button.click();
    const dialog = page.getByRole("dialog", {
      name: "توافق على هذي المطالبة؟",
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(claim.email);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await dialog.getByRole("button", { name: "وافق" }).click();
    await expect(
      page
        .locator("[data-toast-announcer]")
        .filter({ hasText: "تمت الموافقة على مطالبة" }),
    ).toBeVisible();
    await expect(cardOf(page, claim)).toHaveCount(0);
    await context.close();
  });
});
