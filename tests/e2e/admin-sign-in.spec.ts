import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import {
  base32Decode,
  hotp,
  totpStepAt,
} from "../../src/server/auth/admin-2fa";

import { caller, newPage } from "./a11y-helpers";
import { promoteAndSignInAsAdmin } from "./admin-helpers";

/**
 * The administrator's own sign-in (D-0052): a page of its own, a second step
 * every time, and nothing for an administrator at the public form. Checked in
 * English and Arabic, at 320, 390 and 1440 px, with axe.
 */

const PASSWORD = "a long enough password";
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const VIEWPORTS = [
  { width: 320, height: 700 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];

async function setLocale(page: Page, locale: "en" | "ar") {
  await page
    .context()
    .addCookies([{ name: "bk_locale", value: locale, url: page.url() }]);
}

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow, "horizontal scroll").toBeLessThanOrEqual(0);
}

async function axeClean(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual(
    [],
  );
}

for (const locale of ["en", "ar"] as const) {
  for (const viewport of VIEWPORTS) {
    test(`/admin/login, ${locale}, ${viewport.width}px: right way round, no sideways scroll, axe clean`, async ({
      browser,
    }) => {
      const page = await newPage(browser, viewport);
      await setLocale(page, locale);
      await page.goto("/admin/login");

      await expect(page.locator("html")).toHaveAttribute(
        "dir",
        locale === "ar" ? "rtl" : "ltr",
      );
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        locale === "en" ? "Administrator sign-in" : "دخول المشرفين",
      );
      await expect(
        page.getByLabel(locale === "en" ? "Email" : "البريد الإلكتروني"),
      ).toBeVisible();
      await expect(
        page.getByLabel(locale === "en" ? "Password" : "كلمة المرور"),
      ).toBeVisible();
      // Not indexable.
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        /noindex/,
      );
      await noSidewaysScroll(page);
      await axeClean(page);

      // The first Tab stop inside the form shows a focus ring.
      await page
        .getByLabel(locale === "en" ? "Email" : "البريد الإلكتروني")
        .focus();
      const outline = await page.evaluate(
        () => getComputedStyle(document.activeElement!).outlineStyle,
      );
      expect(outline).not.toBe("none");
      await page.context().close();
    });
  }
}

test("an administrator sets up an authenticator, saves the codes, and signs in with the app", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const page = await newPage(browser, VIEWPORTS[2]);
  const call = caller(page);
  const email = `e2e-adminui-${stamp()}@example.test`;
  const registered = await call("POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Admin",
    lastName: "Ui",
    acceptTerms: true,
  });
  expect(registered.status).toBe(201);
  await call("POST", "/api/v1/auth/logout");
  execFileSync("pnpm", ["admin:promote", email], { stdio: "pipe" });

  // Anonymous at an admin page: sent to the administrator door, not the public one.
  await page.goto("/admin/claims");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fclaims/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();

  // First time: set up the authenticator before any session exists.
  await expect(
    page.getByRole("heading", { name: "Set up your authenticator" }),
  ).toBeVisible();
  const key = (await page.getByTestId("admin-enrol-key").innerText()).replace(
    /\s+/g,
    "",
  );
  expect(key).toMatch(/^[A-Z2-7]{32}$/);
  const secret = base32Decode(key)!;
  const sessionBefore = (await page.context().cookies()).find(
    (cookie) => cookie.name === "bk_session",
  );
  expect(sessionBefore, "no session before the second step").toBeUndefined();

  await page
    .getByLabel("Code from the app")
    .fill(hotp(secret, totpStepAt(Date.now())));
  await page.getByRole("button", { name: "Confirm" }).click();

  await expect(
    page.getByRole("heading", { name: "Save your recovery codes" }),
  ).toBeFocused();
  const codes = await page
    .getByRole("list", { name: "Your 10 recovery codes" })
    .getByRole("listitem")
    .allInnerTexts();
  expect(codes).toHaveLength(10);
  const done = page.getByRole("button", { name: "Go to sign-in" });
  await expect(done).toBeDisabled();
  await page.getByLabel("I have saved my recovery codes").check();
  await done.click();

  // Back at the password step, with a note. The code of the step just used
  // cannot be used again, so the next one is typed: still inside the window.
  await expect(page.getByText(/Authenticator set up/)).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Enter your code" }),
  ).toBeVisible();

  // A wrong code is refused in words.
  await page.getByLabel("Authenticator code or recovery code").fill("000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "not valid" }),
  ).toBeVisible();

  await page
    .getByLabel("Authenticator code or recovery code")
    .fill(hotp(secret, totpStepAt(Date.now()) + 1));
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin\/claims$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // The cookie ends within 8 hours.
  const session = (await page.context().cookies()).find(
    (cookie) => cookie.name === "bk_session",
  );
  expect(session?.httpOnly).toBe(true);
  const hours = (session!.expires - Date.now() / 1000) / 3600;
  expect(hours).toBeGreaterThan(7);
  expect(hours).toBeLessThanOrEqual(8.01);

  // A recovery code works once, from a fresh browser.
  const again = await newPage(browser);
  const callAgain = caller(again);
  const attempt = async (code: string) => {
    const step = await callAgain("POST", "/api/v1/admin-auth/login", {
      email,
      password: PASSWORD,
    });
    return callAgain("POST", "/api/v1/admin-auth/verify", {
      challengeToken: step.body.data.challengeToken,
      code,
    });
  };
  expect((await attempt(codes[0]!)).status).toBe(200);
  expect((await attempt(codes[0]!)).status).toBe(401);
  await again.context().close();
  await page.context().close();
});

test("the public sign-in treats an administrator like a wrong password, and points at the admin page in plain copy", async ({
  browser,
}) => {
  const page = await newPage(browser);
  const call = caller(page);
  const email = `e2e-adminpub-${stamp()}@example.test`;
  await call("POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Admin",
    lastName: "Public",
    acceptTerms: true,
  });
  await call("POST", "/api/v1/auth/logout");
  execFileSync("pnpm", ["admin:promote", email], { stdio: "pipe" });

  await page.goto("/login");
  // The pointer is there for everyone, before anyone types anything.
  await expect(
    page.getByRole("link", { name: "Sign in on the administrator page" }),
  ).toHaveAttribute("href", "/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "incorrect" }),
  ).toBeVisible();

  // No session was made, by the form or by the app's token door.
  const token = await call("POST", "/api/v1/auth/token", {
    email,
    password: PASSWORD,
  });
  expect(token.status).toBe(401);
  expect(JSON.stringify(token.body)).not.toContain("Bearer");
  const me = await call("GET", "/api/v1/auth/me");
  expect(me.body.data.actor.kind).toBe("anonymous");
  await page.context().close();
});

test("a student gets a 404 for an admin page, and an administrator's API says 403", async ({
  browser,
}) => {
  const page = await newPage(browser);
  const call = caller(page);
  const registered = await call("POST", "/api/v1/auth/register", {
    email: `e2e-adminstudent-${stamp()}@example.test`,
    password: PASSWORD,
    role: "student",
    firstName: "Just",
    lastName: "Student",
    acceptTerms: true,
  });
  expect(registered.status).toBe(201);
  const response = await page.goto("/admin/claims");
  expect(response?.status()).toBe(404);
  const api = await call("GET", "/api/v1/admin/school-claims");
  expect(api.status).toBe(403);
  await page.context().close();
});

test("the bootstrap page and API are a plain 404 here", async ({ browser }) => {
  // No setup token is configured on the test server, and administrators
  // exist: either alone makes it a 404 (the integration tests cover the rest).
  const page = await newPage(browser);
  const response = await page.goto("/admin/bootstrap");
  expect(response?.status()).toBe(404);
  const api = await caller(page)("POST", "/api/v1/admin-auth/bootstrap", {
    email: "a@example.test",
    password: "x",
    token: "y",
  });
  expect(api.status).toBe(404);
  await page.context().close();
});

test("an administrator who lost the app signs in with a recovery code", async ({
  browser,
}) => {
  const page = await newPage(browser);
  const call = caller(page);
  const email = `e2e-adminrecover-${stamp()}@example.test`;
  await call("POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Admin",
    lastName: "Recover",
    acceptTerms: true,
  });
  await call("POST", "/api/v1/auth/logout");
  const { recoveryCodes } = await promoteAndSignInAsAdmin(
    call,
    email,
    PASSWORD,
  );
  await call("POST", "/api/v1/auth/logout");

  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await page
    .getByLabel("Authenticator code or recovery code")
    .fill(recoveryCodes[0]!.toUpperCase());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin\/claims$/);
  await page.context().close();
});
