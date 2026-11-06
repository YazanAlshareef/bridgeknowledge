import { execFileSync } from "node:child_process";

import { expect, test } from "@playwright/test";

import { caller, newPage } from "./a11y-helpers";

/**
 * Agency sign-up and sign-in are closed (D-0052). The accounts, links and
 * routes are dormant, not deleted: this replaces the journey that used to
 * register an agent, link a student and apply for them.
 */

const PASSWORD = "a long enough password";
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

test("sign-up offers a student, a parent and a school, and no agency", async ({
  page,
}) => {
  await page.goto("/register");
  const roles = page.getByRole("radio");
  await expect(roles).toHaveCount(3);
  await expect(page.getByLabel(/I am the student/i)).toBeChecked();
  await expect(page.getByLabel(/parent or guardian/i)).toBeVisible();
  await expect(page.getByLabel(/represent a school/i)).toBeVisible();
  await expect(page.getByText(/counsellor or agency/i)).toHaveCount(0);

  // Arabic, same.
  await page
    .context()
    .addCookies([{ name: "bk_locale", value: "ar", url: page.url() }]);
  await page.goto("/register");
  await expect(page.getByRole("radio")).toHaveCount(3);
  await expect(page.getByText("حساب مستشار تعليمي أو وكالة")).toHaveCount(0);
});

test("the API refuses to register an agency or an administrator", async ({
  browser,
}) => {
  const page = await newPage(browser);
  const call = caller(page);
  for (const role of ["agent", "admin"]) {
    const response = await call("POST", "/api/v1/auth/register", {
      email: `e2e-nope-${role}-${stamp()}@example.test`,
      password: PASSWORD,
      role,
      firstName: "No",
      lastName: "Way",
      acceptTerms: true,
    });
    expect(response.status, role).toBe(422);
  }
  await page.context().close();
});

test("an existing agency account is told, plainly, that agency accounts are paused", async ({
  browser,
}) => {
  const page = await newPage(browser);
  const call = caller(page);
  const email = `e2e-agency-${stamp()}@example.test`;
  const registered = await call("POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Paused",
    lastName: "Agency",
    acceptTerms: true,
  });
  expect(registered.status).toBe(201);
  await call("POST", "/api/v1/auth/logout");
  execFileSync("pnpm", ["e2e:agency", email], { stdio: "pipe" });

  for (const locale of ["en", "ar"] as const) {
    await page
      .context()
      .addCookies([{ name: "bk_locale", value: locale, url: page.url() }]);
    await page.goto("/login");
    await page
      .getByLabel(locale === "en" ? "Email" : "البريد الإلكتروني")
      .fill(email);
    await page
      .getByLabel(locale === "en" ? "Password" : "كلمة المرور")
      .fill(PASSWORD);
    await page
      .getByRole("button", {
        name: locale === "en" ? "Sign in" : "سجّل الدخول",
      })
      .click();
    const notice = page.getByRole("alert").filter({
      hasText: locale === "en" ? /paused/i : "موقوفة",
    });
    await expect(notice).toBeVisible();
    await expect(
      notice.getByRole("link", {
        name: locale === "en" ? "Contact support" : "تواصل مع الدعم",
      }),
    ).toHaveAttribute("href", "/support");
    // No session: the dashboard still sends them to sign in.
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=/);
  }

  // The bearer-token door refuses the same way.
  const token = await call("POST", "/api/v1/auth/token", {
    email,
    password: PASSWORD,
  });
  expect(token.status).toBe(403);
  expect(token.body.error.details.reason).toBe("agency_paused");
  await page.context().close();
});
