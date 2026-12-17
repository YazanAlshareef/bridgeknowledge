import { expect, test } from "@playwright/test";

import { caller } from "./a11y-helpers";
import { promoteAndSignInAsAdmin } from "./admin-helpers";
import { signOut, openSchool, chooseFirstCourse } from "./helpers";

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

test("a school sees a submitted application and moves it into review and on to an offer", async ({
  page,
}) => {
  // Three accounts, an administrator promotion and an approval: longer
  // than the default budget for one test.
  test.setTimeout(90_000);

  // Open a real school's detail page and capture its name — the school
  // picker at registration lists schools by name, and the assertion later
  // needs to find the SAME school's card on the school dashboard.
  await page.goto("/schools");
  await openSchool(page);
  const schoolName = await page.getByRole("heading", { level: 1 }).innerText();

  // A student applies to that school.
  const studentEmail = uniqueEmail("student");
  await page.goto("/register");
  await page.getByLabel("First name").fill("Applying");
  await page.getByLabel("Last name").fill("Student");
  await page.getByLabel("Email").fill(studentEmail);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/schools");
  await openSchool(page);
  await chooseFirstCourse(page);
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

  await signOut(page);

  // A school administrator registers and claims that same school.
  const schoolAdminEmail = uniqueEmail("school-admin");
  await page.goto("/register");
  await page.getByLabel(/I represent a school/i).check();
  // Found by searching, not from a fixed list: every listed school can be
  // claimed, not only the first fifty.
  await page
    .getByRole("searchbox", { name: /which school are you representing/i })
    .fill(schoolName);
  await page
    .getByRole("radio", { name: new RegExp(`^${escapeRegExp(schoolName)} ·`) })
    .check();
  await page.getByLabel("First name").fill("Admissions");
  await page.getByLabel("Last name").fill("Team");
  await page.getByLabel("Email").fill(schoolAdminEmail);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();

  // A school registrant lands on the school dashboard, not the student
  // one, and the claim is waiting for approval (D-0022): nothing about the
  // student's application is visible yet.
  await page.waitForURL(/\/school$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Waiting for approval" }),
  ).toBeVisible();
  await expect(page.getByText(reference)).toHaveCount(0);
  await signOut(page);

  // An administrator approves it. Made the only way an administrator can be
  // made: the promote script, against the database.
  const adminEmail = uniqueEmail("admin");
  await page.goto("/register");
  await page.getByLabel("First name").fill("Platform");
  await page.getByLabel("Last name").fill("Admin");
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);
  // Promotion revokes the old session; an administrator signs in through the
  // two-step flow (D-0052), here by its API from inside the page.
  await promoteAndSignInAsAdmin(
    caller(page),
    adminEmail,
    "a long enough password",
  );
  await page.goto("/admin/claims");
  const claim = page
    .getByRole("listitem")
    .filter({ hasText: schoolAdminEmail });
  await claim.getByRole("button", { name: "Approve" }).click();
  // Approving asks first (W7a): the dialog names the school and the claimant.
  await page
    .getByRole("dialog", { name: "Approve this claim?" })
    .getByRole("button", { name: "Approve" })
    .click();
  await expect(
    page.getByRole("listitem").filter({ hasText: schoolAdminEmail }),
  ).toHaveCount(0);
  await signOut(page);

  // Back as the school: now the applications are there.
  await page.goto("/login");
  await page.getByLabel("Email").fill(schoolAdminEmail);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("button", { name: "Sign in" }).click();
  // Signed in lands on /dashboard, which sends a school account to /school.
  await page.waitForURL(/\/school$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Applications" }),
  ).toBeVisible();

  // The card's link is its title; its accessible name is still the whole card
  // (aria-labelledby), and the card is the list item around it (D-0055).
  const link = page.getByRole("link", { name: new RegExp(reference) });
  await expect(link).toBeVisible();
  const card = page.locator("li").filter({ has: link });
  // The student's question is waiting, and the card says so, in text and in
  // the link's name.
  await expect(card).toContainText("1 new message");
  await expect(link).toHaveAccessibleName(/1 new message/);
  await link.click();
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

  // The school issues an offer. Until the student accepts it, the visa,
  // flight and arrival steps stay closed (D-0083).
  await page.getByRole("button", { name: "Issue offer" }).click();
  await expect(
    page.getByText(/waiting on the applicant to accept/i).first(),
  ).toBeVisible();
  await signOut(page);

  // The student accepts, and only then does the flight step open.
  await page.goto("/login");
  await page.getByLabel("Email").fill(studentEmail);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);
  await page.goto(applicationUrl);
  await expect(page.getByText(/simulated flight search/i)).toHaveCount(0);
  await page.getByRole("button", { name: "Accept offer" }).click();
  await expect(page.getByText(/simulated flight search/i)).toBeVisible();
});
