import { expect, test } from "@playwright/test";

/**
 * The school's own side of an application: claiming a listing at
 * registration, seeing an application land on `/school`, answering the
 * applicant's message, and driving it forward with the transition buttons
 * on the journey timeline.
 *
 * This is the counterpart to `account-and-applications.spec.ts`, which only
 * ever exercises the student side. Backend authorisation for a school actor
 * was already covered in `tests/integration/application-access.test.ts`;
 * this checks the actual screens a school administrator uses reach the same
 * endpoints correctly.
 */

function uniqueEmail(label: string): string {
  return `e2e-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("a school sees a submitted application and moves it into review", async ({
  page,
}) => {
  // Open a real school's detail page and capture its name — the school
  // picker at registration lists schools by name, and the assertion later
  // needs to find the SAME school's card on the school dashboard.
  await page.goto("/schools");
  await page
    .getByRole("link", { name: /view school/i })
    .first()
    .click();
  const schoolName = await page.getByRole("heading", { level: 1 }).innerText();

  // A student applies to that school.
  const studentEmail = uniqueEmail("student");
  await page.goto("/register");
  await page.getByLabel("First name").fill("Applying");
  await page.getByLabel("Last name").fill("Student");
  await page.getByLabel("Email").fill(studentEmail);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/schools");
  await page
    .getByRole("link", { name: /view school/i })
    .first()
    .click();
  await page.getByRole("button", { name: /start application/i }).click();
  await page.waitForURL(/\/applications\/[0-9a-f-]+/);
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.getByText(/for review/i)).toBeVisible();

  // Re-runs against the same seeded database can leave more than one
  // "Applying Student" application at this school, so the reference — not
  // the name — is what identifies THIS run's application on the dashboard.
  const reference = await page
    .getByText(/^BK-[0-9A-HJKMNP-TV-Z]{6}$/)
    .first()
    .innerText();

  // School accounts are unverified (D-0018), so the applicant is warned
  // about payment instructions arriving by message.
  await expect(
    page.getByText(/school accounts .* are not verified yet/i),
  ).toBeVisible();

  // The student asks the school a question on the application itself.
  const question = `Is there a placement test? (${reference})`;
  await page
    .getByRole("textbox", { name: `Message ${schoolName}` })
    .fill(question);
  await page.getByRole("button", { name: "Send message" }).click();
  const messages = page.getByRole("list", { name: "Messages" });
  await expect(messages.getByText(question)).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("/");

  // A school administrator registers and claims that same school.
  const schoolAdminEmail = uniqueEmail("school-admin");
  await page.goto("/register");
  await page.getByLabel(/I represent a school/i).check();
  const schoolSelect = page.getByLabel(/which school are you representing/i);
  const optionValue = await schoolSelect
    .locator("option", {
      hasText: new RegExp(`^${escapeRegExp(schoolName)} —`),
    })
    .first()
    .getAttribute("value");
  await schoolSelect.selectOption(optionValue!);
  await page.getByLabel("First name").fill("Admissions");
  await page.getByLabel("Last name").fill("Team");
  await page.getByLabel("Email").fill(schoolAdminEmail);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("button", { name: "Create account" }).click();

  // A school registrant lands on the school dashboard, not the student one.
  await page.waitForURL(/\/school$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Applications" }),
  ).toBeVisible();

  const card = page.getByRole("link", { name: new RegExp(reference) });
  await expect(card).toBeVisible();
  // The student's question is waiting, and the card says so.
  await expect(card).toContainText("1 new message");
  await card.click();
  await page.waitForURL(/\/applications\/[0-9a-f-]+/);
  const applicationUrl = page.url();

  // The applicant's name is the headline here — the school already knows
  // its own name, it does not know who just applied.
  await expect(
    page.getByRole("heading", { level: 1, name: "Applying Student" }),
  ).toBeVisible();

  // The school sees where the applicant has got to, never the applicant's
  // own controls: it once saw the simulated flight booking and a
  // "Mark as studying" button, and the server accepted both.
  await expect(page.getByText(/simulated flight search/i)).toHaveCount(0);
  await expect(
    page.getByText(/the applicant records this step themselves/i),
  ).toHaveCount(6);

  // The student's question is waiting, under the student's name, and the
  // school's reply lands in the same thread.
  const thread = page.getByRole("list", { name: "Messages" });
  await expect(thread.getByText(question)).toBeVisible();
  await expect(thread.getByText("Applying Student")).toBeVisible();
  await page
    .getByRole("textbox", { name: "Message the applicant" })
    .fill("Yes, on your first Monday.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(thread.getByText("Yes, on your first Monday.")).toBeVisible();

  // Opening the thread read it: back on the dashboard, the badge is gone.
  await page.goto("/school");
  await expect(
    page.getByRole("link", { name: new RegExp(reference) }),
  ).not.toContainText("new message");
  await page.goto(applicationUrl);

  await page.getByRole("button", { name: "Start review" }).click();
  await expect(
    page.getByRole("button", { name: "Request documents" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start review" }),
  ).not.toBeVisible();
});
