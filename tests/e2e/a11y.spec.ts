import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import {
  caller,
  newPage,
  PASSWORD,
  stamp,
  type Viewport,
} from "./a11y-helpers";
import { courseReady, schoolReady } from "./helpers";

/**
 * The accessibility audit (W9): axe-core on every public and signed-in page,
 * in English and Arabic, light and dark, at phone and desktop width (and 320px
 * for the key pages). Zero violations is the bar; nothing is "known" and
 * skipped, so a new violation fails the build.
 *
 * Rules: WCAG 2.2 A and AA (which carry colour contrast, target size, labels,
 * names and roles) plus axe's best-practice set (landmarks, heading order,
 * region, unique landmark names). Those are not WCAG failures, but they are
 * what a screen-reader user navigates by, and this project asks for them.
 *
 * Disabled rules, each with its reason:
 *  - none.
 *
 * Dark mode is the `prefers-color-scheme` media feature, which is how the site
 * chooses it, so the page is emulated rather than restyled.
 */

const TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];

type Locale = "en" | "ar";
const LOCALES: Locale[] = ["en", "ar"];
const SCHEMES = ["light", "dark"] as const;
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const NARROW = { width: 320, height: 640 };
const TABLET = { width: 1024, height: 768 };

const STANDARD: Viewport[] = [PHONE, DESKTOP];
const KEY: Viewport[] = [NARROW, PHONE, DESKTOP];

/** One short line per node, enough to find it, not the whole HTML. */
function describeViolations(
  state: string,
  violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"],
): string[] {
  return violations.map((violation) => {
    const nodes = violation.nodes
      .slice(0, 4)
      .map((node) => {
        const data = node.any
          .concat(node.all, node.none)
          .map((check) => check.message)
          .join(" | ");
        return `      ${node.target.join(" ")}\n        ${data}`;
      })
      .join("\n");
    return `[${state}] ${violation.id} (${violation.impact}) x${violation.nodes.length}: ${violation.help}\n${nodes}`;
  });
}

interface Audit {
  /** The page's current state, in every theme and width given. */
  run(state: string, viewports: Viewport[]): Promise<void>;
  /** One h1, one main, and a name on every nav, aside and region. */
  structure(state: string): Promise<void>;
  /** Throws one error naming every violation found, if there were any. */
  finish(): void;
}

function audit(page: Page): Audit {
  const found: string[] = [];
  return {
    async run(state, viewports) {
      for (const scheme of SCHEMES) {
        // Reduced motion: a headline or a section revealed mid-fade is read by
        // axe at a blend of its colour and the page's, which is not what a
        // person sees once it has settled.
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
        for (const viewport of viewports) {
          await page.setViewportSize(viewport);
          // Let a resize settle: media queries re-evaluate, layout effects run.
          await page.evaluate(
            () =>
              new Promise<void>((resolve) =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => resolve()),
                ),
              ),
          );
          // Colours are transitioned (`transition-colors`): a scheme switch
          // read mid-transition is a blend of the two themes, not a page.
          await page.evaluate(() =>
            Promise.all(
              document.getAnimations().map((a) => a.finished.catch(() => null)),
            ),
          );
          let results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
          // A contrast failure read right after a theme switch can be a frame
          // of the old theme. A real one is still there after the page has
          // settled, so only a failure that survives a second look counts.
          if (results.violations.some((v) => v.id === "color-contrast")) {
            await page.waitForTimeout(400);
            await page.evaluate(() =>
              Promise.all(
                document
                  .getAnimations()
                  .map((a) => a.finished.catch(() => null)),
              ),
            );
            results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
          }
          found.push(
            ...describeViolations(
              `${state} ${scheme} ${viewport.width}px`,
              results.violations,
            ),
          );
        }
      }
    },
    async structure(state) {
      const problems = await page.evaluate(() => {
        const out: string[] = [];
        const shown = (el: Element) => el.checkVisibility();
        const headings = [...document.querySelectorAll("h1")].filter(shown);
        if (headings.length !== 1) {
          out.push(`${headings.length} visible <h1> elements (want 1)`);
        }
        const mains = document.querySelectorAll("main, [role=main]");
        if (mains.length !== 1) out.push(`${mains.length} <main> landmarks`);
        const named = (el: Element) => {
          if (el.getAttribute("aria-label")?.trim()) return true;
          const by = el.getAttribute("aria-labelledby");
          return (
            !!by &&
            by
              .split(/\s+/)
              .some((id) => document.getElementById(id)?.textContent?.trim())
          );
        };
        for (const el of document.querySelectorAll(
          "nav, aside, [role=region], section[aria-label], section[aria-labelledby]",
        )) {
          if (shown(el) && !named(el)) {
            out.push(
              `unnamed landmark: <${el.localName}${el.id ? "#" + el.id : ""}>`,
            );
          }
        }
        return out;
      });
      for (const problem of problems)
        found.push(`[${state}] structure: ${problem}`);
    },
    finish() {
      expect(found, found.join("\n")).toEqual([]);
    },
  };
}

async function setLocale(
  context: BrowserContext,
  baseURL: string | undefined,
  locale: Locale,
): Promise<void> {
  await context.addCookies([
    { name: "bk_locale", value: locale, url: baseURL! },
  ]);
}

/**
 * Visit a state in each language and audit it. `visit` brings the page to the
 * state (navigation, sign-in is already done by the context, opening a
 * sheet); the language is a cookie, so each language is a fresh visit.
 */
async function sweep(
  page: Page,
  baseURL: string | undefined,
  visit: (locale: Locale) => Promise<void>,
  viewports: Viewport[] = STANDARD,
  state = "page",
): Promise<void> {
  const subject = audit(page);
  for (const locale of LOCALES) {
    await setLocale(page.context(), baseURL, locale);
    await page.setViewportSize(viewports[viewports.length - 1]);
    await visit(locale);
    await subject.structure(`${state} ${locale}`);
    await subject.run(`${state} ${locale}`, viewports);
  }
  subject.finish();
}

interface Account {
  email: string;
  id: string;
}

interface World {
  student: Account;
  parent: Account;
  agent: Account;
  admin: Account;
  schoolUser: Account;
  pendingSchoolUser: Account;
  applicationId: string;
  schools: Array<{ id: string; slug: string; name: string }>;
}

let world: World;

/** Sign in as an account in a fresh context. */
async function signedIn(browser: Browser, account: Account): Promise<Page> {
  const page = await newPage(browser);
  const response = await caller(page)("POST", "/api/v1/auth/login", {
    email: account.email,
    password: PASSWORD,
  });
  expect(response.status).toBe(200);
  return page;
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await newPage(browser);
  const call = caller(page);

  const register = async (
    role: string,
    first: string,
    extra: object = {},
  ): Promise<Account> => {
    const email = `e2e-a11y-${first.toLowerCase()}-${stamp()}@example.test`;
    const response = await call("POST", "/api/v1/auth/register", {
      email,
      password: PASSWORD,
      role,
      firstName: first,
      lastName: "Audit",
      ...extra,
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    await call("POST", "/api/v1/auth/logout");
    return { email, id: response.body.data.userId as string };
  };
  const login = async (account: Account) => {
    const response = await call("POST", "/api/v1/auth/login", {
      email: account.email,
      password: PASSWORD,
    });
    expect(response.status).toBe(200);
  };

  const listed = await call("GET", "/api/v1/schools?pageSize=3");
  const schools = listed.body.data.data as World["schools"];

  const student = await register("student", "Student");
  const parent = await register("parent", "Parent");
  const agent = await register("agent", "Agent");
  const schoolUser = await register("school", "School", {
    schoolId: schools[0].id,
  });
  const pendingSchoolUser = await register("school", "Pending", {
    schoolId: schools[1].id,
  });
  const adminAccount = await register("student", "Admin");
  execFileSync("pnpm", ["admin:promote", adminAccount.email], {
    stdio: "pipe",
  });

  // The administrator approves the first school's claim (the second stays
  // pending, so both states of /school and a queue for /admin/claims exist).
  await login(adminAccount);
  const claims = await call("GET", "/api/v1/admin/school-claims");
  const claimList =
    (claims.body.data as Array<{ id: string; claimant: { email: string } }>) ??
    [];
  const mine = claimList.find(
    (claim) => claim.claimant.email === schoolUser.email,
  );
  expect(mine, JSON.stringify(claims)).toBeTruthy();
  const approved = await call(
    "POST",
    `/api/v1/admin/school-claims/${mine!.id}`,
    { decision: "approve" },
  );
  expect(approved.status).toBe(200);
  await call("POST", "/api/v1/auth/logout");

  // The student saves three schools and starts an application on the first.
  await login(student);
  for (const school of schools) {
    const saved = await call("POST", "/api/v1/shortlist", {
      schoolId: school.id,
    });
    expect(saved.status).toBe(201);
  }
  const detail = await call("GET", `/api/v1/schools/${schools[0].slug}`);
  const course = detail.body.data.courses[0];
  const created = await call("POST", "/api/v1/applications", {
    courseId: course.id,
    ...(course.priceUnit === "per_week"
      ? { durationWeeks: course.minWeeks ?? 2 }
      : {}),
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const applicationId = created.body.data.id as string;
  await call("POST", `/api/v1/applications/${applicationId}/messages`, {
    body: "Hello, is there a place in March?",
  });
  const submitted = await call(
    "POST",
    `/api/v1/applications/${applicationId}/transition`,
    { status: "submitted" },
  );
  expect(submitted.status, JSON.stringify(submitted.body)).toBe(200);
  await call("POST", "/api/v1/auth/logout");

  // A parent and an agent each ask to act for the student; the student accepts.
  for (const [who, route, key] of [
    [parent, "guardianships", "guardianships"],
    [agent, "agent-links", "agent-links"],
  ] as const) {
    await login(who);
    const asked = await call("POST", `/api/v1/${route}`, {
      studentEmail: student.email,
    });
    expect(asked.status, key).toBe(200);
    await call("POST", "/api/v1/auth/logout");
    await login(student);
    const links = await call("GET", `/api/v1/${route}`);
    const pending = (
      links.body.data as Array<{ id: string; status: string }>
    ).find((link) => link.status === "pending");
    expect(pending, `a pending ${key} link`).toBeTruthy();
    const accepted = await call("POST", `/api/v1/${route}/${pending!.id}`, {
      action: "accept",
    });
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    await call("POST", "/api/v1/auth/logout");
  }

  world = {
    student,
    parent,
    agent,
    admin: adminAccount,
    schoolUser,
    pendingSchoolUser,
    applicationId,
    schools,
  };
  await page.context().close();
});

test.describe("accessibility: public pages", () => {
  test.setTimeout(240_000);

  test("home", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/");
      },
      KEY,
    );
  });

  test("schools, unfiltered and filtered", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/schools");
      },
      KEY,
      "unfiltered",
    );
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(
          "/schools?courseType=general_english&level=b1&currency=GBP&maxPrice=40000&priceUnit=per_week&minDuration=2&sort=price_asc",
        );
      },
      STANDARD,
      "filtered",
    );
  });

  test("a school page", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(`/schools/${world.schools[0].slug}`);
        await schoolReady(page);
      },
      KEY,
    );
  });

  test("a course page, and its apply sheet open", async ({ page, baseURL }) => {
    let courseHref = "";
    await page.goto(`/schools/${world.schools[0].slug}`);
    courseHref =
      (await page
        .locator('main a[href*="/courses/"]')
        .first()
        .getAttribute("href")) ?? "";
    expect(courseHref).toMatch(/\/courses\//);

    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(courseHref);
        await courseReady(page);
      },
      KEY,
      "closed",
    );

    // The sheet is the phone's way to apply: open it from the bar.
    await sweep(
      page,
      baseURL,
      async () => {
        await page.setViewportSize(PHONE);
        await page.goto(courseHref);
        await courseReady(page);
        await page.locator("[data-action-bar] button").first().click();
        await expect(page.getByRole("dialog")).toBeVisible();
      },
      [PHONE],
      "sheet open",
    );
  });

  test("how it works", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/how-it-works");
      },
      KEY,
    );
  });

  test("login and register", async ({ page, baseURL }) => {
    for (const path of ["/login", "/register"]) {
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto(path);
        },
        KEY,
        path,
      );
    }
  });

  test("register with a school role, and with errors showing", async ({
    page,
    baseURL,
  }) => {
    await sweep(
      page,
      baseURL,
      async (locale) => {
        await page.goto("/register");
        await page
          .getByLabel(locale === "ar" ? /أمثّل معهد/ : /represent a school/i)
          .check();
        await page.locator("main form button[type=submit]").click();
      },
      STANDARD,
      "register errors",
    );
  });

  test("the design system reference page", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/dev/design-system");
      },
      STANDARD,
    );
  });

  test("not found", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        const response = await page.goto("/no-such-page-here");
        expect(response?.status()).toBe(404);
      },
      KEY,
      "404",
    );
    await sweep(
      page,
      baseURL,
      async () => {
        const response = await page.goto("/schools/no-such-school");
        expect(response?.status()).toBe(404);
        // The 404 body of a school route is put on the page by script, not
        // by the first response (see docs/TASKS.md, W9): wait for it.
        await page.locator("main").waitFor();
      },
      STANDARD,
      "unknown school",
    );
  });

  test("the error notice, inside the layout and on its own", async ({
    page,
    baseURL,
  }) => {
    // The error boundary cannot be reached on purpose from a browser (see
    // the fixture), so the notice's real markup is put in a live page.
    const markup = execFileSync(
      "pnpm",
      ["exec", "tsx", "tests/e2e/fixtures/error-notice-markup.tsx"],
      { encoding: "utf8" },
    );
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/no-such-page-here");
        await page.evaluate((html) => {
          const main = document.querySelector("main");
          if (main) main.outerHTML = html;
        }, markup);
      },
      KEY,
      "error inside the layout",
    );
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/no-such-page-here");
        await page.evaluate((html) => {
          document.body.innerHTML = html;
        }, markup);
      },
      STANDARD,
      "global error",
    );
  });
});

test.describe("accessibility: compare", () => {
  test.setTimeout(240_000);

  test("zero, one and three saved schools", async ({ browser, baseURL }) => {
    // Zero: a student with nothing saved.
    const fresh = await newPage(browser);
    const email = `e2e-a11y-empty-${stamp()}@example.test`;
    const registered = await caller(fresh)("POST", "/api/v1/auth/register", {
      email,
      password: PASSWORD,
      role: "student",
      firstName: "Empty",
      lastName: "Audit",
    });
    expect(registered.status).toBe(201);
    await sweep(
      fresh,
      baseURL,
      async () => {
        await fresh.goto("/compare");
      },
      KEY,
      "zero saved",
    );

    // One saved.
    const call = caller(fresh);
    await call("POST", "/api/v1/shortlist", { schoolId: world.schools[0].id });
    await sweep(
      fresh,
      baseURL,
      async () => {
        await fresh.goto("/compare");
      },
      KEY,
      "one saved",
    );
    await fresh.context().close();

    // Four saved at 1024px: the table is wider than its box and scrolls.
    const four = await newPage(browser);
    const fourEmail = `e2e-a11y-four-${stamp()}@example.test`;
    await caller(four)("POST", "/api/v1/auth/register", {
      email: fourEmail,
      password: PASSWORD,
      role: "student",
      firstName: "Four",
      lastName: "Audit",
    });
    const schoolList = await caller(four)("GET", "/api/v1/schools?pageSize=4");
    for (const school of schoolList.body.data.data as Array<{ id: string }>) {
      await caller(four)("POST", "/api/v1/shortlist", { schoolId: school.id });
    }
    await sweep(
      four,
      baseURL,
      async () => {
        await four.goto("/compare");
      },
      [TABLET],
      "four saved",
    );
    await four.context().close();

    // Three saved (the seeded student has them).
    const page = await signedIn(browser, world.student);
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/compare");
      },
      KEY,
      "three saved",
    );
    await page.context().close();
  });
});

test.describe("accessibility: signed in", () => {
  test.setTimeout(240_000);

  for (const who of ["student", "parent", "agent"] as const) {
    test(`dashboard, ${who}`, async ({ browser, baseURL }) => {
      const page = await signedIn(browser, world[who]);
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto("/dashboard");
        },
        who === "student" ? KEY : STANDARD,
      );
      await page.context().close();
    });
  }

  test("an application, as the student", async ({ browser, baseURL }) => {
    const page = await signedIn(browser, world.student);
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(`/applications/${world.applicationId}`);
      },
      KEY,
    );
    await page.context().close();
  });

  test("a school's queue, approved and pending", async ({
    browser,
    baseURL,
  }) => {
    const approved = await signedIn(browser, world.schoolUser);
    await sweep(
      approved,
      baseURL,
      async () => {
        await approved.goto("/school");
      },
      STANDARD,
      "approved",
    );
    await approved.context().close();

    const pending = await signedIn(browser, world.pendingSchoolUser);
    await sweep(
      pending,
      baseURL,
      async () => {
        await pending.goto("/school");
      },
      STANDARD,
      "pending",
    );
    await pending.context().close();
  });

  test("an application, as the school", async ({ browser, baseURL }) => {
    const page = await signedIn(browser, world.schoolUser);
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(`/applications/${world.applicationId}`);
      },
      STANDARD,
    );
    await page.context().close();
  });

  test("the claims queue", async ({ browser, baseURL }) => {
    const page = await signedIn(browser, world.admin);
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/admin/claims");
      },
      KEY,
    );
    await page.context().close();
  });
});

test.describe("accessibility: open states", () => {
  test.setTimeout(240_000);

  test("the phone menu, signed out and signed in", async ({
    browser,
    baseURL,
  }) => {
    const anonymous = await newPage(browser);
    await sweep(
      anonymous,
      baseURL,
      async () => {
        await anonymous.setViewportSize(PHONE);
        await anonymous.goto("/");
        await anonymous.locator("header summary:visible").click();
        await expect(anonymous.locator("header details[open]")).toHaveCount(1);
      },
      [PHONE],
      "menu signed out",
    );
    await anonymous.context().close();

    const student = await signedIn(browser, world.student);
    await sweep(
      student,
      baseURL,
      async () => {
        await student.setViewportSize(PHONE);
        await student.goto("/");
        await student.locator("header summary:visible").click();
        await expect(student.locator("header details[open]")).toHaveCount(1);
      },
      [PHONE],
      "menu signed in",
    );
    await student.context().close();
  });

  test("the desktop menus: destinations, and the account menu", async ({
    browser,
    baseURL,
  }) => {
    const anonymous = await newPage(browser);
    await sweep(
      anonymous,
      baseURL,
      async () => {
        await anonymous.goto("/");
        await anonymous.locator("header nav summary").first().click();
        await expect(anonymous.locator("header details[open]")).toHaveCount(1);
      },
      [DESKTOP],
      "destinations menu",
    );
    await anonymous.context().close();

    const student = await signedIn(browser, world.student);
    await sweep(
      student,
      baseURL,
      async () => {
        await student.goto("/");
        await student
          .locator("header summary", { hasText: /Account|حسابي/ })
          .first()
          .click();
        await expect(student.locator("header details[open]")).toHaveCount(1);
      },
      [DESKTOP],
      "account menu",
    );
    await student.context().close();
  });

  test("the filter sheet on a phone", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.setViewportSize(PHONE);
        await page.goto("/schools?level=b1");
        await expect(
          page.locator('aside[data-hydrated="true"]'),
        ).toBeAttached();
        await page.locator("aside button[aria-haspopup=dialog]").click();
        await expect(page.getByRole("dialog")).toBeVisible();
      },
      [PHONE],
      "filter sheet",
    );
  });

  test("the confirm dialogs: withdraw, and a claim decision", async ({
    browser,
    baseURL,
  }) => {
    const student = await signedIn(browser, world.student);
    await sweep(
      student,
      baseURL,
      async () => {
        await student.setViewportSize(PHONE);
        await student.goto(`/applications/${world.applicationId}`);
        await student
          .getByRole("button", { name: /^(Withdraw|اسحب الطلب)$/ })
          .click();
        await expect(student.getByRole("dialog")).toBeVisible();
      },
      [PHONE, DESKTOP],
      "withdraw dialog",
    );
    await student.context().close();

    const admin = await signedIn(browser, world.admin);
    await sweep(
      admin,
      baseURL,
      async () => {
        await admin.setViewportSize(PHONE);
        await admin.goto("/admin/claims");
        const approve = admin.getByRole("button", {
          name: /^(Approve|وافق)/,
        });
        await expect(approve.first()).toBeEnabled();
        await approve.first().click();
        await expect(admin.getByRole("dialog")).toBeVisible();
      },
      [PHONE, DESKTOP],
      "claim dialog",
    );
    await admin.context().close();
  });

  test("toasts on the page, a danger one that stays", async ({
    page,
    baseURL,
  }) => {
    await sweep(
      page,
      baseURL,
      async (locale) => {
        await page.goto("/dev/design-system");
        const names = locale === "ar" ? ["نجاح", "خطأ"] : ["Success", "Danger"];
        for (const name of names) {
          const button = page.getByRole("button", { name, exact: true });
          await button.scrollIntoViewIfNeeded();
          await button.click();
        }
        await expect(page.locator("[data-toast-region] > div")).toHaveCount(2);
        await page.evaluate(() => window.scrollTo(0, 0));
      },
      STANDARD,
      "toasts",
    );
  });

  test("sign in and register with errors showing", async ({
    page,
    baseURL,
  }) => {
    for (const path of ["/login", "/register"]) {
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto(path);
          await page.locator("main form button[type=submit]").click();
          await expect(
            page.locator("[aria-invalid=true]").first(),
          ).toBeVisible();
        },
        STANDARD,
        `${path} errors`,
      );
    }
  });
});

test.describe("accessibility: signed-in catalogue pages", () => {
  test.setTimeout(240_000);

  test("search, a school and a course, as a student", async ({
    browser,
    baseURL,
  }) => {
    const page = await signedIn(browser, world.student);
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/schools");
      },
      STANDARD,
      "schools",
    );
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(`/schools/${world.schools[0].slug}`);
        await schoolReady(page);
      },
      STANDARD,
      "school",
    );
    const href = await page
      .locator('main a[href*="/courses/"]')
      .first()
      .getAttribute("href");
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(href!);
        await courseReady(page);
      },
      STANDARD,
      "course",
    );
    await page.context().close();
  });
});
