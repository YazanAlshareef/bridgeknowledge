import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { account, api, stamp } from "./ai-helpers";

/**
 * Help and support (D-0038): answers only from articles a person verified,
 * hands the rest to staff only when the customer presses the button, and keeps
 * one customer's requests from another.
 */

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];
const word = `zebu${stamp()
  .replace(/[^a-z0-9]/g, "")
  .slice(-8)}`;

test.describe("support", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(90_000);

  test("an article becomes an answer only after staff verify it and mark it public", async ({
    browser,
    baseURL,
  }) => {
    const staff = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    const created = await api(staff.page, "POST", "/api/v1/admin/knowledge", {
      key: `e2e-${word}`,
      kind: "faq",
      audience: "public",
      titleEn: `${word} guide`,
      bodyEn: `${word} steps: open it and press the button.`,
      sourceNote: "E2E procedure",
      ownerName: "E2E team",
    });
    expect(created.status).toBe(201);

    const asker = await account(browser, baseURL, {
      admin: false,
      width: 1280,
      height: 900,
      locale: "en",
    });
    const ask = async () => {
      await asker.page.goto("/support");
      // A press before hydration would reload the page instead of asking.
      await asker.page.waitForLoadState("networkidle");
      await asker.page.getByLabel("Your question").fill(`How do I ${word}?`);
      await asker.page.getByRole("button", { name: "Ask" }).click();
    };
    // A draft is not an answer.
    await ask();
    await expect(
      asker.page.locator('[data-outcome="needs_person"]'),
    ).toBeVisible();
    await expect(asker.page.getByText(`${word} guide`)).toHaveCount(0);

    const verified = await api(
      staff.page,
      "POST",
      `/api/v1/admin/knowledge/${created.body.data.id}/verify`,
    );
    expect(verified.status).toBe(200);
    await ask();
    const answer = asker.page.locator('[data-outcome="answered"]');
    await expect(answer).toContainText(`${word} guide`);
    await expect(answer).toContainText("Checked on");
    await expect(answer).toContainText("E2E procedure");
    await expect(answer).toContainText("not a government body");
    expect(
      (await new AxeBuilder({ page: asker.page }).withTags(AXE_TAGS).analyze())
        .violations,
    ).toEqual([]);
    await staff.context.close();
    await asker.context.close();
  });

  test("a visitor with no account is told how to reach a person, and nothing is saved", async ({
    page,
  }) => {
    await page.goto("/support");
    await page
      .getByLabel("Your question")
      .fill("Something nobody has ever written down about?");
    await page.getByRole("button", { name: "Ask" }).click();
    const out = page.locator('[data-outcome="needs_person"]');
    await expect(out).toContainText("could not answer");
    await expect(out).toContainText("you need an account");
  });

  test("a customer sends a question to staff, staff reply, and only that customer sees the reply", async ({
    browser,
    baseURL,
  }) => {
    const customer = await account(browser, baseURL, {
      admin: false,
      width: 1280,
      height: 900,
      locale: "en",
    });
    await customer.page.goto("/support");
    await customer.page.waitForLoadState("networkidle");
    const question = `Where is my parcel${stamp()
      .replace(/[^a-z0-9]/g, "")
      .slice(-6)}?`;
    await customer.page.getByLabel("Your question").fill(question);
    await customer.page.getByRole("button", { name: "Ask" }).click();
    await expect(customer.page.getByText(/sends your question/)).toBeVisible();
    await customer.page
      .getByRole("button", { name: "Send this to our team" })
      .click();
    const sent = customer.page.getByText(/Your reference is SUP-[A-Z0-9]{8}/);
    await expect(sent).toBeVisible();
    const reference = (await sent.textContent())!.match(/SUP-[A-Z0-9]{8}/)![0];

    const staff = await account(browser, baseURL, {
      admin: true,
      width: 1280,
      height: 900,
      locale: "en",
    });
    await staff.page.goto("/admin/support");
    const row = staff.page.locator(`[data-case="${reference}"]`);
    await expect(row).toContainText(question);
    await row.getByLabel("Reply shown to the customer").fill("It left today.");
    await row.getByLabel("Status").selectOption("resolved");
    await row.getByRole("button", { name: `Update: ${reference}` }).click();
    await expect(row.getByText("Saved.")).toBeVisible();
    expect(
      (await new AxeBuilder({ page: staff.page }).withTags(AXE_TAGS).analyze())
        .violations,
    ).toEqual([]);

    await customer.page.goto("/support");
    const mine = customer.page.locator("#mine-title").locator("xpath=..");
    await expect(mine).toContainText(reference);
    await expect(mine).toContainText("Resolved");
    await expect(mine).toContainText("It left today.");

    // Someone else cannot read it.
    const other = await account(browser, baseURL, {
      admin: false,
      width: 1280,
      height: 900,
      locale: "en",
    });
    const list = await api(other.page, "GET", "/api/v1/support/cases");
    expect(JSON.stringify(list.body)).not.toContain(reference);
    const mineList = await api(customer.page, "GET", "/api/v1/support/cases");
    const id = mineList.body.data.find(
      (c: { reference: string }) => c.reference === reference,
    ).id;
    expect(
      (await api(other.page, "GET", `/api/v1/support/cases/${id}`)).status,
    ).toBe(404);
    expect(
      (await api(other.page, "GET", "/api/v1/admin/support-cases")).status,
    ).toBe(403);
    for (const c of [customer, staff, other]) await c.context.close();
  });

  test("the staff pages and the support page are right-to-left and fit a phone in Arabic", async ({
    browser,
    baseURL,
  }) => {
    const staff = await account(browser, baseURL, {
      admin: true,
      width: 390,
      height: 844,
      locale: "ar",
    });
    for (const path of ["/support", "/admin/knowledge", "/admin/support"]) {
      await staff.page.goto(path);
      await expect(staff.page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(staff.page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(
        await staff.page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      expect(
        (
          await new AxeBuilder({ page: staff.page })
            .withTags(AXE_TAGS)
            .analyze()
        ).violations,
      ).toEqual([]);
    }
    await staff.context.close();
  });

  test("the staff pages are closed to a student and to a visitor", async ({
    browser,
    baseURL,
    page,
  }) => {
    for (const path of ["/admin/knowledge", "/admin/support"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
    }
    const student = await account(browser, baseURL, {
      admin: false,
      width: 1280,
      height: 800,
      locale: "en",
    });
    for (const path of ["/admin/knowledge", "/admin/support"]) {
      expect((await student.page.goto(path))?.status()).toBe(404);
    }
    expect(
      (await api(student.page, "GET", "/api/v1/admin/knowledge")).status,
    ).toBe(403);
    await student.context.close();
  });
});
