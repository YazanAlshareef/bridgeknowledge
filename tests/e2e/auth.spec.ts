import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * /login and /register (W7a): the form card and the quiet ink panel, the
 * field-level errors, and the role cards. The sign-in and sign-up flows
 * themselves are driven by every other spec; this is about the new surface.
 */

const PHONE = { width: 390, height: 844 };
const SMALL_PHONE = { width: 320, height: 640 };
const DESKTOP = { width: 1440, height: 900 };
const PASSWORD = "a long enough password";

const uniqueEmail = (label: string) =>
  `e2e-auth-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;

async function open(
  browser: Browser,
  baseURL: string | undefined,
  path: string,
  options: { width: number; height: number; locale: "en" | "ar" },
): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
  });
  await context.addCookies([
    { name: "bk_locale", value: options.locale, url: baseURL! },
  ]);
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

const overflowOf = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

/** The field's described-by text, read the way a screen reader would. */
async function description(page: Page, label: string): Promise<string> {
  const field = page.getByLabel(label, { exact: true });
  return field.evaluate((el) =>
    (el.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ")
      .trim(),
  );
}

test.describe("the page frame", () => {
  for (const path of ["/login", "/register"]) {
    for (const locale of ["en", "ar"] as const) {
      test(`${path} (${locale}): form and ink panel side by side on a desktop`, async ({
        browser,
        baseURL,
      }) => {
        const page = await open(browser, baseURL, path, {
          ...DESKTOP,
          locale,
        });
        const form = page.locator("main form");
        const panel = page.locator("main aside");
        await expect(form).toBeVisible();
        await expect(panel).toBeVisible();
        await expect(panel.getByRole("listitem")).toHaveCount(3);
        await expect(
          panel.getByRole("link", {
            name:
              locale === "ar"
                ? "كيف تشتغل بريدج نولدج"
                : "How Bridge Knowledge works",
          }),
          // The link stays in the page's language (D-0057).
        ).toHaveAttribute(
          "href",
          locale === "ar" ? "/ar/how-it-works" : "/how-it-works",
        );

        const f = (await form.boundingBox())!;
        const p = (await panel.boundingBox())!;
        // Two columns: the panel is level with the form, on its far side.
        expect(p.y).toBeLessThan(f.y + f.height);
        if (locale === "ar") expect(p.x + p.width).toBeLessThanOrEqual(f.x);
        else expect(p.x).toBeGreaterThanOrEqual(f.x + f.width);
        expect(await overflowOf(page)).toBeLessThanOrEqual(0);
        await page.context().close();
      });

      for (const size of [PHONE, SMALL_PHONE]) {
        test(`${path} (${locale}): one column at ${size.width}px, no sideways scroll`, async ({
          browser,
          baseURL,
        }) => {
          const page = await open(browser, baseURL, path, { ...size, locale });
          const form = (await page.locator("main form").boundingBox())!;
          const panel = (await page.locator("main aside").boundingBox())!;
          expect(panel.y).toBeGreaterThanOrEqual(form.y + form.height);
          expect(await overflowOf(page)).toBeLessThanOrEqual(0);
          await page.context().close();
        });
      }
    }
  }

  test("the panel makes no claim of verification, visas or numbers", async ({
    page,
  }) => {
    for (const path of ["/login", "/register"]) {
      await page.goto(path);
      const text = await page.locator("main aside").innerText();
      expect(text).not.toMatch(
        /verified|guarantee|official|approved|trusted by|\d+\+|\d+%/i,
      );
    }
  });
});

test.describe("sign-up errors, field by field", () => {
  test("an empty form says what is missing beside each field and focuses the first", async ({
    page,
  }) => {
    await page.goto("/register");
    let requests = 0;
    page.on("request", (request) => {
      if (request.url().includes("/api/v1/auth/")) requests++;
    });
    await page.getByRole("button", { name: "Create account" }).click();

    for (const [label, message] of [
      ["First name", "Enter your first name."],
      ["Last name", "Enter your last name."],
      ["Email", "Enter your email address."],
      ["Password", "Enter your password."],
    ] as const) {
      const field = page.getByLabel(label, { exact: true });
      await expect(field).toHaveAttribute("aria-invalid", "true");
      expect(await description(page, label)).toContain(message);
    }
    // Focus goes to the error summary (D-0058), whose first link is the first field.
    await expect(page.locator("[data-error-summary]")).toBeFocused();
    await page.getByRole("link", { name: "Enter your first name." }).click();
    await expect(page.getByLabel("First name")).toBeFocused();
    // Caught before the network: nothing was sent.
    expect(requests).toBe(0);
  });

  test("a short password and a malformed email are named, then fixed and sent", async ({
    page,
  }) => {
    await page.goto("/register");
    await page.getByLabel("First name").fill("Field");
    await page.getByLabel("Last name").fill("Errors");
    await page.getByLabel("Email", { exact: true }).fill("not-an-email");
    await page.getByLabel("Password").fill("short");
    await page.getByRole("button", { name: "Create account" }).click();

    expect(await description(page, "Email")).toContain(
      "Enter an email address like name@example.com.",
    );
    expect(await description(page, "Password")).toContain(
      "Use at least 10 characters.",
    );
    // The password rule is also there before anything goes wrong.
    expect(await description(page, "Password")).toContain(
      "At least 10 characters",
    );
    await expect(page.locator("[data-error-summary]")).toBeFocused();

    await page.getByLabel("Email", { exact: true }).fill(uniqueEmail("fixed"));
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test("a duplicate email is an alert and is also marked on the email field", async ({
    page,
  }) => {
    const email = uniqueEmail("dup");
    await page.request.post("/api/v1/auth/register", {
      data: {
        email,
        password: PASSWORD,
        role: "student",
        firstName: "First",
        lastName: "Copy",
      },
    });
    // The registration above signed this context in: sign out to see the form.
    await page.request.post("/api/v1/auth/logout");

    await page.goto("/register");
    await page.getByLabel("First name").fill("Second");
    await page.getByLabel("Last name").fill("Copy");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(
      page.getByRole("alert").filter({ hasText: /already exists/i }),
    ).toBeVisible();
    await expect(page.getByLabel("Email", { exact: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(await description(page, "Email")).toContain(
      "An account with that email already exists.",
    );
    await expect(page.locator("[data-error-summary]")).toBeFocused();
  });

  test("the same errors, in Arabic", async ({ browser, baseURL }) => {
    const page = await open(browser, baseURL, "/register", {
      ...PHONE,
      locale: "ar",
    });
    // An address reads left to right even on an Arabic page.
    await expect(page.getByLabel("البريد الإلكتروني")).toHaveAttribute(
      "dir",
      "ltr",
    );
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "أنشئ الحساب" }).click();
    await expect(page.locator("[data-error-summary]")).toBeFocused();
    await page.getByRole("link", { name: "اكتب اسمك الأول." }).click();
    await expect(page.getByLabel("الاسم الأول")).toBeFocused();
    expect(await description(page, "الاسم الأول")).toContain(
      "اكتب اسمك الأول.",
    );
    expect(await description(page, "كلمة المرور")).toContain(
      "اكتب كلمة المرور.",
    );
    expect(await overflowOf(page)).toBeLessThanOrEqual(0);
    await page.context().close();
  });
});

test.describe("roles", () => {
  test("each role is a card; the whole card selects it and the first is chosen", async ({
    page,
  }) => {
    await page.goto("/register");
    const group = page.getByRole("group", { name: "Who is signing up?" });
    const radios = group.getByRole("radio");
    // Three cards: agency sign-up is closed (D-0052), so no fourth one.
    await expect(radios).toHaveCount(3);
    await expect(radios.locator("xpath=self::*[@value='agent']")).toHaveCount(
      0,
    );
    await expect(group.getByText(/counsellor or agency/i)).toHaveCount(0);
    await expect(group.getByLabel("I am the student")).toBeChecked();

    // Pressing the card's words, not the small dot, chooses it.
    await group.getByText("I am a parent or guardian").click();
    await expect(group.getByLabel("I am a parent or guardian")).toBeChecked();
    await expect(group.getByLabel("I am the student")).not.toBeChecked();

    // The arrow keys move through the group, as for any radio set.
    await group.getByLabel("I am a parent or guardian").focus();
    await page.keyboard.press("ArrowDown");
    await expect(group.getByLabel("I represent a school")).toBeChecked();
  });

  for (const locale of ["en", "ar"] as const) {
    for (const width of [320, 390, 700, 1440]) {
      test(`the three role cards stand in one column, none left over (${locale}, ${width}px)`, async ({
        browser,
        baseURL,
      }) => {
        const page = await open(browser, baseURL, "/register", {
          width,
          height: 900,
          locale,
        });
        const boxes = await page
          .locator("fieldset label")
          .evaluateAll((labels) =>
            labels
              .filter((label) => label.querySelector('input[type="radio"]'))
              .map((label) => {
                const box = label.getBoundingClientRect();
                return { x: Math.round(box.x), width: Math.round(box.width) };
              }),
          );
        expect(boxes).toHaveLength(3);
        // One column: same left edge and same width, so the third is not orphaned.
        expect(new Set(boxes.map((b) => b.x)).size).toBe(1);
        expect(new Set(boxes.map((b) => b.width)).size).toBe(1);
        expect(await overflowOf(page)).toBeLessThanOrEqual(0);
        await page.context().close();
      });
    }
  }

  test("a school registrant must choose a school, and is told where", async ({
    page,
  }) => {
    await page.goto("/register");
    await page.getByLabel("I represent a school").check();
    const search = page.getByRole("searchbox", {
      name: /which school are you representing/i,
    });
    await expect(search).toBeVisible();
    await page.getByLabel("First name").fill("Admissions");
    await page.getByLabel("Last name").fill("Team");
    await page.getByLabel("Email", { exact: true }).fill(uniqueEmail("school"));
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(search).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("[data-error-summary]")).toBeFocused();
    await page
      .getByRole("link", { name: "Choose the school you represent." })
      .click();
    await expect(search).toBeFocused();
    expect(
      await search.evaluate((el) =>
        (el.getAttribute("aria-describedby") ?? "")
          .split(" ")
          .map((id) => document.getElementById(id)?.textContent ?? "")
          .join(" "),
      ),
    ).toContain("Choose the school you represent.");
  });
});

test.describe("sign in", () => {
  test("a wrong password is one alert, not a field error", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("nobody@example.test");
    await page.getByLabel("Password").fill("not the password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /incorrect/i }),
    ).toBeVisible();
    await expect(page.getByLabel("Email")).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  test("an empty form is told, in place, what to type", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("[data-error-summary]")).toBeFocused();
    expect(await description(page, "Email")).toContain(
      "Enter your email address.",
    );
    expect(await description(page, "Password")).toContain(
      "Enter your password.",
    );
  });

  test("fields carry the autocomplete a password manager needs", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByLabel("Email")).toHaveAttribute(
      "autocomplete",
      "username",
    );
    await expect(page.getByLabel("Password")).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
    await page.goto("/register");
    await expect(page.getByLabel("Password")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
    await expect(page.getByLabel("First name")).toHaveAttribute(
      "autocomplete",
      "given-name",
    );
  });

  test("returns to where the visitor was going, and never to another site", async ({
    page,
  }) => {
    const email = uniqueEmail("return");
    await page.request.post("/api/v1/auth/register", {
      data: {
        email,
        password: PASSWORD,
        role: "student",
        firstName: "Return",
        lastName: "Path",
      },
    });
    await page.request.post("/api/v1/auth/logout");

    await page.goto("/login?next=//example.org/phish");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/dashboard/);
    expect(page.url()).not.toContain("example.org");
  });
});
