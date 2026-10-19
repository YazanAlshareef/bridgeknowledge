import { expect, test } from "@playwright/test";

import {
  base32Decode,
  hotp,
  totpStepAt,
} from "../../src/server/auth/admin-2fa";

import { caller, newPage } from "./a11y-helpers";

/**
 * Creating the first administrator from the site (D-0052).
 *
 * Runs only when asked to, because it needs what the shared end-to-end
 * database never has: no administrator at all, and a server started with a
 * setup token. By hand:
 *
 *   ADMIN_2FA_KEY=<32 bytes base64> ADMIN_BOOTSTRAP_TOKEN=<32+ characters> \
 *     SITE_ACCESS_GATE=off pnpm start --port 3108
 *   E2E_BOOTSTRAP_TOKEN=<the same token> pnpm test:e2e admin-bootstrap
 *
 * The integration tests cover the rules (one winner under a race, 404 once an
 * administrator exists, fails closed without the key); this is the page.
 */

const PASSWORD = "a long enough password";
const TOKEN = process.env.E2E_BOOTSTRAP_TOKEN ?? "";

test.skip(
  TOKEN === "",
  "needs a server with ADMIN_BOOTSTRAP_TOKEN set and no administrators",
);

test("a registered account becomes the first administrator, then sets up and signs in", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const page = await newPage(browser, { width: 390, height: 844 });
  const call = caller(page);
  const email = `e2e-bootstrap-${Date.now()}@example.test`;
  const registered = await call("POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "First",
    lastName: "Admin",
    acceptTerms: true,
  });
  expect(registered.status).toBe(201);

  await page.goto("/admin/bootstrap");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Create the first administrator",
    }),
  ).toBeVisible();

  // A wrong token is refused in one sentence, and promotes no one.
  await page.getByLabel("Email of your account").fill(email);
  await page.getByLabel("Password of that account").fill(PASSWORD);
  await page.getByLabel("Setup token").fill("x".repeat(40));
  await page.getByRole("button", { name: "Create administrator" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "setup token is incorrect" }),
  ).toBeVisible();
  // Focus is on the field, which is marked wrong and names the alert (R5).
  await expect(page.getByLabel("Setup token")).toBeFocused();
  await expect(page.getByLabel("Setup token")).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  await page.getByLabel("Setup token").fill(TOKEN);
  await page.getByRole("button", { name: "Create administrator" }).click();
  // The setup token was the proof: no enrolment code, straight to the key,
  // with the heading focused and the "now an administrator" line announced.
  await expect(
    page.getByRole("heading", { name: "Set up your authenticator" }),
  ).toBeFocused();
  await expect(
    page.getByRole("status").filter({ hasText: "now an administrator" }),
  ).toBeVisible();

  const firstKey = (
    await page.getByTestId("admin-enrol-key").innerText()
  ).replace(/\s+/g, "");

  // The page is reloaded before the code was confirmed (or the authenticator
  // took longer than the 5-minute challenge): the setup page still works with
  // the same token and password, shows the SAME key, and no database command
  // is needed.
  await page.reload();
  const again = await page.goto("/admin/bootstrap");
  expect(again?.status()).toBe(200);
  await page.getByLabel("Email of your account").fill(email);
  await page.getByLabel("Password of that account").fill(PASSWORD);
  await page.getByLabel("Setup token").fill(TOKEN);
  await page.getByRole("button", { name: "Create administrator" }).click();
  await expect(
    page.getByRole("heading", { name: "Set up your authenticator" }),
  ).toBeFocused();
  const key = (await page.getByTestId("admin-enrol-key").innerText()).replace(
    /\s+/g,
    "",
  );
  expect(key).toBe(firstKey);
  await page
    .getByLabel("Code from the app")
    .fill(hotp(base32Decode(key)!, totpStepAt(Date.now())));
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(
    page.getByRole("heading", { name: "Save your recovery codes" }),
  ).toBeFocused();
  await page.getByLabel("I have saved my recovery codes").check();
  await page.getByRole("button", { name: "Go to sign-in" }).click();
  await page.waitForURL(/\/admin\/login\?setup=1$/);
  await expect(
    page.getByText(/Wait for the app to show a new code/),
  ).toBeVisible();

  // The account is an administrator but has no session yet.
  const response = await page.goto("/admin/claims");
  expect(response?.url()).toContain("/admin/login");

  // And the setup page is gone, for good.
  const gone = await page.goto("/admin/bootstrap");
  expect(gone?.status()).toBe(404);
  await page.context().close();
});
