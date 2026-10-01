import type { Page } from "@playwright/test";

/**
 * Sign out from the desktop header. Sign out lives in the account menu, so
 * the menu is opened first (its trigger is the header's `<summary>` named
 * "Account", or "حسابي" in Arabic).
 */
export async function signOut(page: Page): Promise<void> {
  await page
    .locator("header summary", { hasText: /Account|حسابي/ })
    .first()
    .click();
  await page.getByRole("button", { name: /Sign out|تسجيل الخروج/ }).click();
  await page.waitForURL("/");
}

/**
 * The title link of each school card on /schools (the card is one link, its
 * name). Scoped to `main` so the header's and footer's links are not counted.
 */
export function schoolLinks(page: Page) {
  return page.locator("main article h3 a");
}

/** Create a student account and land on its dashboard. */
export async function registerStudent(
  page: Page,
  label: string,
): Promise<void> {
  await page.goto("/register");
  await page.getByLabel("First name").fill(label);
  await page.getByLabel("Last name").fill("Student");
  await page
    .getByLabel("Email")
    .fill(
      `e2e-${label.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
    );
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);
}

/**
 * Open the nth school card's page and wait until it is there. A card link is a
 * client-side navigation, so the click returns before the page has changed:
 * reading the page straight after it can read the results page instead.
 */
export async function openSchool(page: Page, index = 0): Promise<void> {
  await schoolLinks(page).nth(index).click();
  await page.waitForURL(/\/schools\/[a-z0-9-]+$/);
}
