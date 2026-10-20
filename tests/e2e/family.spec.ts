import { expect, test, type Page } from "@playwright/test";

import { signOut, openSchool, chooseFirstCourse } from "./helpers";

/**
 * A parent links to their child's account and applies for them (D-0023).
 * The student has to accept first; until then the parent sees nothing.
 */

const PASSWORD = "a long enough password";

function uniqueEmail(label: string): string {
  return `e2e-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
}

async function register(
  page: Page,
  role: RegExp,
  first: string,
  email: string,
): Promise<void> {
  await page.goto("/register");
  await page.getByLabel(role).check();
  await page.getByLabel("First name").fill(first);
  await page.getByLabel("Last name").fill("Family");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);
}

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);
}

test("a parent links to a student, who accepts, then applies for them", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const studentEmail = uniqueEmail("child");
  const parentEmail = uniqueEmail("parent");

  await register(page, /I am the student/i, "Layla", studentEmail);
  await signOut(page);

  // The parent asks. The answer does not say whether the account exists.
  await register(page, /parent or guardian/i, "Mona", parentEmail);
  await page.getByLabel("Your child's email address").fill(studentEmail);
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.locator('p[role="status"]')).toContainText(
    "they will see your request",
  );
  // Nothing is listed until the student accepts: a pending row would tell
  // the sender that the email belongs to a student.
  await expect(page.getByText("No links yet.")).toBeVisible();
  await signOut(page);

  // The student accepts.
  await signIn(page, studentEmail);
  await expect(page.getByText("wants to link to your account")).toBeVisible();
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(
    page.getByText("Linked", { exact: false }).first(),
  ).toBeVisible();
  await signOut(page);

  // The parent can now apply for the student.
  await signIn(page, parentEmail);
  await page.goto("/schools");
  await openSchool(page);
  await chooseFirstCourse(page);
  await page.getByLabel("Applying for").selectOption({ label: "Layla Family" });
  await page.getByRole("button", { name: /start application/i }).click();
  await page.waitForURL(/\/applications\/[0-9a-f-]+/);

  await page.goto("/dashboard");
  await expect(page.getByText("For Layla Family")).toBeVisible();
});
