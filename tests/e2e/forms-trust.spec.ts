import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

import { FORM_COPY } from "../../src/components/ui/form-copy";

import { account } from "./ai-helpers";
import { chooseFirstCourse, openSchool } from "./helpers";

/**
 * Forms and trust basics (D-0058): what is required and what is optional, the
 * show-password button, the input hints, and the error summary that takes focus.
 * English and Arabic, at 320, 390 and 1440 px, with axe, and once with
 * JavaScript off.
 */

type Locale = "en" | "ar";
const LOCALES: Locale[] = ["en", "ar"];
const VIEWPORTS = [
  { width: 320, height: 700 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SUMMARY = "[data-error-summary]";
// Not the language switch in the header, which is also a form.
const SUBMIT = "main form button[type=submit]";

async function visit(
  browser: Browser,
  baseURL: string | undefined,
  path: string,
  viewport: { width: number; height: number },
  locale: Locale,
  options: { javaScriptEnabled?: boolean } = {},
): Promise<Page> {
  const context = await browser.newContext({
    viewport,
    bypassCSP: true,
    ...options,
  });
  await context.addCookies([
    { name: "bk_locale", value: locale, url: baseURL! },
  ]);
  const page = await context.newPage();
  await page.goto(path);
  if (options.javaScriptEnabled !== false) {
    await page.waitForLoadState("networkidle");
  }
  return page;
}

async function axeClean(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual(
    [],
  );
}

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow, "horizontal scroll").toBeLessThanOrEqual(0);
}

interface Field {
  /** The control's `name`. */
  name: string;
  required?: boolean;
  /** The label carries the "optional" word. */
  optional?: boolean;
  autocomplete?: string;
  enterkeyhint?: string;
  inputmode?: string;
  type?: string;
}

/** One field's required state, mark and input hints, read from the real DOM. */
async function expectField(page: Page, field: Field, locale: Locale) {
  const control = page.locator(`[name="${field.name}"]`).first();
  await expect(control, field.name).toBeAttached();
  const word = FORM_COPY[locale].optional;
  const label = await control.evaluate(
    (el) => (el as HTMLInputElement).labels?.[0]?.textContent ?? "",
  );
  const isRequired = await control.evaluate(
    (el) => (el as HTMLInputElement).required,
  );
  if (field.optional) {
    expect(label, `${field.name} label`).toContain(`(${word})`);
    expect(isRequired, `${field.name} is not required`).toBe(false);
  } else {
    expect(label, `${field.name} label`).not.toContain(word);
    expect(isRequired, `${field.name} is required`).toBe(true);
  }
  for (const [attribute, expected] of [
    ["autocomplete", field.autocomplete],
    ["enterkeyhint", field.enterkeyhint],
    ["inputmode", field.inputmode],
    ["type", field.type],
  ] as const) {
    if (expected === undefined) continue;
    await expect(control, `${field.name} ${attribute}`).toHaveAttribute(
      attribute,
      expected,
    );
  }
}

const EMAIL_SIGN_IN: Field = {
  name: "email",
  required: true,
  autocomplete: "username",
  enterkeyhint: "next",
  inputmode: "email",
  type: "email",
};
const PASSWORD_SIGN_IN: Field = {
  name: "password",
  required: true,
  autocomplete: "current-password",
  enterkeyhint: "go",
  type: "password",
};

const FORMS: {
  name: string;
  path: string;
  fields: Field[];
}[] = [
  {
    name: "register",
    path: "/register",
    fields: [
      {
        name: "firstName",
        autocomplete: "given-name",
        enterkeyhint: "next",
      },
      {
        name: "lastName",
        autocomplete: "family-name",
        enterkeyhint: "next",
      },
      {
        name: "email",
        autocomplete: "email",
        enterkeyhint: "next",
        inputmode: "email",
        type: "email",
      },
      {
        name: "password",
        autocomplete: "new-password",
        enterkeyhint: "go",
        type: "password",
      },
      { name: "acceptTerms" },
      { name: "role" },
    ],
  },
  {
    name: "sign-in",
    path: "/login",
    fields: [EMAIL_SIGN_IN, PASSWORD_SIGN_IN],
  },
  {
    name: "administrator sign-in",
    path: "/admin/login",
    fields: [EMAIL_SIGN_IN, PASSWORD_SIGN_IN],
  },
  {
    name: "advisor",
    path: "/advisor",
    fields: [
      { name: "country", autocomplete: "off" },
      { name: "courseType", optional: true, autocomplete: "off" },
      { name: "level", optional: true, autocomplete: "off" },
      {
        name: "budget",
        optional: true,
        autocomplete: "off",
        enterkeyhint: "next",
        inputmode: "numeric",
      },
      { name: "currency", optional: true, autocomplete: "off" },
      {
        name: "weeks",
        optional: true,
        autocomplete: "off",
        enterkeyhint: "next",
        inputmode: "numeric",
        type: "number",
      },
      {
        name: "age",
        optional: true,
        autocomplete: "off",
        enterkeyhint: "next",
        inputmode: "numeric",
        type: "number",
      },
      {
        name: "start",
        optional: true,
        autocomplete: "off",
        enterkeyhint: "next",
        type: "month",
      },
      { name: "goals", optional: true },
    ],
  },
  { name: "visa", path: "/visa", fields: [{ name: "question" }] },
];

// The two registration fields that are required by nature carry no `required`
// flag in the table above: every field is required unless it says `optional`.
for (const form of FORMS) {
  for (const field of form.fields) field.required ??= !field.optional;
}

test.describe("every form says what is required and states its input hints", () => {
  for (const locale of LOCALES) {
    for (const viewport of VIEWPORTS) {
      for (const form of FORMS) {
        test(`${form.name}, ${locale}, ${viewport.width}px`, async ({
          browser,
          baseURL,
        }) => {
          const page = await visit(
            browser,
            baseURL,
            form.path,
            viewport,
            locale,
          );
          await expect(
            page.getByText(FORM_COPY[locale].note),
            "the line that opens the form",
          ).toBeVisible();
          for (const field of form.fields) {
            await expectField(page, field, locale);
          }
          await noSidewaysScroll(page);
          await axeClean(page);
          await page.context().close();
        });
      }
    }
  }

  test("a school representative's search box is required and says search", async ({
    page,
  }) => {
    await page.goto("/register");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("I represent a school").check();
    const search = page.getByRole("searchbox", {
      name: /which school are you representing/i,
    });
    await expect(search).toHaveAttribute("autocomplete", "off");
    await expect(search).toHaveAttribute("enterkeyhint", "search");
    await expect(search).toHaveJSProperty("required", true);
  });
});

test.describe("signed-in forms", () => {
  for (const locale of LOCALES) {
    test(`complaint and support, ${locale}: required, marked, summary takes focus`, async ({
      browser,
      baseURL,
    }) => {
      const student = await account(browser, baseURL, {
        admin: false,
        width: 390,
        height: 844,
        locale,
      });
      const copy = FORM_COPY[locale];
      for (const [path, name, id] of [
        ["/complaints", "message", "complaint-message"],
        ["/support", "question", "support-question"],
      ] as const) {
        await student.page.goto(path);
        await student.page.waitForLoadState("networkidle");
        await expect(student.page.getByText(copy.note)).toBeVisible();
        await expectField(student.page, { name, required: true }, locale);
        await student.page.locator(SUBMIT).click();
        const summary = student.page.locator(SUMMARY);
        await expect(summary).toBeFocused();
        await expect(summary).toHaveAttribute("role", "alert");
        await expect(summary).toContainText(copy.summaryTitle);
        const field = student.page.locator(`#${id}`);
        await expect(field).toHaveAttribute("aria-invalid", "true");
        // The link goes to the field.
        await summary.getByRole("link").click();
        await expect(field).toBeFocused();
        await axeClean(student.page);
      }
      await student.context.close();
    });
  }
});

/** The page and the password field's label for the three sign-in screens. */
const PASSWORD_PAGES = [
  { path: "/register", label: { en: "Password", ar: "كلمة المرور" } },
  { path: "/login", label: { en: "Password", ar: "كلمة المرور" } },
  { path: "/admin/login", label: { en: "Password", ar: "كلمة المرور" } },
];

test.describe("show password", () => {
  for (const locale of LOCALES) {
    for (const viewport of VIEWPORTS) {
      for (const target of PASSWORD_PAGES) {
        test(`${target.path}, ${locale}, ${viewport.width}px: by mouse and keyboard, pressed, no shift`, async ({
          browser,
          baseURL,
        }) => {
          const page = await visit(
            browser,
            baseURL,
            target.path,
            viewport,
            locale,
          );
          const field = page.locator('input[name="password"]');
          const toggle = page.getByRole("button", {
            name: `${FORM_COPY[locale].show} ${target.label[locale]}`,
            exact: true,
          });
          await expect(toggle).toBeVisible();
          await field.fill("correct horse battery");

          // Hidden by default, and the button says so.
          await expect(field).toHaveAttribute("type", "password");
          await expect(toggle).toHaveAttribute("aria-pressed", "false");
          // 44px target.
          const size = (await toggle.boundingBox())!;
          expect(size.height).toBeGreaterThanOrEqual(43.5);
          expect(size.width).toBeGreaterThanOrEqual(43.5);
          // The label still finds one control: the field.
          await expect(
            page.getByLabel(target.label[locale], { exact: true }),
          ).toHaveCount(1);

          // Positions relative to the field, since a click may scroll the page.
          const measure = async () => {
            const f = (await field.boundingBox())!;
            const t = (await toggle.boundingBox())!;
            return {
              field: [f.width, f.height],
              toggle: [t.x - f.x, t.y - f.y, t.width, t.height],
              page: await page.evaluate(
                () => document.documentElement.scrollHeight,
              ),
            };
          };
          const before = await measure();

          // Mouse.
          await toggle.click();
          await expect(toggle).toHaveAttribute("aria-pressed", "true");
          await expect(field).toHaveAttribute("type", "text");
          await expect(field).toHaveValue("correct horse battery");
          await expect(toggle).toBeFocused();
          expect(await measure()).toEqual(before);
          await noSidewaysScroll(page);
          await axeClean(page);

          await toggle.click();
          await expect(toggle).toHaveAttribute("aria-pressed", "false");
          await expect(field).toHaveAttribute("type", "password");

          // Keyboard: Tab from the field reaches it; Space and Enter press it.
          await field.focus();
          await page.keyboard.press("Tab");
          await expect(toggle).toBeFocused();
          await page.keyboard.press("Space");
          await expect(toggle).toHaveAttribute("aria-pressed", "true");
          await expect(field).toHaveAttribute("type", "text");
          await page.keyboard.press("Enter");
          await expect(toggle).toHaveAttribute("aria-pressed", "false");
          await expect(field).toHaveAttribute("type", "password");
          await expect(field).toHaveValue("correct horse battery");
          await page.context().close();
        });
      }
    }
  }
});

test.describe("the error summary", () => {
  for (const locale of LOCALES) {
    for (const viewport of VIEWPORTS) {
      test(`register, ${locale}, ${viewport.width}px: takes focus, one link per field, each link focuses its field`, async ({
        browser,
        baseURL,
      }) => {
        const page = await visit(
          browser,
          baseURL,
          "/register",
          viewport,
          locale,
        );
        const copy = FORM_COPY[locale];
        await page.locator(SUBMIT).click();
        const summary = page.locator(SUMMARY);
        await expect(summary).toBeFocused();
        await expect(summary).toHaveAttribute("role", "alert");
        await expect(summary).toContainText(copy.summaryTitle);

        const names = [
          "firstName",
          "lastName",
          "email",
          "password",
          "acceptTerms",
        ];
        const links = summary.getByRole("link");
        await expect(links).toHaveCount(names.length);
        for (const [index, name] of names.entries()) {
          await links.nth(index).click();
          await expect(
            page.locator(`[name="${name}"]`),
            `link ${index} goes to ${name}`,
          ).toBeFocused();
          // Each field is marked, and described by its own message.
          if (name !== "acceptTerms") {
            await expect(page.locator(`[name="${name}"]`)).toHaveAttribute(
              "aria-invalid",
              "true",
            );
          }
          const described = await page
            .locator(`[name="${name}"]`)
            .evaluate((el) =>
              (el.getAttribute("aria-describedby") ?? "")
                .split(" ")
                .map((id) => document.getElementById(id)?.textContent ?? "")
                .join(" "),
            );
          expect(described, name).toContain(await links.nth(index).innerText());
        }

        // A second failed attempt takes focus again.
        await page.locator(SUBMIT).focus();
        await page.keyboard.press("Enter");
        await expect(summary).toBeFocused();
        await noSidewaysScroll(page);
        await axeClean(page);
        await page.context().close();
      });

      for (const [name, path, count] of [
        ["sign-in", "/login", 2],
        ["administrator sign-in", "/admin/login", 2],
      ] as const) {
        test(`${name}, ${locale}, ${viewport.width}px: summary takes focus and its links reach the fields`, async ({
          browser,
          baseURL,
        }) => {
          const page = await visit(browser, baseURL, path, viewport, locale);
          await page.locator(SUBMIT).click();
          const summary = page.locator(SUMMARY);
          await expect(summary).toBeFocused();
          const links = summary.getByRole("link");
          await expect(links).toHaveCount(count);
          await links.nth(1).click();
          await expect(page.locator('[name="password"]')).toBeFocused();
          await links.nth(0).click();
          await expect(page.locator('[name="email"]')).toBeFocused();
          await axeClean(page);
          await page.context().close();
        });
      }

      test(`advisor, ${locale}, ${viewport.width}px: a missing country and a bad budget`, async ({
        browser,
        baseURL,
      }) => {
        const page = await visit(
          browser,
          baseURL,
          "/advisor",
          viewport,
          locale,
        );
        await page.locator('input[name="budget"]').fill("abc");
        await page.locator(SUBMIT).click();
        const summary = page.locator(SUMMARY);
        await expect(summary).toBeFocused();
        const links = summary.getByRole("link");
        await expect(links).toHaveCount(2);
        await links.nth(0).click();
        await expect(page.locator('select[name="country"]')).toBeFocused();
        await links.nth(1).click();
        await expect(page.locator('input[name="budget"]')).toBeFocused();
        await expect(page.locator('select[name="country"]')).toHaveAttribute(
          "aria-invalid",
          "true",
        );
        await axeClean(page);
        await page.context().close();
      });

      test(`visa, ${locale}, ${viewport.width}px: a question that is too short`, async ({
        browser,
        baseURL,
      }) => {
        const page = await visit(browser, baseURL, "/visa", viewport, locale);
        await page.locator(SUBMIT).click();
        const summary = page.locator(SUMMARY);
        await expect(summary).toBeFocused();
        await summary.getByRole("link").click();
        await expect(page.locator("#visa-question")).toBeFocused();
        await axeClean(page);
        await page.context().close();
      });
    }
  }
});

test.describe("the course application", () => {
  for (const locale of LOCALES) {
    test(`${locale}: weeks required, accommodation marked, a refused start puts focus on the summary`, async ({
      browser,
      baseURL,
    }) => {
      const student = await account(browser, baseURL, {
        admin: false,
        width: 1440,
        height: 900,
        locale,
      });
      const page = student.page;
      await page.goto("/schools");
      await page.waitForLoadState("networkidle");
      await openSchool(page, 0);
      await chooseFirstCourse(page);
      const card = page.locator("section#apply");
      const weeks = card.locator('input[inputmode="numeric"]');
      await expect(weeks).toHaveJSProperty("required", true);
      await expect(weeks).toHaveAttribute("autocomplete", "off");
      await expect(weeks).toHaveAttribute("enterkeyhint", "done");
      await expect(card.getByText(FORM_COPY[locale].note)).toBeVisible();
      const optionalLabels = card.locator("label", {
        hasText: `(${FORM_COPY[locale].optional})`,
      });
      // Accommodation, where the school has any, carries the mark.
      for (const label of await optionalLabels.all()) {
        const control = await label.getAttribute("for");
        await expect(card.locator(`#${control}`)).toHaveJSProperty(
          "required",
          false,
        );
      }

      await weeks.fill("abc");
      await card
        .getByRole("button", {
          name: locale === "en" ? "Start application" : "قدّم طلبك",
        })
        .click();
      const summary = card.locator(SUMMARY);
      await expect(summary).toBeFocused();
      await summary.getByRole("link").click();
      await expect(weeks).toBeFocused();
      await axeClean(page);
      await student.context.close();
    });
  }
});

test.describe("with JavaScript off", () => {
  for (const [name, path] of [
    ["register", "/register"],
    ["sign-in", "/login"],
    ["administrator sign-in", "/admin/login"],
  ] as const) {
    for (const locale of LOCALES) {
      test(`${name}, ${locale}: the field is an ordinary password field, no dead button, and a submit never puts a secret in the address`, async ({
        browser,
        baseURL,
      }) => {
        const page = await visit(
          browser,
          baseURL,
          path,
          { width: 390, height: 844 },
          locale,
          { javaScriptEnabled: false },
        );
        await expect(page.getByText(FORM_COPY[locale].note)).toBeVisible();
        await expect(page.locator('input[name="password"]')).toHaveAttribute(
          "type",
          "password",
        );
        await expect(page.locator("button[aria-pressed]")).toHaveCount(0);
        await expect(page.locator('input[name="email"]')).toHaveJSProperty(
          "required",
          true,
        );
        await expect(page.locator('input[name="email"]')).toHaveAttribute(
          "autocomplete",
          /^(email|username)$/,
        );
        // Nothing has been refused, so no summary is drawn.
        await expect(page.locator(SUMMARY)).toHaveCount(0);

        const methods: string[] = [];
        page.on("request", (request) => {
          if (request.isNavigationRequest()) methods.push(request.method());
        });
        await page.locator('input[name="email"]').fill("someone@example.test");
        await page
          .locator('input[name="password"]')
          .fill("never-in-the-address");
        await page.locator(SUBMIT).first().click();
        await expect.poll(() => methods.length).toBeGreaterThan(0);
        expect(methods).toEqual(["POST"]);
        expect(page.url()).not.toContain("never-in-the-address");
        expect(page.url()).not.toContain("someone");
        await page.context().close();
      });
    }
  }

  test("advisor, ar: the optional mark and the hints are in the server's page", async ({
    browser,
    baseURL,
  }) => {
    const page = await visit(
      browser,
      baseURL,
      "/advisor",
      { width: 390, height: 844 },
      "ar",
      { javaScriptEnabled: false },
    );
    await expect(page.getByText(FORM_COPY.ar.note)).toBeVisible();
    await expectField(
      page,
      {
        name: "budget",
        optional: true,
        autocomplete: "off",
        enterkeyhint: "next",
        inputmode: "numeric",
      },
      "ar",
    );
    await expectField(page, { name: "country", required: true }, "ar");
    await page.context().close();
  });
});

/*
 * The first-administrator set-up page needs a server with ADMIN_BOOTSTRAP_TOKEN
 * and no administrator (see admin-bootstrap.spec.ts), so it runs only when asked.
 * It must run before any spec that creates the administrator.
 */
test.describe("administrator set-up", () => {
  test.skip(
    (process.env.E2E_BOOTSTRAP_TOKEN ?? "") === "",
    "needs a server with ADMIN_BOOTSTRAP_TOKEN set and no administrators",
  );

  for (const locale of LOCALES) {
    test(`${locale}: all three fields required, hinted, two have the toggle, the summary links reach each`, async ({
      browser,
      baseURL,
    }) => {
      const page = await visit(
        browser,
        baseURL,
        "/admin/bootstrap",
        { width: 390, height: 844 },
        locale,
      );
      await expect(page.getByText(FORM_COPY[locale].note)).toBeVisible();
      await expectField(
        page,
        {
          name: "email",
          required: true,
          autocomplete: "username",
          enterkeyhint: "next",
          inputmode: "email",
        },
        locale,
      );
      await expectField(
        page,
        {
          name: "password",
          required: true,
          autocomplete: "current-password",
          enterkeyhint: "next",
          type: "password",
        },
        locale,
      );
      await expectField(
        page,
        {
          name: "token",
          required: true,
          autocomplete: "off",
          enterkeyhint: "go",
          type: "password",
        },
        locale,
      );
      // One toggle per secret field, each named for its own label.
      await expect(page.locator("button[aria-pressed]")).toHaveCount(2);
      await page.locator('input[name="token"]').fill("a-secret-token");
      await page
        .locator('input[name="token"]')
        .locator("xpath=..")
        .getByRole("button", { name: new RegExp(FORM_COPY[locale].show) })
        .click();
      await expect(page.locator('input[name="token"]')).toHaveAttribute(
        "type",
        "text",
      );
      await page.locator('input[name="token"]').fill("");

      await page.locator(SUBMIT).click();
      const summary = page.locator(SUMMARY);
      await expect(summary).toBeFocused();
      const links = summary.getByRole("link");
      await expect(links).toHaveCount(3);
      for (const [index, name] of ["email", "password", "token"].entries()) {
        await links.nth(index).click();
        await expect(page.locator(`input[name="${name}"]`)).toBeFocused();
      }
      await axeClean(page);
      await page.context().close();
    });
  }
});
