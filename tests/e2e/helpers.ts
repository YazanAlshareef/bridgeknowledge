import { expect, type Locator, type Page } from "@playwright/test";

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

/**
 * Wait until /schools is interactive. A controlled field changed before
 * hydration finishes is put back to its server-rendered value, so a test that
 * goes straight to a select can lose its choice. (No-JavaScript tests never
 * hydrate: do not call this there.)
 */
export async function hydrated(page: Page): Promise<void> {
  await page
    .locator('aside[data-hydrated="true"]')
    .waitFor({ state: "attached" });
}

/**
 * Wait for a save heart or save button to finish its request: while busy it is
 * `aria-busy`, and a click on it is ignored. The heart flips at once
 * (optimistic), so "pressed" alone does not mean the server has answered.
 */
export async function settled(button: Locator): Promise<void> {
  await expect(button).not.toHaveAttribute("aria-busy", "true");
}

/**
 * Wait until a school's page is interactive: its application panel marks
 * itself `data-hydrated` once React has taken over. A choice made before that
 * (a Select button, a thumbnail) would be undone by hydration.
 */
export async function schoolReady(page: Page): Promise<void> {
  await page
    .locator('section#apply[data-hydrated="true"]')
    .waitFor({ state: "attached" });
}

/**
 * The sticky tab strip's bottom edge, in viewport pixels: anything above it
 * is covered by the header and the strip.
 */
export async function tabStripBottom(page: Page): Promise<number> {
  return page.evaluate(() => {
    const nav = document.querySelector<HTMLElement>(
      'main nav[aria-label="On this page"], main nav[aria-label="في هذه الصفحة"]',
    );
    return nav ? nav.getBoundingClientRect().bottom : 0;
  });
}

/**
 * Choose the first course on a school's page, as a visitor does by clicking a
 * card's "Select course" (the application panel starts with nothing chosen, and
 * Start asks for a course). Waits for the page to be interactive first, because
 * the Select controls are only drawn once it is.
 */
export async function chooseFirstCourse(page: Page): Promise<void> {
  await schoolReady(page);
  await page.locator("label:has(input[name='apply-course'])").first().click();
  await expect(page.locator("input[name='apply-course']:checked")).toHaveCount(
    1,
  );
}
