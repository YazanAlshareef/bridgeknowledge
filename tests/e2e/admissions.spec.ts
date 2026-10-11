import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { account, api } from "./ai-helpers";

/**
 * Admissions (D-0040): staff prepare a draft enquiry to a college, fill it in,
 * approve it, and record what they sent and what came back. The platform sends
 * nothing.
 */

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];
const size = { width: 1280, height: 900 };

test.describe("admissions", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(120_000);

  test("a customer cannot open the admissions page", async ({
    browser,
    baseURL,
  }) => {
    const customer = await account(browser, baseURL, {
      admin: false,
      ...size,
      locale: "en",
    });
    const response = await customer.page.goto("/admin/admissions");
    expect(response?.status()).toBe(404);
    const denied = await api(
      customer.page,
      "POST",
      "/api/v1/admin/admissions",
      {
        applicationReference: "BK-AAAA0000",
      },
    );
    expect(denied.status).toBe(403);
    await customer.context.close();
  });

  test("staff prepare, complete, approve, mark sent and record a response", async ({
    browser,
    baseURL,
  }) => {
    const customer = await account(browser, baseURL, {
      admin: false,
      ...size,
      locale: "en",
    });
    const schools = await api(customer.page, "GET", "/api/v1/schools");
    const slug = schools.body.data.data[0].slug as string;
    const detail = await api(customer.page, "GET", `/api/v1/schools/${slug}`);
    const course = detail.body.data.courses[0];
    const created = await api(customer.page, "POST", "/api/v1/applications", {
      courseId: course.id,
      ...(course.priceUnit === "per_week"
        ? { durationWeeks: course.minWeeks ?? 2 }
        : {}),
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const applicationReference = created.body.data.reference as string;

    const staff = await account(browser, baseURL, {
      admin: true,
      ...size,
      locale: "en",
    });
    await staff.page.goto("/admin/admissions");
    await staff.page.waitForLoadState("networkidle");
    await staff.page
      .getByLabel("Application reference")
      .fill(applicationReference);
    await staff.page.getByRole("button", { name: "Prepare a draft" }).click();
    const done = staff.page.getByText(/Draft prepared: ENQ-[A-Z0-9]{8}/);
    await expect(done).toBeVisible();
    const reference = (await done.textContent())!.match(/ENQ-[A-Z0-9]{8}/)![0];

    const card = staff.page.locator(`[data-enquiry="${reference}"]`);
    // The application has no start date, so staff are told, not guessed for.
    await expect(card).toContainText("Needs your attention");
    await expect(card).toContainText("The application has no start date.");
    await expect(card.getByLabel("Message")).toHaveValue(
      /\[student name: staff to add\]/,
    );
    // The student's name is not in the draft.
    await expect(card.getByLabel("Message")).not.toHaveValue(/Student/);
    expect(
      (await new AxeBuilder({ page: staff.page }).withTags(AXE_TAGS).analyze())
        .violations,
    ).toEqual([]);

    // Approving with placeholders still in the text is refused.
    await card
      .getByLabel("Why the open points are acceptable")
      .fill("The student will confirm the start date.");
    await card
      .getByRole("button", { name: `Approve this text: ${reference}` })
      .click();
    await expect(card.getByText(/That did not work/)).toBeVisible();

    await card
      .getByLabel("Message")
      .fill(
        "Dear Admissions Team,\n\nPlease confirm availability and the current entry requirements for this course.\n\nKind regards,\nSara\nBridge Knowledge",
      );
    // Unsaved edits cannot be approved: what is on screen must be what is approved.
    await card
      .getByRole("button", { name: `Approve this text: ${reference}` })
      .click();
    await expect(card.getByText(/unsaved changes/)).toBeVisible();
    await card
      .getByRole("button", { name: `Save draft: ${reference}` })
      .click();
    await expect(card.getByText("Done.")).toBeVisible();

    await card
      .getByLabel("Why the open points are acceptable")
      .fill("The student will confirm the start date.");
    await card
      .getByRole("button", { name: `Approve this text: ${reference}` })
      .click();
    await expect(card).toContainText("Approved");
    await expect(card).toContainText(
      "The student will confirm the start date.",
    );
    // An approved text is read-only: you must withdraw the approval to change it.
    await expect(card.locator("[data-approved-text]")).toContainText(
      "Please confirm availability",
    );
    await expect(card.getByLabel("Message")).toHaveCount(0);
    await expect(
      card.getByRole("button", {
        name: `Withdraw the approval to edit: ${reference}`,
      }),
    ).toBeVisible();

    await card
      .getByLabel("How and to whom you sent it")
      .fill("Emailed to the admissions office by Sara.");
    await card
      .getByRole("button", { name: `Mark as sent: ${reference}` })
      .click();
    await expect(card).toContainText("Sent by staff");

    await card
      .getByLabel("What the college said, in your words")
      .fill("They will reply within five working days.");
    await card
      .getByRole("button", { name: `Record the response: ${reference}` })
      .click();
    await expect(card).toContainText("Response recorded");
    await expect(card).toContainText(
      "They will reply within five working days.",
    );
    expect(
      (await new AxeBuilder({ page: staff.page }).withTags(AXE_TAGS).analyze())
        .violations,
    ).toEqual([]);

    await card.getByRole("button", { name: `Close: ${reference}` }).click();
    await expect(card).toContainText("Closed");
    await staff.context.close();
    await customer.context.close();
  });

  test("the page is right-to-left and accessible in Arabic", async ({
    browser,
    baseURL,
  }) => {
    const staff = await account(browser, baseURL, {
      admin: true,
      width: 390,
      height: 800,
      locale: "ar",
    });
    await staff.page.goto("/admin/admissions");
    await staff.page.waitForLoadState("networkidle");
    await expect(staff.page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(staff.page.getByLabel("الرقم المرجعي للطلب")).toBeVisible();
    expect(
      (await new AxeBuilder({ page: staff.page }).withTags(AXE_TAGS).analyze())
        .violations,
    ).toEqual([]);
    await staff.context.close();
  });
});
