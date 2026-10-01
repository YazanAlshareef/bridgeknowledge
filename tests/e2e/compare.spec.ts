import { expect, test } from "@playwright/test";

import { openSchool, settled } from "./helpers";

/**
 * Save two schools, then see them side by side.
 *
 * The homepage promises a comparison. This proves the promise has a working
 * page behind it, reached the way a visitor would reach it.
 */

test("saves two schools and compares them side by side", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("First name").fill("Compare");
  await page.getByLabel("Last name").fill("Student");
  await page
    .getByLabel("Email")
    .fill(
      `e2e-compare-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
    );
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);

  // One saved school is not a comparison: no link yet, and the page says why.
  await expect(
    page.getByRole("link", { name: "Compare saved schools" }),
  ).toHaveCount(0);

  const names: string[] = [];
  for (const index of [0, 1]) {
    await page.goto("/schools");
    await openSchool(page, index);
    names.push(await page.getByRole("heading", { level: 1 }).innerText());
    const save = page.getByRole("button", { name: "Save school" });
    await save.click();
    await expect(save).toHaveAttribute("aria-pressed", "true");
    // The heart flips at once; wait for the server's answer before leaving
    // the page, or the request is abandoned.
    await settled(save);
  }

  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Compare saved schools" }).click();
  await expect(page).toHaveURL(/\/compare$/);

  const table = page.getByRole("table", {
    name: "Comparison of selected schools",
  });
  for (const name of names) {
    await expect(table.getByRole("link", { name })).toBeVisible();
  }
  // A price row, with each school's own currency.
  await expect(
    table.getByRole("rowheader", { name: "Starting tuition" }),
  ).toBeVisible();
});

test("sends an anonymous visitor to sign in first", async ({ page }) => {
  await page.goto("/compare");
  await expect(page).toHaveURL(/\/login\?next=\/compare/);
});
