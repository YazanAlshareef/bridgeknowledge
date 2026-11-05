import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

import { caller } from "./a11y-helpers";
import { promoteAndSignInAsAdmin } from "./admin-helpers";
import {
  chooseFirstCourse,
  openSchool,
  registerStudent,
  signOut,
} from "./helpers";

/**
 * The signed-in workspaces after the W7b redesign: the dashboard, an
 * application (its journey rail, its message thread, the withdraw dialog) and
 * the school's queue.
 *
 * The existing specs drive the flows (apply, submit, withdraw, messaging,
 * school review, consent). This one checks what the redesign added: the
 * next-step card, the rail, the dialog's focus rules, the bubbles' contrast,
 * the first Tab stop, and that nothing scrolls sideways on a phone in either
 * language, on all three pages.
 *
 * One world is built once (a student with a submitted application and a
 * thread, a school that claimed the listing and was approved) and its two
 * sessions are reused as storage state.
 */

test.describe.configure({ mode: "serial" });

const PASSWORD = "a long enough password";

function uniqueEmail(label: string): string {
  return `e2e-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface World {
  schoolName: string;
  reference: string;
  applicationPath: string;
  studentState: Awaited<ReturnType<BrowserContext["storageState"]>>;
  schoolState: Awaited<ReturnType<BrowserContext["storageState"]>>;
}

let world: World;

async function contextFor(
  browser: Browser,
  baseURL: string,
  state: World["studentState"],
  options: {
    locale?: "en" | "ar";
    width?: number;
    height?: number;
    colorScheme?: "light" | "dark";
  } = {},
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    storageState: state,
    viewport: { width: options.width ?? 1280, height: options.height ?? 900 },
    colorScheme: options.colorScheme ?? "light",
  });
  if (options.locale) {
    await context.addCookies([
      { name: "bk_locale", value: options.locale, url: baseURL },
    ]);
  }
  return { context, page: await context.newPage() };
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);

  // A student applies to the first school and submits.
  const studentContext = await browser.newContext();
  const student = await studentContext.newPage();
  await student.goto("/schools");
  await openSchool(student);
  const schoolName = await student
    .getByRole("heading", { level: 1 })
    .innerText();
  await registerStudent(student, "Workspace");
  await student.goto("/schools");
  await openSchool(student);
  await chooseFirstCourse(student);
  await student.getByRole("button", { name: /start application/i }).click();
  await student.waitForURL(/\/applications\/[0-9a-f-]+/);
  const applicationPath = new URL(student.url()).pathname;
  await student.getByRole("button", { name: "Submit application" }).click();
  await expect(student.getByText(/for review/i)).toBeVisible();
  const reference = await student
    .getByText(/^BK-[0-9A-HJKMNP-TV-Z]{6}$/)
    .first()
    .innerText();
  await student
    .getByRole("textbox", { name: `Message ${schoolName}` })
    .fill(`Do you run a placement test? (${reference})`);
  await student.getByRole("button", { name: "Send message" }).click();
  await expect(
    student.getByRole("list", { name: "Messages" }).getByText("placement test"),
  ).toBeVisible();
  const studentState = await studentContext.storageState();
  await studentContext.close();

  // A school administrator claims that listing; an administrator approves.
  const schoolEmail = uniqueEmail("ws-school");
  const adminEmail = uniqueEmail("ws-admin");
  const staffContext = await browser.newContext();
  const staff = await staffContext.newPage();
  await staff.goto("/register");
  await staff.getByLabel(/I represent a school/i).check();
  await staff
    .getByRole("searchbox", { name: /which school are you representing/i })
    .fill(schoolName);
  await staff
    .getByRole("radio", { name: new RegExp(`^${escapeRegExp(schoolName)} ·`) })
    .check();
  await staff.getByLabel("First name").fill("Admissions");
  await staff.getByLabel("Last name").fill("Team");
  await staff.getByLabel("Email").fill(schoolEmail);
  await staff.getByLabel("Password").fill(PASSWORD);
  await staff.getByRole("checkbox").check();
  await staff.getByRole("button", { name: "Create account" }).click();
  await staff.waitForURL(/\/school$/);
  await signOut(staff);

  await staff.goto("/register");
  await staff.getByLabel("First name").fill("Platform");
  await staff.getByLabel("Last name").fill("Admin");
  await staff.getByLabel("Email").fill(adminEmail);
  await staff.getByLabel("Password").fill(PASSWORD);
  await staff.getByRole("checkbox").check();
  await staff.getByRole("button", { name: "Create account" }).click();
  await staff.waitForURL(/\/dashboard/);
  // An administrator signs in through the two-step flow (D-0052), here by its
  // API from inside the page.
  await promoteAndSignInAsAdmin(caller(staff), adminEmail, PASSWORD);
  await staff.goto("/admin/claims");
  await staff
    .getByRole("listitem")
    .filter({ hasText: schoolEmail })
    .getByRole("button", { name: "Approve" })
    .click();
  // Approving asks first (W7a): confirm in the dialog.
  await staff
    .getByRole("dialog", { name: "Approve this claim?" })
    .getByRole("button", { name: "Approve" })
    .click();
  await expect(
    staff.getByRole("listitem").filter({ hasText: schoolEmail }),
  ).toHaveCount(0);
  await signOut(staff);

  // The school signs in and answers, so the thread has both sides.
  await staff.goto("/login");
  await staff.getByLabel("Email").fill(schoolEmail);
  await staff.getByLabel("Password").fill(PASSWORD);
  await staff.getByRole("button", { name: "Sign in" }).click();
  await staff.waitForURL(/\/school$/);
  await staff.goto(applicationPath);
  await staff
    .getByRole("textbox", { name: "Message the applicant" })
    .fill("Yes, on your first Monday.");
  await staff.getByRole("button", { name: "Send message" }).click();
  await expect(
    staff
      .getByRole("list", { name: "Messages" })
      .getByText("Yes, on your first Monday."),
  ).toBeVisible();
  const schoolState = await staffContext.storageState();
  await staffContext.close();

  world = {
    schoolName,
    reference,
    applicationPath,
    studentState,
    schoolState,
  };
});

/** What reaches past the right edge, for a failure message that says where. */
async function offenders(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("main *")]
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.right > window.innerWidth + 1;
      })
      .slice(0, 6)
      .map(
        (el) =>
          `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} in ${el.parentElement?.tagName.toLowerCase()}.${String(el.parentElement?.className).slice(0, 50)} > ${el.parentElement?.parentElement?.tagName.toLowerCase()}.${String(el.parentElement?.parentElement?.className).slice(0, 50)} "${(el.textContent ?? "").slice(0, 30)}"`,
      ),
  );
}

async function overflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
}

/*
 * First, before anything opens the application: reading the thread marks it
 * read, and this checks the card while the school's reply is still unread.
 */
test("an unread message from the school is the dashboard's next step", async ({
  browser,
  baseURL,
}) => {
  // The school replied in the beforeAll; the student has not opened it.
  const { context, page } = await contextFor(
    browser,
    baseURL!,
    world.studentState,
  );
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: new RegExp(`new message from ${escapeRegExp(world.schoolName)}`),
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Read messages" }),
  ).toHaveAttribute("href", world.applicationPath);
  await context.close();
});

test("the dashboard, an application and the school's queue never scroll sideways, at 390 and 320, in either language", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const views: Array<[string, World["studentState"], string]> = [
    ["dashboard", world.studentState, "/dashboard"],
    ["application", world.studentState, world.applicationPath],
    ["school queue", world.schoolState, "/school"],
    ["school's application", world.schoolState, world.applicationPath],
  ];
  for (const locale of ["en", "ar"] as const) {
    for (const width of [390, 320]) {
      for (const [name, state, path] of views) {
        const { context, page } = await contextFor(browser, baseURL!, state, {
          locale,
          width,
          height: 800,
        });
        await page.goto(path);
        await expect(page.locator("main")).toBeVisible();
        expect(
          await overflow(page),
          `${name} at ${width}px in ${locale}`,
        ).toBeLessThanOrEqual(0);
        await context.close();
      }
    }
  }
});

test("the first Tab stop on each page is the skip link", async ({
  browser,
  baseURL,
}) => {
  for (const [state, path] of [
    [world.studentState, "/dashboard"],
    [world.studentState, world.applicationPath],
    [world.schoolState, "/school"],
  ] as const) {
    const { context, page } = await contextFor(browser, baseURL!, state);
    await page.goto(path);
    await page.keyboard.press("Tab");
    const first = page.locator(":focus");
    await expect(first).toHaveText(/Skip to content/);
    await expect(first).toHaveAttribute("href", "#main");
    await context.close();
  }
});

test.describe("the dashboard's next step", () => {
  test("a new student is sent to find a school, then to submit the draft, then waits", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await registerStudent(page, "Nextstep");
    const heading = page.getByRole("heading", {
      level: 2,
      name: "Find a school and start an application",
    });
    await expect(heading).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Browse schools" }).first(),
    ).toHaveAttribute("href", "/schools");

    await page.goto("/schools");
    await openSchool(page);
    const school = await page.getByRole("heading", { level: 1 }).innerText();
    await chooseFirstCourse(page);
    await page.getByRole("button", { name: /start application/i }).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]+/);
    const path = new URL(page.url()).pathname;

    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: `Submit your application to ${school}`,
      }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Review and submit" }).click();
    await page.waitForURL(new RegExp(`${path}$`));

    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByText(/for review/i)).toBeVisible();
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { level: 2, name: `Waiting for ${school}` }),
    ).toBeVisible();
    // The list below still names the status in words.
    await expect(page.getByText("Submitted", { exact: true })).toBeVisible();
  });
});

test.describe("an application page", () => {
  test("the progress track names where the application is and what happens next", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await contextFor(
      browser,
      baseURL!,
      world.studentState,
    );
    await page.goto(world.applicationPath);
    const section = page.locator("section[aria-labelledby='progress-heading']");
    await expect(
      section.getByRole("heading", { level: 2, name: "Progress" }),
    ).toBeVisible();
    await expect(section.getByText("Step 2 of 6")).toBeVisible();
    // Six stages, the second one is where the application is; a screen reader
    // is told which, and the track does not claim a second "current step".
    await expect(section.locator("ol > li")).toHaveCount(6);
    await expect(
      section.locator("ol > li").nth(1).locator(".sr-only"),
    ).toHaveText(". You are here");
    await expect(section.locator("[aria-current]")).toHaveCount(0);
    await expect(section.getByText("What happens next")).toBeVisible();
    await expect(
      section.getByText("The school has your application"),
    ).toBeVisible();
    await context.close();
  });

  test("the journey is a numbered rail with exactly one current step", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await contextFor(
      browser,
      baseURL!,
      world.studentState,
    );
    await page.goto(world.applicationPath);
    await expect(page.getByRole("heading", { level: 3 })).toHaveCount(9);
    await expect(page.locator('li[aria-current="step"]')).toHaveCount(1);
    await expect(
      page.locator('li[aria-current="step"]').getByRole("heading", {
        level: 3,
      }),
    ).toHaveText("Application");
    for (const n of ["01", "02", "03", "04", "05", "06", "07", "08", "09"]) {
      await expect(page.getByText(n, { exact: true })).toHaveCount(1);
    }
    // The first step is done: a tick, and "Complete" for a screen reader.
    await expect(
      page
        .locator("li")
        .filter({
          has: page.getByRole("heading", { level: 3, name: "Discovery" }),
        })
        .locator(".sr-only"),
    ).toHaveText("Complete");
    await context.close();
  });

  test("the quote block states the stored total, its currency code and what it covers", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await contextFor(
      browser,
      baseURL!,
      world.studentState,
    );
    await page.goto(world.applicationPath);
    const block = page
      .locator("div")
      .filter({ has: page.getByText("Quoted total", { exact: true }) })
      .last();
    await expect(block).toContainText(/[A-Z]{3}/);
    await expect(block).toContainText(/\d/);
    await context.close();
  });

  test("withdrawing asks in a dialog: the safe choice has focus, and Escape, Close and No each hand focus back", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await contextFor(
      browser,
      baseURL!,
      world.studentState,
    );
    await page.goto(world.applicationPath);
    const trigger = page.getByRole("button", { name: "Withdraw", exact: true });
    const dialog = page.getByRole("dialog");

    for (const way of ["Escape", "Close", "No"] as const) {
      await trigger.click();
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole("heading", { name: "Withdraw" }),
      ).toBeVisible();
      await expect(dialog).toContainText("This cannot be undone");
      // Focus starts on the safe choice, so Enter does not withdraw.
      await expect(
        dialog.getByRole("button", { name: "No, keep it" }),
      ).toBeFocused();
      if (way === "Escape") await page.keyboard.press("Escape");
      if (way === "Close")
        await dialog.getByRole("button", { name: "Close" }).click();
      if (way === "No")
        await dialog.getByRole("button", { name: "No, keep it" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
      // The question is not in the page while it is not being asked.
      await expect(page.getByText("This cannot be undone")).toHaveCount(0);
    }
    await context.close();
  });

  test("a refused withdrawal is shown inside the dialog, which stays open", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await contextFor(
      browser,
      baseURL!,
      world.studentState,
    );
    await page.route("**/api/v1/applications/*/transition", (route) =>
      route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "conflict", message: "Not possible right now." },
        }),
      }),
    );
    await page.goto(world.applicationPath);
    await page.getByRole("button", { name: "Withdraw", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Yes, go ahead" }).click();
    await expect(dialog.getByRole("alert")).toContainText(
      "Not possible right now.",
    );
    await expect(dialog).toBeVisible();
    // Still answerable: both choices are back.
    await expect(
      dialog.getByRole("button", { name: "No, keep it" }),
    ).toBeEnabled();
    await context.close();
  });

  test("the thread's two sides sit on opposite edges and both read at 4.5:1 in light and dark", async ({
    browser,
    baseURL,
  }) => {
    for (const locale of ["en", "ar"] as const) {
      for (const scheme of ["light", "dark"] as const) {
        const { context, page } = await contextFor(
          browser,
          baseURL!,
          world.studentState,
          { locale, colorScheme: scheme },
        );
        await page.goto(world.applicationPath);
        const thread = page.getByRole("list", {
          name: locale === "ar" ? "الرسائل" : "Messages",
        });
        const bubbles = thread.locator("> li");
        await expect(bubbles).toHaveCount(2);

        const measured = await bubbles.evaluateAll((items) => {
          const parse = (value: string) => {
            const match = value.match(/rgba?\(([^)]+)\)/);
            if (!match) throw new Error(`unreadable colour ${value}`);
            return match[1]
              .split(",")
              .slice(0, 3)
              .map((n) => Number(n.trim()));
          };
          const lum = ([r, g, b]: number[]) => {
            const [x, y, z] = [r, g, b].map((c) => {
              const v = c / 255;
              return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * x + 0.7152 * y + 0.0722 * z;
          };
          const ratio = (a: number[], b: number[]) => {
            const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
            return (hi + 0.05) / (lo + 0.05);
          };
          const list = items[0].parentElement!.getBoundingClientRect();
          return items.map((item) => {
            const bubble = getComputedStyle(item).backgroundColor;
            const box = item.getBoundingClientRect();
            // Every text node's own element, against the bubble's fill.
            const texts = [...item.querySelectorAll("p, span, bdi, time")]
              .filter((el) =>
                [...el.childNodes].some(
                  (n) => n.nodeType === 3 && n.textContent?.trim(),
                ),
              )
              .map((el) =>
                ratio(parse(getComputedStyle(el).color), parse(bubble)),
              );
            return {
              start: box.left - list.left,
              end: list.right - box.right,
              lowest: Math.min(...texts),
            };
          });
        });

        // measured[0] is the student's own (first message), [1] the school's.
        const [own, other] = measured;
        if (locale === "en") {
          expect(own.end).toBeLessThan(own.start);
          expect(other.start).toBeLessThan(other.end);
        } else {
          expect(own.start).toBeLessThan(own.end);
          expect(other.end).toBeLessThan(other.start);
        }
        for (const bubble of [own, other]) {
          expect(
            bubble.lowest,
            `bubble text contrast, ${scheme}, ${locale}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
        await context.close();
      }
    }
  });

  test("a sent message is announced in a polite status region", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await contextFor(
      browser,
      baseURL!,
      world.studentState,
    );
    await page.goto(world.applicationPath);
    const status = page.locator('p[role="status"]');
    await expect(status).toBeEmpty();
    await page
      .getByRole("textbox", { name: `Message ${world.schoolName}` })
      .fill("One more question.");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(status).toHaveText("Message sent.");
    await context.close();
  });
});

test.describe("the school's queue", () => {
  test("lists the application as a card with its status badge and unread count", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await contextFor(
      browser,
      baseURL!,
      world.schoolState,
    );
    await page.goto("/school");
    // The link is the card's title; the card is the list item around it, and
    // the link's accessible name is still the whole card (D-0055).
    const link = page.getByRole("link", {
      name: new RegExp(escapeRegExp(world.reference)),
    });
    await expect(link).toBeVisible();
    const card = page.locator("li").filter({ has: link });
    await expect(card).toContainText("Workspace Student");
    // The school's own wording, not the applicant's.
    await expect(card).toContainText("New, awaiting review");
    await expect(card).toContainText(/Quoted total/);
    await expect(link).toHaveAccessibleName(/New, awaiting review/);
    await context.close();
  });
});

/*
 * A name with no break opportunity. A student chooses their own name, and the
 * school's queue, the school's application page and a parent's dashboard all
 * print it; the first W7b pass was checked only with ordinary names and let
 * such a name push the page sideways (and, on a wide screen, run under the
 * quote block).
 */
const LONG_NAME = "Abdulrahmanmohammedabdulazizalshehrialqahtanialsaud";

test.describe("a 51-letter unbroken name", () => {
  let longWorld: {
    applicationPath: string;
    parentState: World["studentState"];
    studentState: World["studentState"];
    reference: string;
  };

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(150_000);
    const studentEmail = uniqueEmail("longname");
    const parentEmail = uniqueEmail("longparent");

    // The student, named at registration.
    const studentContext = await browser.newContext();
    const student = await studentContext.newPage();
    await student.goto("/register");
    await student.getByLabel("First name").fill(LONG_NAME);
    await student.getByLabel("Last name").fill("Alsaud");
    await student.getByLabel("Email").fill(studentEmail);
    await student.getByLabel("Password").fill(PASSWORD);
    await student.getByRole("checkbox").check();
    await student.getByRole("button", { name: "Create account" }).click();
    await student.waitForURL(/\/dashboard/);

    // The parent asks to link; the student accepts.
    const parentContext = await browser.newContext();
    const parent = await parentContext.newPage();
    await parent.goto("/register");
    await parent.getByLabel(/parent or guardian/i).check();
    await parent.getByLabel("First name").fill("Mona");
    await parent.getByLabel("Last name").fill("Parent");
    await parent.getByLabel("Email").fill(parentEmail);
    await parent.getByLabel("Password").fill(PASSWORD);
    await parent.getByRole("checkbox").check();
    await parent.getByRole("button", { name: "Create account" }).click();
    await parent.waitForURL(/\/dashboard/);
    await parent.getByLabel("Your child's email address").fill(studentEmail);
    await parent.getByRole("button", { name: "Send request" }).click();
    await expect(parent.locator('p[role="status"]')).toBeVisible();

    await student.reload();
    await student.getByRole("button", { name: "Accept" }).click();
    await expect(student.getByText("Linked").first()).toBeVisible();

    // The parent applies for the student, to the school that world.schoolName
    // names (the first listed), and submits so the school sees it.
    await parent.goto("/schools");
    await openSchool(parent);
    await chooseFirstCourse(parent);
    await parent
      .getByLabel("Applying for")
      .selectOption({ label: `${LONG_NAME} Alsaud` });
    await parent.getByRole("button", { name: /start application/i }).click();
    await parent.waitForURL(/\/applications\/[0-9a-f-]+/);
    const applicationPath = new URL(parent.url()).pathname;
    await parent.getByRole("button", { name: "Submit application" }).click();
    await expect(parent.getByText(/for review/i)).toBeVisible();
    const reference = await parent
      .getByText(/^BK-[0-9A-HJKMNP-TV-Z]{6}$/)
      .first()
      .innerText();

    longWorld = {
      applicationPath,
      reference,
      parentState: await parentContext.storageState(),
      studentState: await studentContext.storageState(),
    };
    await parentContext.close();
    await studentContext.close();
  });

  test("never scrolls a page sideways at 390 and 1440, in either language", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const views: Array<[string, World["studentState"], string]> = [
      ["parent's dashboard", longWorld.parentState, "/dashboard"],
      [
        "parent's application",
        longWorld.parentState,
        longWorld.applicationPath,
      ],
      ["school queue", world.schoolState, "/school"],
      ["school's application", world.schoolState, longWorld.applicationPath],
    ];
    for (const locale of ["en", "ar"] as const) {
      for (const width of [390, 1440]) {
        for (const [name, state, path] of views) {
          const { context, page } = await contextFor(browser, baseURL!, state, {
            locale,
            width,
            height: 900,
          });
          await page.goto(path);
          await expect(page.locator("main")).toBeVisible();
          const sideways = await overflow(page);
          expect(
            sideways,
            `${name} at ${width}px in ${locale}: ${sideways > 0 ? (await offenders(page)).join(" | ") : ""}`,
          ).toBeLessThanOrEqual(0);
          await context.close();
        }
      }
    }
  });

  test("the school's application page keeps the name clear of the quote block", async ({
    browser,
    baseURL,
  }) => {
    for (const locale of ["en", "ar"] as const) {
      const { context, page } = await contextFor(
        browser,
        baseURL!,
        world.schoolState,
        { locale, width: 1440, height: 900 },
      );
      await page.goto(longWorld.applicationPath);
      const name = await page.getByRole("heading", { level: 1 }).boundingBox();
      const quote = await page
        .locator("div")
        .filter({
          has: page.getByText(
            locale === "ar" ? /السعر المعروض/ : /^Quoted total$/,
          ),
        })
        .last()
        .boundingBox();
      expect(name).not.toBeNull();
      expect(quote).not.toBeNull();
      const apart =
        name!.x + name!.width <= quote!.x + 1 ||
        quote!.x + quote!.width <= name!.x + 1;
      expect(apart, `h1 and quote block overlap in ${locale}`).toBe(true);
      await context.close();
    }
  });
});

test.describe("touch and pointer targets", () => {
  test("the dashboard's Find a school link and the withdraw trigger are 36px or more with a mouse", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await contextFor(
      browser,
      baseURL!,
      world.studentState,
    );
    await page.goto("/dashboard");
    const find = await page
      .getByRole("link", { name: "Find a school" })
      .first()
      .boundingBox();
    expect(find!.height).toBeGreaterThanOrEqual(36);
    await page.goto(world.applicationPath);
    const withdraw = await page
      .getByRole("button", { name: "Withdraw", exact: true })
      .boundingBox();
    expect(withdraw!.height).toBeGreaterThanOrEqual(36);
    await context.close();
  });
});
