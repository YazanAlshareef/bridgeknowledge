import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import {
  base32Decode,
  hotp,
  totpStepAt,
} from "../../src/server/auth/admin-2fa";

import { caller, newPage } from "./a11y-helpers";
import { promote, promoteAndSignInAsAdmin } from "./admin-helpers";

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
  const enrolmentCode = promote(email);

  // Anonymous at an admin page: sent to the administrator door, not the public one.
  await page.goto("/admin/claims");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fclaims/);
  // Arriving does not drop the cursor into the form (R7).
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(
    "BODY",
  );

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();

  // A password alone does not get an authenticator: the enrolment code first.
  await expect(
    page.getByRole("heading", { name: "Enter your enrolment code" }),
  ).toBeVisible();
  await page.getByLabel("Enrolment code").fill("aaaaa-aaaaa-aaaaa-aaaaa");
  await page.getByRole("button", { name: "Continue" }).click();
  // The refusal sits beside the field, names it, and focus is on the field (R5).
  const refusal = page.getByRole("alert").filter({ hasText: "enrolment code" });
  await expect(refusal).toBeVisible();
  const refusalId = await refusal.getAttribute("id");
  await expect(page.getByLabel("Enrolment code")).toBeFocused();
  await expect(page.getByLabel("Enrolment code")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByLabel("Enrolment code")).toHaveAttribute(
    "aria-describedby",
    new RegExp(refusalId!),
  );
  const near = await page.evaluate(
    ([a, b]) => {
      const field = document.getElementById(a!)!.getBoundingClientRect();
      const box = document.getElementById(b!)!.getBoundingClientRect();
      return Math.abs(box.top - field.bottom);
    },
    ["admin-enrolment-code", refusalId] as const,
  );
  expect(near, "the alert is next to the field").toBeLessThan(200);

  await page.getByLabel("Enrolment code").fill(enrolmentCode);
  await page.getByRole("button", { name: "Continue" }).click();

  // First time: set up the authenticator before any session exists.
  await expect(
    page.getByRole("heading", { name: "Set up your authenticator" }),
  ).toBeFocused();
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

  // Back at the password step, with a note that says to wait for a new code.
  await expect(
    page.getByText(/Wait for the app to show a new code/),
  ).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Enter your code" }),
  ).toBeVisible();

  // The code that just confirmed setup is a replay: said so, not "not valid" (R2).
  const codeField = page.getByLabel("Authenticator code or recovery code");
  await codeField.fill(hotp(secret, totpStepAt(Date.now())));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "just used" }),
  ).toBeVisible();
  await expect(codeField).toBeFocused();
  await expect(codeField).toHaveAttribute("aria-invalid", "true");

  // A wrong code is refused in words.
  await codeField.fill("000000");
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
  promote(email);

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

test("the setup key wraps between groups of four, never inside one, at 320px in English and Arabic", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  for (const locale of ["en", "ar"] as const) {
    const page = await newPage(browser, VIEWPORTS[0]);
    await setLocale(page, locale);
    const call = caller(page);
    const email = `e2e-adminkey-${locale}-${stamp()}@example.test`;
    await call("POST", "/api/v1/auth/register", {
      email,
      password: PASSWORD,
      role: "student",
      firstName: "Key",
      lastName: "Wrap",
      acceptTerms: true,
    });
    await call("POST", "/api/v1/auth/logout");
    const code = promote(email);
    await page.goto("/admin/login");
    const copyEn = locale === "en";
    await page.getByLabel(copyEn ? "Email" : "البريد الإلكتروني").fill(email);
    await page.getByLabel(copyEn ? "Password" : "كلمة المرور").fill(PASSWORD);
    await page
      .getByRole("button", { name: copyEn ? "Continue" : "تابع" })
      .click();
    await page.getByLabel(copyEn ? "Enrolment code" : "رمز التسجيل").fill(code);
    await page
      .getByRole("button", { name: copyEn ? "Continue" : "تابع" })
      .click();
    await page.getByTestId("admin-enrol-key").waitFor();
    const lines = await page.evaluate(() =>
      [
        ...document.querySelectorAll('[data-testid="admin-enrol-key"] span'),
      ].map((group) => group.getClientRects().length),
    );
    expect(lines.length).toBe(8);
    expect(
      lines.every((n) => n === 1),
      `${locale}: a group was split`,
    ).toBe(true);
    await noSidewaysScroll(page);
    await axeClean(page);
    await page.context().close();
  }
});

test("a locked password step says how long to wait", async ({ browser }) => {
  const page = await newPage(browser, VIEWPORTS[1]);
  const call = caller(page);
  const email = `e2e-adminlock-${stamp()}@example.test`;
  await call("POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Lock",
    lastName: "Out",
    acceptTerms: true,
  });
  await call("POST", "/api/v1/auth/logout");
  promote(email);
  for (let i = 0; i < 5; i++) {
    await call("POST", "/api/v1/admin-auth/login", {
      email,
      password: "not the password",
    });
  }
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "15 minutes" }),
  ).toBeVisible();
  await expect(page.getByLabel("Password")).toBeFocused();
  await page.context().close();
});

test("the password never carries over into the code field, nor the code into the password field", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const page = await newPage(browser, VIEWPORTS[2]);
  const call = caller(page);
  const email = `e2e-admincarry-${stamp()}@example.test`;
  await call("POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Carry",
    lastName: "Over",
    acceptTerms: true,
  });
  await call("POST", "/api/v1/auth/logout");
  // An administrator who already has an authenticator, so the next step is the code.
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

  const code = page.getByLabel("Authenticator code or recovery code");
  await expect(code).toBeVisible();
  // Not pre-filled with the password, in clear text or at all.
  await expect(code).toHaveValue("");
  expect(await code.getAttribute("value")).not.toBe(PASSWORD);
  expect(await page.locator("#admin-code").inputValue()).not.toContain(
    PASSWORD,
  );

  // Typed into the code field, then "Start again": the password field is empty
  // (and the code does not sit in it), but the email is kept.
  await code.fill(recoveryCodes[0]!);
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(page.getByLabel("Password")).toHaveValue("");
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await expect(page.getByLabel("Password")).toHaveAttribute("type", "password");
  await page.context().close();
});

/** Register a student and promote them, ready for the enrolment-code screen. */
async function promotedAccount(page: Page, label: string) {
  const call = caller(page);
  const email = `e2e-adminfix-${label}-${stamp()}@example.test`;
  const registered = await call("POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Fix",
    lastName: "Review",
    acceptTerms: true,
  });
  expect(registered.status).toBe(201);
  await call("POST", "/api/v1/auth/logout");
  return { email, code: promote(email) };
}

const WORDS = {
  en: {
    email: "Email",
    password: "Password",
    next: "Continue",
    startAgain: "Start again",
    setupLink: "Open the setup page",
    heading: "Enter your enrolment code",
  },
  ar: {
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    next: "تابع",
    startAgain: "ابدأ من جديد",
    setupLink: "افتح صفحة الإعداد",
    heading: "اكتب رمز التسجيل",
  },
} as const;

for (const locale of ["en", "ar"] as const) {
  for (const scheme of ["light", "dark"] as const) {
    test(`the changed administrator screens, ${locale}, ${scheme}: one narrow column, axe clean at 320, 390 and 1440, no sideways scroll`, async ({
      browser,
    }) => {
      test.setTimeout(120_000);
      const words = WORDS[locale];
      const page = await newPage(browser, VIEWPORTS[2]);
      await page.emulateMedia({ colorScheme: scheme });
      await setLocale(page, locale);
      const { email } = await promotedAccount(page, `${locale}-${scheme}`);
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);

        // The sign-in itself: a column as narrow as the public sign-in's.
        await page.goto("/admin/login");
        const field = page.getByLabel(words.email);
        await expect(field).toBeVisible();
        const width = (await field.boundingBox())!.width;
        expect(width, "input width").toBeLessThanOrEqual(36 * 16);
        await noSidewaysScroll(page);
        await axeClean(page);

        // The post-setup notice.
        await page.goto("/admin/login?setup=1");
        await expect(page.getByRole("status").first()).toBeVisible();
        await noSidewaysScroll(page);
        await axeClean(page);

        // The enrolment-code screen: the pointer back to the setup page, and
        // a Start again that keeps the email and clears the password.
        await page.goto("/admin/login");
        await page.getByLabel(words.email).fill(email);
        await page.getByLabel(words.password).fill(PASSWORD);
        await page.getByRole("button", { name: words.next }).click();
        await expect(
          page.getByRole("heading", { name: words.heading }),
        ).toBeVisible();
        const pointer = page.getByRole("link", { name: words.setupLink });
        await expect(pointer).toHaveAttribute("href", "/admin/bootstrap");
        await noSidewaysScroll(page);
        await axeClean(page);
        await page.getByRole("button", { name: words.startAgain }).click();
        await expect(page.getByLabel(words.email)).toHaveValue(email);
        await expect(page.getByLabel(words.password)).toHaveValue("");
      }
      await page.context().close();
    });
  }
}

test("arriving after setup puts focus on the notice, so it is read out", async ({
  browser,
}) => {
  const page = await newPage(browser, VIEWPORTS[1]);
  await page.goto("/admin/login?setup=1");
  const notice = page.getByRole("status").filter({ hasText: "new code" });
  await expect(notice).toBeFocused();
  await page.context().close();
});

test("a wrong code is selected on error, so typing a recovery code replaces it", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const page = await newPage(browser, VIEWPORTS[2]);
  const call = caller(page);
  const email = `e2e-adminselect-${stamp()}@example.test`;
  await call("POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Select",
    lastName: "Text",
    acceptTerms: true,
  });
  await call("POST", "/api/v1/auth/logout");
  await promoteAndSignInAsAdmin(call, email, PASSWORD);
  await call("POST", "/api/v1/auth/logout");

  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  const code = page.getByLabel("Authenticator code or recovery code");
  await code.fill("000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "not valid" }),
  ).toBeVisible();
  await expect(code).toBeFocused();
  const selected = await code.evaluate((el: HTMLInputElement) => ({
    start: el.selectionStart,
    end: el.selectionEnd,
    length: el.value.length,
  }));
  expect(selected).toEqual({ start: 0, end: 6, length: 6 });
  await page.context().close();
});
