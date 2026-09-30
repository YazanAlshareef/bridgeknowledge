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
