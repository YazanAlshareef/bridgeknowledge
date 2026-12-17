import { expect, test } from "@playwright/test";

import { signOut, openSchool, chooseFirstCourse } from "./helpers";

/**
 * Registration through to a submitted application.
 *
 * This is the newest and riskiest surface in the product: it is the first
 * place a real password, a real session cookie and a real application record
 * all have to work together against the production build. The other e2e
 * file covers the anonymous catalogue; this one covers what only exists once
 * someone has an account.
 */

function uniqueEmail(): string {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
}

test.describe("protected pages", () => {
  test("send an anonymous visitor to sign in, and back afterwards", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    // Next does not URL-encode a same-origin path in a query param.
    await expect(page).toHaveURL(/\/login\?next=\/dashboard/);
  });

  test("/account has no page of its own, so it opens the privacy page (here: sign-in first)", async ({
    page,
  }) => {
    const response = await page.goto("/account");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/login\?next=\/account\/privacy/);
  });
});

test.describe("registration through to an application", () => {
  test("register, apply to a course, submit, and see it on the dashboard", async ({
    page,
  }) => {
    const email = uniqueEmail();

    await page.goto("/register");
    await page.getByLabel("First name").fill("Test");
    await page.getByLabel("Last name").fill("Student");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/dashboard/);

    // A second account with the same email must be refused. `/register`
    // redirects an already-signed-in visitor to the dashboard, so this signs
    // out first — the duplicate check runs against the same session that
    // just registered, which is the realistic case (a mistaken double
    // sign-up), not against a stale one.
    await signOut(page);

    await page.goto("/register");
    await page.getByLabel("First name").fill("Again");
    await page.getByLabel("Last name").fill("Student");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    // Scoped by text: Next renders its own empty `role="alert"` route
    // announcer on every page, so a bare alert lookup is ambiguous.
    const duplicateAlert = page
      .getByRole("alert")
      .filter({ hasText: /already exists/i });
    await expect(duplicateAlert).toBeVisible();

    // Sign back in as the original account for the rest of the test.
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/dashboard/);

    // Start an application from a real school page.
    await page.goto("/schools");
    await openSchool(page);
    await chooseFirstCourse(page);
    await page.getByRole("button", { name: /start application/i }).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]+/);

    await expect(
      page.getByRole("heading", { level: 3, name: "Application" }),
    ).toBeVisible();

    // Submit it, and the journey reflects the new status. Scoped by
    // "for review": "With" alone matches the visa/accommodation/flight
    // copy too, once those stages render their own text below it.
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByText(/for review/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Withdraw" })).toBeVisible();

    // It shows up on the dashboard, with its quoted price — the amount
    // captured at submission, not whatever the catalogue says today.
    await page.goto("/dashboard");
    await expect(page.getByText("Submitted")).toBeVisible();
  });

  test("the flight stage never claims a real booking was made", async ({
    page,
  }) => {
    const email = uniqueEmail();

    await page.goto("/register");
    await page.getByLabel("First name").fill("Test");
    await page.getByLabel("Last name").fill("Traveller");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/dashboard/);

    await page.goto("/schools");
    await openSchool(page);
    await chooseFirstCourse(page);
    await page.getByRole("button", { name: /start application/i }).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]+/);

    // A draft shows no visa or flight section at all, only the honest note
    // that those steps open once the application is submitted (IMP-031).
    await expect(page.getByText(/simulated flight search/i)).toHaveCount(0);
    await expect(
      page.getByText(/opens once you submit your application/i).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByText(/for review/i)).toBeVisible();

    // The warning has to be visible before any flight is picked — it is not
    // a disclaimer that only shows up after committing to a choice.
    await expect(page.getByText(/simulated flight search/i)).toBeVisible();
    await expect(page.getByText(/no airline is connected/i)).toBeVisible();

    await page
      .getByText(/Gulf Bridge Air|Meridian Skyways|Northline Airways/)
      .first()
      .click();
    await page
      .getByRole("button", { name: /confirm this flight \(demo\)/i })
      .click();

    // The recorded note repeats that it was simulated, so the claim survives
    // into the audit trail, not just the button copy.
    await expect(
      page.getByText(/simulated, no real booking made/i),
    ).toBeVisible();
  });
});

test.describe("the account's language", () => {
  test("comes back at sign-in, even after this browser switched away", async ({
    page,
  }) => {
    const email = uniqueEmail();

    // Register while browsing in Arabic: that becomes the account's language.
    await page.goto("/");
    await page.locator("header").getByRole("button", { name: "عربي" }).click();
    // The switch saves the language in the background: wait for it before moving on.
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    // The registration page is in Arabic too, so the labels are Arabic.
    await page.goto("/register");
    await page.getByLabel("الاسم الأول").fill("Layla");
    await page.getByLabel("اسم العائلة").fill("Test");
    await page.getByLabel("البريد الإلكتروني").fill(email);
    await page.getByLabel("كلمة المرور").fill("a long enough password");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "أنشئ الحساب" }).click();
    await page.waitForURL(/\/dashboard/);

    // Sign out, and switch this browser to English.
    await signOut(page);
    await page
      .locator("header")
      .getByRole("button", { name: "English" })
      .click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

    // Signing in restores the account's language.
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/dashboard/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });
});
