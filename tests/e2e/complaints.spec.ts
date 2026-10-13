import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { account } from "./ai-helpers";

/**
 * Complaints (D-0039): a customer files one, the agent classifies it and keeps a
 * draft for staff only, staff write the reply, and only that customer sees it.
 */

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];
const size = { width: 1280, height: 900 };

test.describe("complaints", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(90_000);

  test("a visitor with no account is sent to sign in", async ({ page }) => {
    await page.goto("/complaints");
    await expect(page).toHaveURL(/\/login\?next=\/complaints/);
  });

  test("a customer files a complaint, staff reply, and only that customer sees the reply", async ({
    browser,
    baseURL,
  }) => {
    const customer = await account(browser, baseURL, {
      admin: false,
      ...size,
      locale: "en",
    });
    await customer.page.goto("/complaints");
    await customer.page.waitForLoadState("networkidle");
    await customer.page
      .getByLabel("What happened?")
      .fill("Your reply was slow and I was waiting a week for an answer.");
    await customer.page.getByRole("button", { name: "Send complaint" }).click();
    const sent = customer.page.getByText(/Your reference is CMP-[A-Z0-9]{8}/);
    await expect(sent).toBeVisible();
    const reference = (await sent.textContent())!.match(/CMP-[A-Z0-9]{8}/)![0];
    // Nothing the agent prepared is shown to the person who complained.
    await expect(customer.page.getByText("Draft reply")).toHaveCount(0);
    await expect(customer.page.getByText(/Waiting for a person/)).toBeVisible();
    // The form refreshes the page in place and the title can be briefly absent
    // while it does; scan only once it is back (axe: document-title).
    await expect(customer.page).toHaveTitle(/\S/);
    expect(
      (
        await new AxeBuilder({ page: customer.page })
          .withTags(AXE_TAGS)
          .analyze()
      ).violations,
    ).toEqual([]);

    const staff = await account(browser, baseURL, {
      admin: true,
      ...size,
      locale: "en",
    });
    await staff.page.goto("/admin/complaints");
    await staff.page.waitForLoadState("networkidle");
    const row = staff.page.locator(`[data-complaint="${reference}"]`);
    await expect(row).toContainText("waiting a week");
    await expect(row).toContainText("Draft reply (staff only, not sent)");
    await expect(row).toContainText("has not been sent");
    await row
      .getByLabel("Reply the customer will see")
      .fill("We are sorry for the wait. A person has now picked this up.");
    await row.getByLabel("Severity").selectOption("high");
    await row.getByLabel("Status").selectOption("in_progress");
    await row.getByRole("button", { name: `Update: ${reference}` }).click();
    await expect(row.getByText("Saved.")).toBeVisible();
    // Raised to high by staff, so it now counts as needing attention.
    await staff.page.reload();
    await expect(staff.page.locator("[data-attention]")).toContainText(
      "open complaints need attention",
    );
    expect(
      (await new AxeBuilder({ page: staff.page }).withTags(AXE_TAGS).analyze())
        .violations,
    ).toEqual([]);

    await customer.page.goto("/complaints");
    const mine = customer.page.locator("#mine-title").locator("xpath=..");
    await expect(mine).toContainText(reference);
    await expect(mine).toContainText("A person has now picked this up.");

    const other = await account(browser, baseURL, {
      admin: false,
      ...size,
      locale: "en",
    });
    await other.page.goto("/complaints");
    await expect(
      other.page.locator("#mine-title").locator("xpath=.."),
    ).not.toContainText(reference);
    await other.context.close();
    await staff.context.close();
    await customer.context.close();
  });

  test("the page is right-to-left and accessible in Arabic", async ({
    browser,
    baseURL,
  }) => {
    const customer = await account(browser, baseURL, {
      admin: false,
      width: 390,
      height: 800,
      locale: "ar",
    });
    await customer.page.goto("/complaints");
    await customer.page.waitForLoadState("networkidle");
    await expect(customer.page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(customer.page.getByLabel("ماذا حدث؟")).toBeVisible();
    expect(
      (
        await new AxeBuilder({ page: customer.page })
          .withTags(AXE_TAGS)
          .analyze()
      ).violations,
    ).toEqual([]);
    await customer.context.close();
  });

  test("the support page links to the complaints page", async ({
    browser,
    baseURL,
  }) => {
    const customer = await account(browser, baseURL, {
      admin: false,
      ...size,
      locale: "en",
    });
    await customer.page.goto("/support");
    await customer.page
      .getByRole("link", { name: "Want to make a complaint instead?" })
      .click();
    await expect(customer.page).toHaveURL(/\/complaints$/);
    await customer.context.close();
  });
});
