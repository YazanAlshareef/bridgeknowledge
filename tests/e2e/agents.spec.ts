import { expect, test, type Page } from "@playwright/test";

/**
 * An agent represents a student and applies for them (D-0026). The student
 * has to accept first; until then the agent has nobody to apply for.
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
  await page.getByLabel("Last name").fill("Agency");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);
}

async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("/");
}

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);
}

async function openFirstSchool(page: Page): Promise<void> {
  await page.goto("/schools");
  await page
    .getByRole("link", { name: /view school/i })
    .first()
    .click();
  await page.waitForURL(/\/schools\/[^/]+$/);
}

test("an agent asks, the student accepts, and the agent applies for them", async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  const studentEmail = uniqueEmail("represented");
  const agentEmail = uniqueEmail("agent");

  await register(page, /I am the student/i, "Sara", studentEmail);
  await signOut(page);

  // Before anyone accepts, the agent has nobody to apply for.
  await register(page, /counsellor or agency/i, "Omar", agentEmail);
  await openFirstSchool(page);
  await expect(
    page.getByText("ask them to let you represent them"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /start application/i }),
  ).toHaveCount(0);

  // The agent asks. The answer does not say whether the account exists.
  await page.goto("/dashboard");
  await page.getByLabel("The student's email address").fill(studentEmail);
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("status")).toContainText(
    "they will see your request",
  );
  // Nothing is listed until the student accepts: a pending row would tell
  // the sender that the email belongs to a student.
  await expect(page.getByText("No links yet.")).toBeVisible();
  await signOut(page);

  // The student accepts.
  await signIn(page, studentEmail);
  await expect(page.getByText("wants to represent you")).toBeVisible();
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByText("Linked").first()).toBeVisible();
  await signOut(page);

  // The agent applies for the student, who is the only choice.
  await signIn(page, agentEmail);
  await openFirstSchool(page);
  await expect(page.getByLabel("Applying for")).toHaveValue(/[0-9a-f-]{36}/);
  await expect(
    page.getByLabel("Applying for").getByRole("option", { name: "Myself" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /start application/i }).click();
  await page.waitForURL(/\/applications\/[0-9a-f-]+/);

  await page.goto("/dashboard");
  await expect(page.getByText("For Sara Agency")).toBeVisible();

  // The same dashboard in Arabic.
  await context.addCookies([
    { name: "bk_locale", value: "ar", url: page.url() },
  ]);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "الطلاب اللي تمثّلهم" }),
  ).toBeVisible();
});
