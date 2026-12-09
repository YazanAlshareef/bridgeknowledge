import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";

import {
  courseReady,
  registerStudent,
  schoolReady,
  signOut,
  tabStripBottom,
} from "./helpers";

/**
 * A school's page (W5) and its courses' pages (W6): the fact band, the
 * anchored tabs, the course and accommodation cards that lead to a course's own
 * page, and on that page the weeks, the live quote, the apply card, the phone
 * bar and its sheet.
 *
 * The seed's schools have one currency, three courses, two accommodation
 * options, no photographs and no description. `pnpm e2e:school-page add`
 * creates two more ("Zz Page ..."): a rich one (photographs, two currencies
 * and two units, eight courses, a women-only residence, a description) and a
 * bare one (nothing optional). They are removed at the end.
 */

const SEED = "thames-language-institute";
const RICH = "zz-page-rich";
const BARE = "zz-page-bare";
const LADDER = "zz-page-ladder";
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  execFileSync("pnpm", ["e2e:school-page", "add"], { stdio: "pipe" });
});
test.afterAll(() => {
  execFileSync("pnpm", ["e2e:school-page", "remove"], { stdio: "pipe" });
});

async function newPage(
  browser: Browser,
  baseURL: string | undefined,
  options: { width: number; height: number; locale?: "en" | "ar" },
): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
  });
  await context.addCookies([
    { name: "bk_locale", value: options.locale ?? "en", url: baseURL! },
  ]);
  return context.newPage();
}

async function visit(page: Page, slug: string): Promise<void> {
  await page.goto(`/schools/${slug}`);
  await schoolReady(page);
}

interface Detail {
  name: string;
  prices: { currency: string; unit: string; lowestPriceMinor: number }[];
  lessonsPerWeek: { min: number; max: number } | null;
  weeks: { min: number; max: number | null };
  minEntryLevel: string | null;
  ageRange: { min: number | null; max: number | null } | null;
  courses: { id: string; name: string }[];
  accommodations: { id: string; name: string }[];
}

async function detail(
  request: APIRequestContext,
  slug: string,
): Promise<Detail> {
  return (await (await request.get(`/api/v1/schools/${slug}`)).json()).data;
}

interface CourseApi {
  course: {
    id: string;
    slug: string;
    name: string;
    minWeeks: number;
    maxWeeks: number | null;
    priceAmountMinor: number;
    priceCurrency: string;
    priceUnit: string;
    enrolmentFeeMinor: number;
    lessonsPerWeek: number | null;
    minEnglishLevel: string | null;
  };
  accommodations: { id: string; name: string }[];
  otherCourses: { slug: string; name: string }[];
}

async function courseApi(
  request: APIRequestContext,
  school: string,
  slug: string,
): Promise<CourseApi> {
  return (
    await (
      await request.get(`/api/v1/schools/${school}/courses/${slug}`)
    ).json()
  ).data;
}

async function visitCourse(
  page: Page,
  school: string,
  slug: string,
  query = "",
): Promise<void> {
  await page.goto(`/schools/${school}/courses/${slug}${query}`);
  await courseReady(page);
}

/** The desktop apply card, and its total (the one polite live region in it). */
const applyCard = (page: Page) => page.locator("section#apply");
const totalOf = (scope: Locator) => scope.locator('[aria-live="polite"]');
const startButton = (page: Page) =>
  page.getByRole("button", { name: "Start application" });
const weeksField = (scope: Locator | Page) =>
  scope.getByLabel("Weeks", { exact: true });
const sheet = (page: Page) =>
  page.getByRole("dialog", { name: "Apply for this course" });

/** What the server stores for `weeks` of a course: tuition plus the fee once. */
const quoteMinor = (c: CourseApi["course"], weeks: number) =>
  (c.priceUnit === "per_week"
    ? c.priceAmountMinor * weeks
    : c.priceAmountMinor) + c.enrolmentFeeMinor;

/** An account to sign in with, made in its own context. */
async function makeAccount(
  browser: Browser,
  baseURL: string | undefined,
  label: string,
): Promise<string> {
  const setup = await newPage(browser, baseURL, DESKTOP);
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const email = `e2e-${label}-${stamp}@example.test`;
  await setup.goto("/register");
  await setup.getByLabel("First name").fill(label);
  await setup.getByLabel("Last name").fill("Student");
  await setup.getByLabel("Email").fill(email);
  await setup.getByLabel("Password").fill("a long enough password");
  await setup.getByRole("checkbox").check();
  await setup.getByRole("button", { name: "Create account" }).click();
  await setup.waitForURL(/\/dashboard/);
  await setup.context().close();
  return email;
}

const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(
    minor / 100,
  );

/** The hero's facts, as label -> value text. */
async function heroFacts(page: Page): Promise<Record<string, string>> {
  return page.locator("header dl").evaluate((dl) => {
    const out: Record<string, string> = {};
    for (const group of Array.from(dl.children)) {
      const label = group.querySelector("dt")?.textContent?.trim() ?? "";
      out[label] = group.querySelector("dd")?.textContent?.trim() ?? "";
    }
    return out;
  });
}

const tabs = (page: Page) =>
  page.getByRole("navigation", { name: /On this page|في هذه الصفحة/ });

test.describe("the fact band", () => {
  test("the hero's facts are the API's, for a seeded school", async ({
    page,
    request,
  }) => {
    const api = await detail(request, SEED);
    await visit(page, SEED);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(api.name);
    const facts = await heroFacts(page);

    const price = api.prices[0]!;
    expect(facts["From"]).toContain(
      money(price.lowestPriceMinor, price.currency),
    );
    expect(facts["From"]).toContain("/ week");

    const lessons = api.lessonsPerWeek!;
    expect(facts["Lessons a week"]).toBe(
      lessons.min === lessons.max
        ? String(lessons.min)
        : `${lessons.min}–${lessons.max}`,
    );
    expect(facts["Course length"]).toBe(
      `${api.weeks.min}–${api.weeks.max} weeks`,
    );
    // The seed has a course with no minimum, so the school has none.
    expect(api.minEntryLevel).toBeNull();
    expect(facts["Minimum level"]).toBe("All levels");
    expect("Ages" in facts).toBe(api.ageRange !== null);
  });

  test("a school that prices in two currencies and two units shows each line, never one winner", async ({
    page,
    request,
  }) => {
    const api = await detail(request, RICH);
    expect(api.prices).toHaveLength(3);
    await visit(page, RICH);

    const from = (await heroFacts(page))["From"]!;
    expect(from).toContain("£240.00");
    expect(from).toMatch(/£240\.00\s*\/ week/);
    expect(from).toMatch(/£900\.00\s*per course/);
    expect(from).toMatch(/SAR\s*1,200\.00\s*\/ week/);
  });

  test("the bar on a phone says which currencies, and the page carries the lines", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await visit(page, RICH);
    const bar = page.locator("[data-action-bar]");
    await expect(bar).toBeVisible();
    await expect(bar).toContainText("Prices in");
    await expect(bar).toContainText("GBP");
    await expect(bar).toContainText("SAR");
    await expect(bar).not.toContainText("£");
    await page.context().close();
  });

  test("names accreditations as the school's own claim, and never says verified", async ({
    page,
  }) => {
    await visit(page, RICH);
    await expect(
      page.locator("header").getByText("Reported by the school:"),
    ).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/\bverified\b/i);
    await expect(page.locator("main")).not.toContainText(/\bvisa approval\b/i);
  });

  test("the breadcrumb leads back through country and city", async ({
    page,
  }) => {
    await visit(page, SEED);
    const trail = page
      .locator("header")
      .getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.getByRole("link")).toHaveText([
      "All schools",
      "United Kingdom",
      "London",
    ]);
    await expect(trail.locator('[aria-current="page"]')).toHaveText(
      "Thames Language Institute",
    );
    await trail.getByRole("link", { name: "London" }).click();
    await page.waitForURL(/\/schools\?country=gb&city=london/);
  });
});

test.describe("imagery", () => {
  test("a school with no photographs shows the labelled city banner, and no picture at all", async ({
    page,
  }) => {
    await visit(page, SEED);
    await expect(
      page.getByRole("img", {
        name: /^(Illustration|Photo): London, United Kingdom/,
      }),
    ).toBeVisible();
    // The city banner may carry a decorative city photo (aria-hidden); no school picture.
    await expect(page.locator("main img:not([aria-hidden])")).toHaveCount(0);
    await expect(page.locator("#photos")).toHaveCount(0);
  });

  test("a school with photographs shows them, with their alt text, and no city banner", async ({
    page,
  }) => {
    await visit(page, RICH);
    const large = page.locator("img[data-gallery-large]");
    await expect(large).toHaveAttribute(
      "alt",
      "The school's emblem on a dark ground",
    );
    // No banner in the media slot; the city section further down may carry its own.
    await expect(
      page
        .locator("[data-vt-target='media']")
        .getByRole("img", { name: /^(Illustration|Photo): / }),
    ).toHaveCount(0);

    // A 3:2 box: the picture's frame has that shape before it loads.
    const frame = await large.evaluate((img) => {
      const box = img.parentElement!.getBoundingClientRect();
      return box.width / box.height;
    });
    expect(frame).toBeCloseTo(1.5, 1);

    const thumbs = page.getByRole("list", { name: "Choose a photo" });
    await expect(thumbs.getByRole("link")).toHaveCount(3);
    await thumbs
      .getByRole("link", { name: /Show photo 2 of 3: The app icon/ })
      .click();
    await expect(large).toHaveAttribute("alt", "The app icon, a bridge arch");
    await expect(
      thumbs.getByRole("link", { name: /photo 2 of 3/ }),
    ).toHaveAttribute("aria-current", "true");
  });
});

test.describe("the tabs", () => {
  test("a seeded school has overview, courses, accommodation and about; a bare one only the first two", async ({
    page,
  }) => {
    await visit(page, SEED);
    await expect(tabs(page).getByRole("link")).toHaveText([
      "Overview",
      "About the school",
      "Courses",
      "Accommodation",
      "Requirements",
      "Accreditation",
      "The city",
      "Questions",
    ]);

    await visit(page, BARE);
    await expect(tabs(page).getByRole("link")).toHaveText([
      "Overview",
      "Courses",
      "Requirements",
      "Accreditation",
      "The city",
      "Questions",
    ]);
    await expect(page.locator("#accommodation")).toHaveCount(0);
    await expect(page.locator("#about")).toHaveCount(0);

    await visit(page, RICH);
    await expect(tabs(page).getByRole("link")).toHaveText([
      "Photos",
      "Overview",
      "About the school",
      "Courses",
      "Accommodation",
      "Requirements",
      "Accreditation",
      "The city",
      "Questions",
    ]);
  });

  test("About comes straight after the overview, before courses, and the school's own site is linked from the header", async ({
    page,
  }) => {
    await visit(page, RICH);
    const ids = await page
      .locator("main section[id]")
      .evaluateAll((nodes) => nodes.map((node) => node.id));
    expect(ids.indexOf("about")).toBe(ids.indexOf("overview") + 1);
    expect(ids.indexOf("about")).toBeLessThan(ids.indexOf("courses"));

    const link = page
      .locator("header[data-vt-header]")
      .getByRole("link", { name: /School's own website/ });
    await expect(link).toHaveAttribute("href", "https://example.test/rich");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toContainText("(opens in a new tab)");
  });

  test("every section is a landmark named by its own h2", async ({ page }) => {
    await visit(page, RICH);
    for (const [id, name] of [
      ["photos", "Photos"],
      ["overview", "Overview"],
      ["courses", "Courses"],
      ["accommodation", "Accommodation"],
      ["about", "About the school"],
    ] as const) {
      await expect(page.locator(`section#${id}`)).toHaveAttribute(
        "aria-labelledby",
        `${id}-heading`,
      );
      await expect(
        page.getByRole("heading", { level: 2, name, exact: true }),
      ).toHaveCount(1);
    }
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  });

  for (const viewport of [DESKTOP, PHONE]) {
    test(`a tab scrolls to its section and the heading is left clear of the sticky strip at ${viewport.width}px`, async ({
      browser,
      baseURL,
    }) => {
      const page = await newPage(browser, baseURL, viewport);
      await visit(page, RICH);

      for (const [label, id] of [
        ["Courses", "courses"],
        ["Accommodation", "accommodation"],
        ["About the school", "about"],
        ["Overview", "overview"],
      ] as const) {
        await tabs(page).getByRole("link", { name: label }).click();
        await expect(page).toHaveURL(new RegExp(`#${id}$`));
        const heading = page.locator(`#${id}-heading`);
        await expect
          .poll(async () => {
            const box = await heading.boundingBox();
            return box ? box.y - (await tabStripBottom(page)) : -999;
          })
          .toBeGreaterThanOrEqual(0);
        // And the current section's tab is marked.
        await expect(
          tabs(page).getByRole("link", { name: label }),
        ).toHaveAttribute("aria-current", "true");
      }
      await page.context().close();
    });
  }

  test("tabbing through the page never leaves the focus under the sticky strip", async ({
    page,
  }) => {
    await visit(page, RICH);
    await tabs(page).getByRole("link", { name: "Courses" }).click();
    for (let step = 0; step < 24; step += 1) {
      await page.keyboard.press("Tab");
      const clearance = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement | null;
        const nav = document.querySelector(
          'main nav[aria-label="On this page"]',
        );
        // Only the page's own sections: the site header is sticky itself, and
        // a Tab past the last control wraps to the top of the document.
        if (!active || !nav || !active.closest("main section")) return null;
        return (
          active.getBoundingClientRect().top -
          nav.getBoundingClientRect().bottom
        );
      });
      if (clearance !== null) expect(clearance).toBeGreaterThanOrEqual(-1);
    }
    for (let step = 0; step < 24; step += 1) {
      await page.keyboard.press("Shift+Tab");
      const clearance = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement | null;
        const nav = document.querySelector(
          'main nav[aria-label="On this page"]',
        );
        // Only the page's own sections: the site header is sticky itself, and
        // a Tab past the last control wraps to the top of the document.
        if (!active || !nav || !active.closest("main section")) return null;
        return (
          active.getBoundingClientRect().top -
          nav.getBoundingClientRect().bottom
        );
      });
      if (clearance !== null) expect(clearance).toBeGreaterThanOrEqual(-1);
    }
  });

  test("the skip link is still the first stop", async ({ page }) => {
    await visit(page, SEED);
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Skip to content" }),
    ).toBeFocused();
  });
});

test.describe("courses and accommodation", () => {
  test("more than six courses are grouped by type, six or fewer are one list", async ({
    page,
  }) => {
    await visit(page, RICH);
    const courses = page.locator("section#courses");
    await expect(
      courses.getByRole("heading", {
        level: 3,
        name: /^General English \(3\)$/,
      }),
    ).toBeVisible();
    await expect(
      courses.getByRole("heading", {
        level: 3,
        name: /^IELTS Preparation \(2\)$/,
      }),
    ).toBeVisible();
    await expect(courses.locator("article")).toHaveCount(8);

    await visit(page, SEED);
    await expect(
      page.locator("section#courses").getByRole("heading", { level: 3 }),
    ).toHaveCount(3);
  });

  test("a course card shows its price per its unit and the enrolment fee as a once-only line", async ({
    page,
  }) => {
    await visit(page, RICH);
    const pack = page.locator("section#courses article", {
      hasText: "Summer package",
    });
    await expect(pack).toContainText(/£900\.00\s*per course/);
    await expect(pack).not.toContainText("Enrolment fee");

    const riyal = page.locator("section#courses article", {
      hasText: "riyal price",
    });
    await expect(riyal).toContainText(/SAR\s*1,200\.00\s*\/ week/);
    await expect(riyal).toContainText(/Enrolment fee SAR\s*250\.00, once/);
    await expect(riyal).not.toContainText("£");
  });

  test("accommodation says it is paid to the school, and shows each rate and unit", async ({
    page,
  }) => {
    await visit(page, RICH);
    const section = page.locator("section#accommodation");
    await expect(section).toContainText(
      "Paid to the school; not included in a course quote.",
    );
    await expect(section).toContainText("Female students only");
    await expect(
      section.locator("article", { hasText: "Women's residence" }),
    ).toContainText(/£32\.00\s*per night/);
    await expect(
      section.locator("article", { hasText: "riyal rate" }),
    ).toContainText(/SAR\s*900\.00\s*\/ week/);
  });

  test("the school page has no application form: every course leads to its own page", async ({
    page,
  }) => {
    await visit(page, RICH);
    await expect(page.locator('input[type="radio"]')).toHaveCount(0);
    await expect(page.locator("section#courses button")).toHaveCount(0);
    await expect(page.getByLabel("Duration (weeks)")).toHaveCount(0);
    const links = page.locator("section#courses article").getByRole("link", {
      name: /^View course/,
    });
    await expect(links).toHaveCount(8);
    for (const href of await links.evaluateAll((els) =>
      els.map((el) => el.getAttribute("href")),
    )) {
      expect(href).toMatch(/^\/schools\/zz-page-rich\/courses\/[a-z0-9-]+$/);
    }
    // The column beside the page says where to go, and is no form either.
    const column = page.locator("section#choose-course");
    await expect(
      column.getByRole("heading", { name: "Choose a course" }),
    ).toBeVisible();
    await expect(column.locator("button, input, select")).toHaveCount(0);
  });

  test("the course column lists the courses in the cards' grouped order", async ({
    page,
  }) => {
    await visit(page, RICH);
    const column = page.locator("section#choose-course");
    const labels = await column.locator("p.text-eyebrow").allTextContents();
    expect(labels[0]).toBe("General English");
    // The same order as the cards' group headings.
    const headings = await page.locator("section#courses h3").allTextContents();
    expect(headings.map((h) => h.replace(/ \(\d+\)$/, ""))).toEqual(labels);
    // Each course's own price, never one total.
    await expect(column).toContainText(/£900\.00\s*per course/);
    await expect(column).toContainText(/SAR\s*1,200\.00\s*\/ week/);

    // Six or fewer courses are one flat list, as on the cards.
    await visit(page, SEED);
    await expect(
      page.locator("section#choose-course p.text-eyebrow"),
    ).toHaveCount(0);
  });

  test("a card's View course goes to that course's page", async ({
    page,
    request,
  }) => {
    const api = await detail(request, SEED);
    const target = api.courses.find((c) => /IELTS/.test(c.name))!;
    await visit(page, SEED);
    await page
      .getByRole("link", { name: `View course: ${target.name}` })
      .click();
    await page.waitForURL(new RegExp(`/schools/${SEED}/courses/[a-z0-9-]+$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      target.name,
    );
  });

  test("the course links are in the tab order and each says which course", async ({
    page,
  }) => {
    await visit(page, SEED);
    const links = page.locator("section#courses article a");
    await links.first().focus();
    await page.keyboard.press("Tab");
    await expect(links.nth(1)).toBeFocused();
    for (const name of await links.evaluateAll((els) =>
      els.map((el) => el.getAttribute("aria-label")),
    )) {
      expect(name).toMatch(/^View course: \S/);
    }
  });
});

test.describe("the course page", () => {
  test("its facts are the API's", async ({ page, request }) => {
    const api = await courseApi(request, RICH, "general-20");
    const c = api.course;
    await visitCourse(page, RICH, "general-20");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.name);
    const facts = await heroFacts(page);
    expect(facts["Price"]).toContain(money(c.priceAmountMinor, "GBP"));
    expect(facts["Price"]).toContain("/ week");
    expect(facts["Lessons a week"]).toBe(String(c.lessonsPerWeek));
    expect(facts["Course length"]).toBe(`${c.minWeeks}–${c.maxWeeks} weeks`);
    expect(facts["Minimum level"]).toBe(c.minEnglishLevel);
    expect(facts["Ages"]).toContain("16");
    expect(facts["Enrolment fee"]).toContain(money(c.enrolmentFeeMinor, "GBP"));
    expect(facts["Enrolment fee"]).toContain("paid once");
    // Its own description, its school as a link, the course type as a badge.
    await expect(page.locator("main")).toContainText("Twenty lessons a week.");
    // The breadcrumb and the line under the title both link to the school.
    const schoolLinks = page.locator("header[dir]").getByRole("link", {
      name: "Zz Page Rich Academy",
      exact: true,
    });
    await expect(schoolLinks).toHaveCount(2);
    for (const link of await schoolLinks.all()) {
      await expect(link).toHaveAttribute("href", `/schools/${RICH}`);
    }
    await expect(page.locator("header[dir]")).toContainText("General English");
  });

  test("a course with no enrolment fee says none is listed, not zero", async ({
    page,
  }) => {
    await visitCourse(page, RICH, "junior");
    expect((await heroFacts(page))["Enrolment fee"]).toBe("None listed");
    await expect(page.locator("header[dir]")).not.toContainText("£0.00");
    // And its quote has no fee line.
    await expect(applyCard(page)).not.toContainText("Enrolment fee");
  });

  test("the breadcrumb leads back through country, city and the school", async ({
    page,
  }) => {
    await visitCourse(page, RICH, "general-20");
    const trail = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.getByRole("link")).toHaveText([
      "All schools",
      "United Kingdom",
      "London",
      "Zz Page Rich Academy",
    ]);
    await expect(trail.locator('[aria-current="page"]')).toHaveText(
      "General English 20",
    );
    await expect(
      trail.getByRole("link", { name: "Zz Page Rich Academy" }),
    ).toHaveAttribute("href", `/schools/${RICH}`);
  });

  test("the other courses are cards that lead to their own pages, without this one", async ({
    page,
    request,
  }) => {
    const api = await courseApi(request, RICH, "general-20");
    await visitCourse(page, RICH, "general-20");
    const section = page.locator("section#courses");
    await expect(
      section.getByRole("heading", {
        level: 2,
        name: "Other courses at this school",
      }),
    ).toBeVisible();
    await expect(section.locator("article")).toHaveCount(
      api.otherCourses.length,
    );
    await expect(section).not.toContainText("General English 20");
    const link = section.getByRole("link", {
      name: "View course: Summer package",
    });
    await expect(link).toHaveAttribute(
      "href",
      `/schools/${RICH}/courses/summer-package`,
    );
    await link.click();
    await page.waitForURL(/\/courses\/summer-package$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Summer package",
    );
  });

  test("accommodation is described as paid to the school, with a way to the school's list", async ({
    page,
  }) => {
    await visitCourse(page, RICH, "general-20");
    const section = page.locator("section#accommodation");
    await expect(section).toContainText(
      "Paid to the school; not included in a course quote.",
    );
    await expect(
      section.getByRole("link", {
        name: "See the accommodation this school lists",
      }),
    ).toHaveAttribute("href", `/schools/${RICH}#accommodation`);
  });

  test("title, description and canonical come from the course", async ({
    page,
  }) => {
    await visitCourse(page, RICH, "general-20");
    await expect(page).toHaveTitle(
      "General English 20 at Zz Page Rich Academy · Bridge Knowledge",
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Twenty lessons a week.",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/schools\/zz-page-rich\/courses\/general-20$/,
    );
    // A course with no description gets one made of what is really held.
    await visitCourse(page, RICH, "business");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /Business English at Zz Page Rich Academy, London\. Price, length and level/,
    );
  });

  test("an unknown course, another school's course and an unknown school are all the same 404", async ({
    page,
  }) => {
    for (const path of [
      `/schools/${RICH}/courses/no-such-course`,
      // "general" is the bare school's course, not this school's.
      `/schools/${RICH}/courses/general`,
      `/schools/no-such-school-anywhere/courses/general-20`,
    ]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
      await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
    }
  });
});

test.describe("the quote", () => {
  test("changing the weeks updates the total, by the same sum the server stores", async ({
    page,
    request,
  }) => {
    const c = (await courseApi(request, RICH, "general-20")).course;
    await visitCourse(page, RICH, "general-20");
    const card = applyCard(page);
    // Starts on the course's shortest length.
    await expect(weeksField(card)).toHaveValue(String(c.minWeeks));
    await expect(totalOf(card)).toContainText(
      money(quoteMinor(c, c.minWeeks), "GBP"),
    );
    await expect(card).toContainText(
      `${money(c.priceAmountMinor, "GBP")} × 2 weeks`,
    );
    await expect(card).toContainText("Enrolment fee, paid once");

    await weeksField(card).fill("10");
    await expect(totalOf(card)).toContainText(money(quoteMinor(c, 10), "GBP"));
    await expect(totalOf(card)).toContainText("Total for 10 weeks");

    // The presets set the same field.
    await card
      .getByRole("radio", { name: "4 weeks", exact: true })
      .check({ force: true });
    await expect(weeksField(card)).toHaveValue("4");
    await expect(totalOf(card)).toContainText(money(quoteMinor(c, 4), "GBP"));
    await expect(
      card.getByRole("radio", { name: "4 weeks", exact: true }),
    ).toBeChecked();
    await weeksField(card).fill("5");
    await expect(
      card.getByRole("radio", { name: "4 weeks", exact: true }),
    ).not.toBeChecked();
  });

  test("weeks outside the course's limits are explained, quote nothing, and send nothing", async ({
    page,
  }) => {
    await registerStudent(page, "Weeksbad");
    await visitCourse(page, RICH, "general-20");
    const card = applyCard(page);
    let posted = false;
    await page.route("**/api/v1/applications", (route) => {
      if (route.request().method() === "POST") posted = true;
      return route.continue();
    });

    for (const bad of ["30", "1", "", "2.5", "abc"]) {
      await weeksField(card).fill(bad);
      await expect(weeksField(card), bad).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      await expect(card, bad).toContainText("Enter whole weeks, from 2 to 24.");
      // Nothing typed asks for weeks; weeks typed outside the limits point at
      // the range above instead of telling the person to enter what they did.
      await expect(totalOf(card), bad).toContainText(
        bad === ""
          ? "Enter the weeks to see the total."
          : "Choose weeks within the range above to see the total.",
      );
      await expect(totalOf(card), bad).not.toContainText("£");
    }
    await startButton(page).click();
    // The refusal is the error summary (D-0058): it takes focus and its link
    // goes to the weeks field.
    const summary = card.getByRole("alert");
    await expect(summary).toContainText("Enter whole weeks, from 2 to 24.");
    await expect(summary).toBeFocused();
    await summary.getByRole("link").click();
    await expect(weeksField(card)).toBeFocused();
    expect(posted).toBe(false);

    // Fixing it clears the error and lets it through.
    await weeksField(card).fill("3");
    await expect(weeksField(card)).not.toHaveAttribute("aria-invalid", "true");
    await startButton(page).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]+/);
    expect(posted).toBe(true);
  });

  test("accommodation changes nothing in the total, and says it is paid to the school", async ({
    page,
    request,
  }) => {
    const api = await courseApi(request, RICH, "general-20");
    const c = api.course;
    await visitCourse(page, RICH, "general-20");
    const card = applyCard(page);
    await weeksField(card).fill("4");
    const total = money(quoteMinor(c, 4), "GBP");
    await expect(totalOf(card)).toContainText(total);
    await expect(
      card.getByRole("region", { name: "Accommodation, not in this quote" }),
    ).toHaveCount(0);

    const select = card.getByLabel("Accommodation (optional)");
    const homestay = api.accommodations.find((a) => /Homestay/.test(a.name))!;
    await select.selectOption(homestay.id);
    const block = card.getByRole("region", {
      name: "Accommodation, not in this quote",
    });
    await expect(block).toContainText("Homestay, half board");
    await expect(block).toContainText(/£190\.00\s*\/ week/);
    await expect(block).toContainText("Paid to the school");
    await expect(totalOf(card)).toContainText(total);
    // 4 weeks of it is NOT in the total either.
    await expect(totalOf(card)).not.toContainText(
      money(quoteMinor(c, 4) + 19000 * 4, "GBP"),
    );

    // Per night, and in another currency: each in its own, never summed.
    const women = api.accommodations.find((a) => /Women/.test(a.name))!;
    await select.selectOption(women.id);
    await expect(block).toContainText(/£32\.00\s*per night/);
    const flat = api.accommodations.find((a) => /riyal/.test(a.name))!;
    await select.selectOption(flat.id);
    await expect(block).toContainText(/SAR\s*900\.00\s*\/ week/);
    await expect(totalOf(card)).toContainText(total);

    await select.selectOption("");
    await expect(block).toHaveCount(0);
    await expect(totalOf(card)).toContainText(total);
  });

  test("a per-course price is the whole price, and a fixed-length course has no weeks to choose", async ({
    page,
  }) => {
    await visitCourse(page, RICH, "summer-package");
    const card = applyCard(page);
    await expect(card).toContainText("This course runs 4 weeks.");
    await expect(weeksField(card)).toHaveCount(0);
    await expect(card).toContainText("Course price, for the whole course");
    await expect(totalOf(card)).toContainText("£900.00");
    await expect(card).not.toContainText("×");
  });

  test("other currencies stay in their own: a riyal course quotes in riyals only", async ({
    page,
  }) => {
    await visitCourse(page, RICH, "ielts-riyal");
    const card = applyCard(page);
    await weeksField(card).fill("4");
    // 4 x SAR 1,200.00 + SAR 250.00
    await expect(totalOf(card)).toContainText(/SAR\s*5,050\.00/);
    // The quote itself is in riyals only (the stays in the list may be pounds).
    await expect(card.locator("dl")).not.toContainText("£");
    await expect(totalOf(card)).not.toContainText("£");
  });

  test("the application stores the quote the page showed, and the API refuses the rest", async ({
    page,
    request,
  }) => {
    await registerStudent(page, "Parity");
    const c = (await courseApi(request, RICH, "general-20")).course;
    await visitCourse(page, RICH, "general-20");
    const card = applyCard(page);
    await weeksField(card).fill("7");
    await expect(totalOf(card)).toContainText(money(quoteMinor(c, 7), "GBP"));
    await startButton(page).click();
    await page.waitForURL(/\/applications\/([0-9a-f-]+)/);
    const id = page.url().match(/\/applications\/([0-9a-f-]+)/)![1];
    // From the page itself, so the browser sends the session cookie.
    const call = (method: string, path: string, body?: unknown) =>
      page.evaluate(
        async ([m, p, b]) => {
          const response = await fetch(p as string, {
            method: m as string,
            headers: { "content-type": "application/json" },
            body: b === undefined ? undefined : JSON.stringify(b),
          });
          return { status: response.status, json: await response.json() };
        },
        [method, path, body] as const,
      );
    const storedResponse = await call("GET", `/api/v1/applications/${id}`);
    expect(storedResponse.status, JSON.stringify(storedResponse.json)).toBe(
      200,
    );
    const stored = storedResponse.json.data;
    expect(stored.quotedTotalMinor).toBe(quoteMinor(c, 7));
    expect(stored.quotedCurrency).toBe("GBP");
    expect(stored.durationWeeks).toBe(7);

    // The server's own rules, over the real API (a mobile app sees the same).
    for (const body of [
      { courseId: c.id, durationWeeks: 99 },
      { courseId: c.id, durationWeeks: 1 },
      { courseId: c.id },
    ]) {
      const response = await call("POST", "/api/v1/applications", body);
      expect(response.status, JSON.stringify(body)).toBe(422);
      const error = response.json.error;
      expect(error.code).toBe("validation_failed");
      expect(error.message).toMatch(/weeks/i);
    }
    const tooLong = await call("POST", "/api/v1/applications", {
      courseId: c.id,
      durationWeeks: 99,
    });
    expect(tooLong.json.error.message).toMatch(/2 to 24 weeks/);
  });
});

test.describe("the phone's bar and the apply sheet", () => {
  test("the bar shows the total, and Apply opens a sheet that traps focus and gives it back", async ({
    browser,
    baseURL,
    request,
  }) => {
    const c = (await courseApi(request, RICH, "general-20")).course;
    const page = await newPage(browser, baseURL, PHONE);
    await registerStudent(page, "Sheet");
    await visitCourse(page, RICH, "general-20");

    // The desktop card is not drawn on a phone; the bar is.
    await expect(applyCard(page)).toBeHidden();
    const bar = page.locator("[data-action-bar]");
    await expect(bar).toBeVisible();
    await expect(bar).toContainText(
      `${money(quoteMinor(c, 2), "GBP")} total · 2 weeks`,
    );
    const apply = bar.getByRole("button", { name: "Apply" });
    await apply.click();

    const dialog = sheet(page);
    await expect(dialog).toBeVisible();
    const inside = () =>
      dialog.evaluate((d) => d.contains(document.activeElement));
    expect(await inside()).toBe(true);
    // A modal dialog makes the page behind inert: Tab and Shift+Tab never put
    // focus on anything in it. (Past the last control the browser may move to
    // its own chrome, which leaves nothing focused in the page; the next press
    // comes back into the sheet.)
    const onPageBehind = () =>
      page.evaluate(() => {
        const active = document.activeElement;
        return (
          !!active && active !== document.body && !active.closest("dialog")
        );
      });
    let visitedInside = 0;
    for (const key of ["Tab", "Shift+Tab"] as const) {
      for (let i = 0; i < 14; i += 1) {
        await page.keyboard.press(key);
        expect(await onPageBehind(), `${key} ${i}`).toBe(false);
        if (await inside()) visitedInside += 1;
      }
    }
    // It reached the sheet's controls (close, weeks, presets, stay, action).
    expect(visitedInside).toBeGreaterThanOrEqual(8);

    // The same controls, and the total follows.
    await weeksField(dialog).fill("4");
    await expect(totalOf(dialog)).toContainText(money(quoteMinor(c, 4), "GBP"));

    // Escape closes it, focus returns to the button, and the bar kept the weeks.
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(apply).toBeFocused();
    await expect(bar).toContainText(
      `${money(quoteMinor(c, 4), "GBP")} total · 4 weeks`,
    );

    // Reopened, it still has them, and Start application submits.
    await apply.click();
    await expect(weeksField(dialog)).toHaveValue("4");
    await dialog.getByRole("button", { name: "Start application" }).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]+/);
    await page.context().close();
  });

  test("the close button and the backdrop close it too", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await registerStudent(page, "Sheetclose");
    await visitCourse(page, RICH, "general-20");
    const apply = page.locator("[data-action-bar]").getByRole("button", {
      name: "Apply",
    });
    await apply.click();
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(sheet(page)).toBeHidden();
    await expect(apply).toBeFocused();
    await apply.click();
    await page.mouse.click(195, 40);
    await expect(sheet(page)).toBeHidden();
    await page.context().close();
  });

  test("a school page's bar leads to its courses, and a course page's bar is gone at 1024", async ({
    browser,
    baseURL,
    request,
  }) => {
    const api = await detail(request, SEED);
    const phone = await newPage(browser, baseURL, PHONE);
    await visit(phone, SEED);
    const bar = phone.locator("[data-action-bar]");
    await expect(bar).toBeVisible();
    await expect(bar).toContainText("From");
    await expect(bar).toContainText(
      money(api.prices[0]!.lowestPriceMinor, api.prices[0]!.currency),
    );
    await expect(bar).toContainText("/ week");
    await bar.getByRole("link", { name: "Choose a course" }).click();
    await expect(phone).toHaveURL(/#courses$/);
    await expect(
      phone.getByRole("heading", { level: 2, name: "Courses" }),
    ).toBeInViewport();
    await phone.context().close();

    const wide = await newPage(browser, baseURL, { width: 1024, height: 800 });
    await visitCourse(wide, RICH, "general-20");
    await expect(wide.locator("[data-action-bar]")).toBeHidden();
    await expect(applyCard(wide)).toBeVisible();
    await wide.context().close();
  });

  test("it shows at 768 on a course page and reserves room", async ({
    browser,
    baseURL,
  }) => {
    const tablet = await newPage(browser, baseURL, {
      width: 768,
      height: 1024,
    });
    await registerStudent(tablet, "Tabletbar");
    await visitCourse(tablet, RICH, "general-20");
    await expect(tablet.locator("[data-action-bar]")).toBeVisible();
    expect(
      await tablet.evaluate(() =>
        parseFloat(getComputedStyle(document.body).paddingBottom),
      ),
    ).toBeGreaterThanOrEqual(80);
    await tablet.context().close();
  });

  test("a signed-out visitor chooses weeks and accommodation, signs in, and comes back to the open sheet with them", async ({
    browser,
    baseURL,
    request,
  }) => {
    const api = await courseApi(request, RICH, "general-20");
    const c = api.course;
    const homestay = api.accommodations.find((a) => /Homestay/.test(a.name))!;
    const email = await makeAccount(browser, baseURL, "Carry");

    const page = await newPage(browser, baseURL, PHONE);
    await visitCourse(page, RICH, "general-20");
    await page
      .locator("[data-action-bar]")
      .getByRole("button", { name: "Apply" })
      .click();
    const dialog = sheet(page);
    await weeksField(dialog).fill("6");
    await dialog
      .getByLabel("Accommodation (optional)")
      .selectOption(homestay.id);
    // Signed out: the primary action is a link to sign in, not Start.
    await expect(
      dialog.getByRole("button", { name: "Start application" }),
    ).toHaveCount(0);
    await dialog.getByRole("link", { name: "Sign in to apply" }).click();
    await page.waitForURL(/\/login\?next=/);
    const next = new URL(page.url()).searchParams.get("next")!;
    expect(next).toBe(
      `/schools/${RICH}/courses/general-20?weeks=6&accommodation=${homestay.id}&apply=1`,
    );

    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(new RegExp(`/courses/general-20\\?`));
    await courseReady(page);

    // The sheet is open with their choices, and the total is theirs.
    await expect(dialog).toBeVisible();
    await expect(weeksField(dialog)).toHaveValue("6");
    await expect(dialog.getByLabel("Accommodation (optional)")).toHaveValue(
      homestay.id,
    );
    await expect(totalOf(dialog)).toContainText(money(quoteMinor(c, 6), "GBP"));
    await expect(
      dialog.getByRole("region", { name: "Accommodation, not in this quote" }),
    ).toBeVisible();
    // Signed in now, so Start is offered, and the one-off `apply=1` is spent.
    await expect(
      dialog.getByRole("button", { name: "Start application" }),
    ).toBeVisible();
    await expect
      .poll(() => new URL(page.url()).searchParams.has("apply"))
      .toBe(false);
    expect(new URL(page.url()).searchParams.get("weeks")).toBe("6");

    await dialog.getByRole("button", { name: "Start application" }).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]+/);
    await page.context().close();
  });

  test("on a desktop the choice comes back in the card, with no sheet, and bad values are ignored", async ({
    browser,
    baseURL,
    request,
  }) => {
    const api = await courseApi(request, RICH, "general-20");
    const other = await detail(request, BARE);
    const homestay = api.accommodations.find((a) => /Homestay/.test(a.name))!;
    const email = await makeAccount(browser, baseURL, "Carrydesk");

    const page = await newPage(browser, baseURL, DESKTOP);
    await visitCourse(page, RICH, "general-20");
    await weeksField(applyCard(page)).fill("9");
    await applyCard(page)
      .getByLabel("Accommodation (optional)")
      .selectOption(homestay.id);
    await applyCard(page)
      .getByRole("link", { name: "Sign in to apply" })
      .click();
    await page.waitForURL(/\/login\?next=/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(new RegExp(`/courses/general-20\\?`));
    await courseReady(page);
    await expect(weeksField(applyCard(page))).toHaveValue("9");
    await expect(
      applyCard(page).getByLabel("Accommodation (optional)"),
    ).toHaveValue(homestay.id);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Weeks outside the course, an accommodation from elsewhere, junk: ignored.
    for (const query of [
      "?weeks=99",
      "?weeks=1",
      "?weeks=2.5",
      `?accommodation=${other.accommodations[0]?.id ?? "x"}`,
      "?accommodation=not-an-id&weeks=abc",
    ]) {
      await visitCourse(page, RICH, "general-20", query);
      await expect(weeksField(applyCard(page)), query).toHaveValue("2");
      await expect(
        applyCard(page).getByLabel("Accommodation (optional)"),
        query,
      ).toHaveValue("");
    }
    await page.context().close();
  });
});

test.describe("the application's errors", () => {
  /** Answer the application POST with `status` and `body`, or abort it. */
  async function forcePost(
    page: Page,
    answer: () => { status: number; body: unknown } | "abort",
  ) {
    await page.route("**/api/v1/applications", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const next = answer();
      if (next === "abort") return route.abort();
      return route.fulfill({
        status: next.status,
        contentType: "application/json",
        body: JSON.stringify(next.body),
      });
    });
  }

  test("a failed request is explained in English in English, and in Arabic in Arabic", async ({
    page,
    baseURL,
  }) => {
    await registerStudent(page, "Panelerr");
    await visitCourse(page, SEED, "general-english");
    let reply: { status: number; body: unknown } | "abort" = {
      status: 500,
      body: { error: { code: "internal", message: "boom from the server" } },
    };
    await forcePost(page, () => reply);
    const alert = applyCard(page).getByRole("alert");

    await startButton(page).click();
    await expect(alert).toContainText(
      "Could not start the application. Try again in a moment.",
    );
    await expect(alert).not.toContainText("boom");
    // The button is usable again.
    await expect(startButton(page)).not.toHaveAttribute("aria-busy", "true");

    reply = "abort";
    await startButton(page).click();
    await expect(alert).toContainText(
      "Could not reach the server. Check your connection.",
    );

    // The same failures, in Arabic.
    await page
      .context()
      .addCookies([{ name: "bk_locale", value: "ar", url: baseURL! }]);
    await page.reload();
    await courseReady(page);
    reply = {
      status: 500,
      body: { error: { code: "internal", message: "boom from the server" } },
    };
    const start = page.getByRole("button", { name: "قدّم طلبك" });
    await start.click();
    await expect(alert).toContainText(
      "ما قدرنا نبدأ الطلب. جرّب مرة ثانية بعد شوي.",
    );
    await expect(alert).not.toContainText("boom");
    reply = "abort";
    await start.click();
    await expect(alert).toContainText(
      "ما قدرنا نوصل للخادم. تأكد من اتصالك بالإنترنت.",
    );
  });

  test("a forced 403, 422, 429 and 404 are each shown in Arabic on an Arabic page, never as the server's English", async ({
    browser,
    baseURL,
  }) => {
    // Register in English (the form's labels), then read the page in Arabic.
    const page = await newPage(browser, baseURL, DESKTOP);
    await registerStudent(page, "Arerr");
    await page
      .context()
      .addCookies([{ name: "bk_locale", value: "ar", url: baseURL! }]);
    await visitCourse(page, RICH, "general-20");
    let reply: { status: number; body: unknown } = {
      status: 403,
      body: {
        error: {
          code: "forbidden",
          message: "Choose the student you are applying for.",
        },
      },
    };
    await forcePost(page, () => reply);
    const alert = applyCard(page).getByRole("alert");
    const start = page.getByRole("button", { name: "قدّم طلبك" });

    await start.click();
    await expect(alert).toContainText(
      "هذا الحساب ما يقدر يقدّم هنا. تأكد من الشخص اللي تقدّم عنه.",
    );
    await expect(alert).not.toContainText("Choose the student");

    reply = {
      status: 422,
      body: {
        error: {
          code: "validation_failed",
          message: "This course runs 2 to 24 weeks; 99 is outside that.",
          // The reason and the limits come from the server, so the Arabic
          // names this course's weeks and nothing else.
          details: { reason: "weeks_out_of_range", minWeeks: 2, maxWeeks: 24 },
        },
      },
    };
    await start.click();
    // The allowed weeks, in Arabic, from the course's own limits.
    await expect(alert).toContainText("من 2 إلى 24 أسبوعًا");
    await expect(alert).not.toContainText("This course runs");

    reply = {
      status: 429,
      body: { error: { code: "rate_limited", message: "Too many requests." } },
    };
    await start.click();
    await expect(alert).toContainText(
      "محاولات كثيرة. انتظر شوي وجرّب مرة ثانية.",
    );
    await expect(alert).not.toContainText("Too many");

    reply = {
      status: 404,
      body: { error: { code: "not_found", message: "Course not found." } },
    };
    await start.click();
    await expect(alert).toContainText("هذي الدورة أو السكن ما عاد معروض.");
    await expect(alert).not.toContainText("Course not found");
    await page.context().close();
  });

  test("in English a forced 422 and 403 show the server's own specific sentence", async ({
    page,
  }) => {
    await registerStudent(page, "Enerr");
    await visitCourse(page, RICH, "general-20");
    let reply: { status: number; body: unknown } = {
      status: 422,
      body: {
        error: {
          code: "validation_failed",
          message: "This course runs 2 to 24 weeks; 99 is outside that.",
        },
      },
    };
    await forcePost(page, () => reply);
    const alert = applyCard(page).getByRole("alert");
    await startButton(page).click();
    await expect(alert).toContainText(
      "This course runs 2 to 24 weeks; 99 is outside that.",
    );
    reply = {
      status: 403,
      body: {
        error: {
          code: "forbidden",
          message: "Choose the student you are applying for.",
        },
      },
    };
    await startButton(page).click();
    await expect(alert).toContainText(
      "Choose the student you are applying for.",
    );
  });

  test("an ended session offers a link to sign in, back to this course with the choice", async ({
    page,
  }) => {
    await registerStudent(page, "Ended");
    await visitCourse(page, RICH, "general-20");
    await forcePost(page, () => ({
      status: 401,
      body: { error: { code: "unauthenticated", message: "x" } },
    }));
    await weeksField(applyCard(page)).fill("5");
    await startButton(page).click();
    const alert = applyCard(page).getByRole("alert");
    await expect(alert).toContainText("Your session has ended.");
    const href = await alert
      .getByRole("link", { name: "Sign in" })
      .getAttribute("href");
    expect(decodeURIComponent(href!)).toBe(
      `/login?next=/schools/${RICH}/courses/general-20?weeks=5&apply=1`,
    );
  });
});

test.describe("layout", () => {
  for (const locale of ["en", "ar"] as const) {
    for (const width of [390, 320]) {
      test(`no horizontal overflow at ${width}px in ${locale}`, async ({
        browser,
        baseURL,
      }) => {
        const page = await newPage(browser, baseURL, {
          width,
          height: 800,
          locale,
        });
        const paths = [
          ...[SEED, RICH, BARE].map((slug) => `/schools/${slug}`),
          `/schools/${SEED}/courses/general-english`,
          `/schools/${RICH}/courses/general-20`,
          `/schools/${RICH}/courses/summer-package`,
          `/schools/${RICH}/courses/ielts-riyal`,
          `/schools/${BARE}/courses/general`,
        ];
        for (const path of paths) {
          await page.goto(path);
          if (path.includes("/courses/")) await courseReady(page);
          else await schoolReady(page);
          await expect
            .poll(
              () =>
                page.evaluate(
                  () =>
                    document.documentElement.scrollWidth -
                    document.documentElement.clientWidth,
                ),
              { message: `${path} at ${width}px in ${locale}` },
            )
            .toBeLessThanOrEqual(0);
        }
        await page.context().close();
      });

      test(`the open sheet fits at ${width}px in ${locale}, with the longest accommodation text`, async ({
        browser,
        baseURL,
      }) => {
        const page = await newPage(browser, baseURL, {
          width,
          height: 700,
          locale,
        });
        await page.goto(`/schools/${RICH}/courses/general-20`);
        await courseReady(page);
        await page
          .locator("[data-action-bar]")
          .getByRole("link", { name: /Sign in to apply|سجّل دخولك للتقديم/ })
          .or(
            page
              .locator("[data-action-bar]")
              .getByRole("button", { name: /^(Apply|قدّم)$/ }),
          )
          .first()
          .click();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await dialog.locator("select").last().selectOption({ index: 3 });
        expect(
          await dialog.evaluate((d) => d.scrollWidth - d.clientWidth),
        ).toBeLessThanOrEqual(0);
        expect(
          await page.evaluate(
            () =>
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
          ),
        ).toBeLessThanOrEqual(0);
        await page.context().close();
      });
    }
  }

  test("the Arabic course page is right to left, with Arabic labels, facts and quote", async ({
    browser,
    baseURL,
    request,
  }) => {
    const api = await courseApi(request, RICH, "general-20");
    const page = await newPage(browser, baseURL, { ...DESKTOP, locale: "ar" });
    await visitCourse(page, RICH, "general-20");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const facts = await heroFacts(page);
    expect(Object.keys(facts)).toContain("السعر");
    expect(Object.keys(facts)).toContain("رسوم التسجيل");
    expect(Object.keys(facts)).toContain("مدة الدورة");
    const card = applyCard(page);
    await expect(
      card.getByRole("heading", { name: "قدّم على هذي الدورة" }),
    ).toBeVisible();
    await expect(card.getByLabel("عدد الأسابيع", { exact: true })).toHaveValue(
      String(api.course.minWeeks),
    );
    await expect(card).toContainText("الإجمالي لمدة");
    // An option is the stay's name alone, isolated: a price in it was clipped
    // in the narrow card, and the price shows under the quote once chosen.
    const option = await card
      .locator("select option:not([value=''])")
      .first()
      .textContent();
    expect(option).toMatch(/^\u2068[^\u2069]+\u2069$/);
    expect(option).not.toMatch(/\d/);
    await expect(page.locator("main")).not.toContainText("—");
    await page.context().close();
  });
});

test.describe("the review fixes", () => {
  test("weeks typed in Arabic digits are carried through sign in, and select the matching chip", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, { ...DESKTOP, locale: "ar" });
    await visitCourse(page, RICH, "general-20");
    const card = applyCard(page);
    await card.getByLabel("عدد الأسابيع", { exact: true }).fill("٨");
    // The 8-week total is shown, and the matching chip is selected.
    await expect(card).toContainText("الإجمالي لمدة 8 أسابيع");
    await expect(card.getByRole("radio", { name: "8 أسابيع" })).toBeChecked();
    const href = await card
      .getByRole("link", { name: "سجّل دخولك للتقديم" })
      .getAttribute("href");
    expect(decodeURIComponent(href!)).toBe(
      `/login?next=/schools/${RICH}/courses/general-20?weeks=8&apply=1`,
    );
    await page.context().close();
  });

  for (const size of [
    { width: 390, height: 844 },
    { width: 375, height: 667 },
  ]) {
    test(`the sheet's total is in view at ${size.width}x${size.height}, and follows a tap on a length`, async ({
      browser,
      baseURL,
      request,
    }) => {
      const c = (await courseApi(request, RICH, "general-20")).course;
      const page = await newPage(browser, baseURL, size);
      await visitCourse(page, RICH, "general-20");
      await page
        .locator("[data-action-bar]")
        .getByRole("button", { name: "Apply" })
        .click();
      const dialog = sheet(page);
      await expect(dialog).toBeVisible();
      const total = totalOf(dialog);
      await expect(total).toBeInViewport({ ratio: 1 });
      await expect(total).toContainText(money(quoteMinor(c, 2), "GBP"));
      await dialog.getByRole("radio", { name: "8 weeks", exact: true }).check({
        force: true,
      });
      await expect(total).toContainText(money(quoteMinor(c, 8), "GBP"));
      await expect(total).toBeInViewport({ ratio: 1 });
      // Exactly one polite live region in the sheet (no second copy in the body).
      await expect(dialog.locator('[aria-live="polite"]')).toHaveCount(1);
      await page.context().close();
    });
  }

  test("a stale error goes when the weeks, the accommodation or the student change", async ({
    page,
    request,
  }) => {
    const api = await courseApi(request, RICH, "general-20");
    await registerStudent(page, "Stale");
    await visitCourse(page, RICH, "general-20");
    await page.route("**/api/v1/applications", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "internal", message: "x" } }),
          })
        : route.continue(),
    );
    const alert = applyCard(page).getByRole("alert");
    await startButton(page).click();
    await expect(alert).toBeVisible();
    await weeksField(applyCard(page)).fill("5");
    await expect(alert).toHaveCount(0);

    await startButton(page).click();
    await expect(alert).toBeVisible();
    await applyCard(page)
      .getByLabel("Accommodation (optional)")
      .selectOption(api.accommodations[0]!.id);
    await expect(alert).toHaveCount(0);
  });

  test("a price that moved is shown as the new total and asked again, with what was confirmed sent each time", async ({
    page,
  }) => {
    await registerStudent(page, "Moved");
    await visitCourse(page, RICH, "general-20");
    const bodies: Array<Record<string, unknown>> = [];
    let call = 0;
    await page.route("**/api/v1/applications", (route) => {
      if (route.request().method() !== "POST") return route.continue();
      bodies.push(route.request().postDataJSON());
      call += 1;
      if (call === 1) {
        return route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "conflict",
              message: "The price has changed since you last saw it.",
              details: {
                reason: "quote_changed",
                quote: { totalMinor: 58000 },
                course: {
                  priceAmountMinor: 26000,
                  priceCurrency: "GBP",
                  priceUnit: "per_week",
                  enrolmentFeeMinor: 6000,
                  minWeeks: 2,
                  maxWeeks: 24,
                },
              },
            },
          }),
        });
      }
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "internal", message: "x" } }),
      });
    });
    const card = applyCard(page);
    await expect(totalOf(card)).toContainText("£540.00");
    await startButton(page).click();

    // The new total is on screen, with a message that says why.
    await expect(totalOf(card)).toContainText("£580.00");
    await expect(card.getByRole("alert")).toContainText(
      "The price has changed since you opened this page",
    );
    // What was confirmed first was the old figure, never a price field.
    expect(bodies[0]).toMatchObject({
      durationWeeks: 2,
      expectedTotalMinor: 54000,
      expectedCurrency: "GBP",
    });
    expect(Object.keys(bodies[0]!).sort()).toEqual(
      [
        "courseId",
        "durationWeeks",
        "expectedCurrency",
        "expectedTotalMinor",
      ].sort(),
    );

    // Pressing again confirms the new figure.
    await startButton(page).click();
    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[1]).toMatchObject({
      expectedTotalMinor: 58000,
      expectedCurrency: "GBP",
    });
  });

  test("a request for the sheet made at a wide width does not open it on a later resize", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, DESKTOP);
    await visitCourse(page, RICH, "general-20", "?apply=1");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForTimeout(400);
    await expect(sheet(page)).toBeHidden();

    // Opened on a phone, then widened and narrowed again: closed, not reopened.
    await page
      .locator("[data-action-bar]")
      .getByRole("button", { name: "Apply" })
      .click();
    await expect(sheet(page)).toBeVisible();
    await page.setViewportSize(DESKTOP);
    await expect(sheet(page)).toBeHidden();
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForTimeout(400);
    await expect(sheet(page)).toBeHidden();
    await page.context().close();
  });

  test("a sheet that opened itself after sign in gives focus to the Apply button when it closes", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await visitCourse(page, RICH, "general-20", "?weeks=4&apply=1");
    await expect(sheet(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
    await expect(
      page.locator("[data-action-bar]").getByRole("button", { name: "Apply" }),
    ).toBeFocused();
    await page.context().close();
  });

  test("the apply card comes before the other courses in the document, so Tab reaches it first", async ({
    page,
  }) => {
    await visitCourse(page, RICH, "general-20");
    const before = await page.evaluate(() => {
      const card = document.querySelector("section#apply")!;
      const others = document.querySelector("section#courses")!;
      return Boolean(
        card.compareDocumentPosition(others) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });
    expect(before).toBe(true);
    // And the weeks field is the first control Tab reaches after the course's
    // own content, before any "View course" link.
    await page.locator("section#accommodation a").focus();
    await page.keyboard.press("Tab");
    await expect(weeksField(applyCard(page))).toBeFocused();
  });
});

test.describe("round two review fixes", () => {
  for (const size of [
    { width: 1280, height: 720 },
    { width: 1366, height: 768 },
    { width: 1440, height: 900 },
  ]) {
    test(`the apply button is fully reachable at ${size.width}x${size.height}, with a stay chosen and after a price change`, async ({
      browser,
      baseURL,
      request,
    }) => {
      const api = await courseApi(request, RICH, "general-20");
      const page = await newPage(browser, baseURL, size);
      await registerStudent(page, `Reach${size.width}`);
      await visitCourse(page, RICH, "general-20");
      const card = applyCard(page);

      // The card is as tall as its content and is not a scroll container: a
      // clipped button inside an inner scroll was the fault.
      const clipped = await card.evaluate((section) => {
        for (
          let el: Element | null = section;
          el && el !== document.body;
          el = el.parentElement
        ) {
          const overflowY = getComputedStyle(el).overflowY;
          if (
            (overflowY === "auto" || overflowY === "scroll") &&
            el.scrollHeight > el.clientHeight
          ) {
            return true;
          }
        }
        return false;
      });
      expect(clipped).toBe(false);

      await card
        .getByLabel("Accommodation (optional)")
        .selectOption(api.accommodations[0]!.id);
      const start = startButton(page);
      await start.scrollIntoViewIfNeeded();
      await expect(start).toBeInViewport({ ratio: 1 });

      // After a 409 the error panel is added above the button: both in view.
      await page.route("**/api/v1/applications", (route) =>
        route.request().method() === "POST"
          ? route.fulfill({
              status: 409,
              contentType: "application/json",
              body: JSON.stringify({
                error: {
                  code: "conflict",
                  message: "The price has changed since you last saw it.",
                  details: {
                    reason: "quote_changed",
                    quote: { totalMinor: 58000 },
                    course: {
                      priceAmountMinor: 26000,
                      priceCurrency: "GBP",
                      priceUnit: "per_week",
                      enrolmentFeeMinor: 6000,
                      minWeeks: 2,
                      maxWeeks: 24,
                    },
                  },
                },
              }),
            })
          : route.continue(),
      );
      await start.click();
      const alert = card.getByRole("alert");
      await expect(alert).toBeVisible();
      await start.scrollIntoViewIfNeeded();
      await expect(start).toBeInViewport({ ratio: 1 });
      await expect(alert).toBeInViewport({ ratio: 1 });
      await page.context().close();
    });
  }

  test("the Arabic default total reads with the oblique dual, 'لمدة أسبوعين'", async ({
    browser,
    baseURL,
    request,
  }) => {
    const api = await courseApi(request, RICH, "general-20");
    expect(api.course.minWeeks).toBe(2);
    const page = await newPage(browser, baseURL, { ...DESKTOP, locale: "ar" });
    await visitCourse(page, RICH, "general-20");
    await expect(totalOf(applyCard(page))).toContainText(
      "الإجمالي لمدة أسبوعين",
    );
    await expect(totalOf(applyCard(page))).not.toContainText("أسبوعان");
    await page.context().close();
  });

  test("the Arabic phone bar keeps its weeks and separator together without JavaScript", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: PHONE,
    });
    await context.addCookies([
      { name: "bk_locale", value: "ar", url: baseURL! },
    ]);
    const page = await context.newPage();
    await page.goto(`${baseURL}/schools/${SEED}/courses/general-english`);
    const spans = page.locator("[data-action-bar] p span.whitespace-nowrap");
    await expect(spans).toHaveCount(2);
    // The separator is the start of the second piece, never the end of the first.
    expect((await spans.nth(0).textContent())!.trim().endsWith("·")).toBe(
      false,
    );
    expect((await spans.nth(1).textContent())!.trim().startsWith("·")).toBe(
      true,
    );
    await context.close();
  });

  test("an accreditation name is never split across lines on a phone", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, {
      ...PHONE,
      locale: "ar",
    });
    await visitCourse(page, RICH, "general-20");
    const names = page.locator("header[dir] span.inline-block:has(> bdi)");
    expect(await names.count()).toBeGreaterThan(0);
    for (const box of await names.evaluateAll((els) =>
      els.map((el) => el.getClientRects().length),
    )) {
      // One client rect: the name sits on one line.
      expect(box).toBe(1);
    }
    await page.context().close();
  });
});

test.describe("the course page without JavaScript", () => {
  test("nothing looks live and does nothing, and signing in is a link", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: PHONE,
    });
    const page = await context.newPage();
    await page.goto(`${baseURL}/schools/${SEED}/courses/general-english`);
    await expect(page.getByRole("button", { name: /Apply|Start/ })).toHaveCount(
      0,
    );
    const link = page
      .locator("[data-action-bar]")
      .getByRole("link", { name: "Sign in to apply" });
    await expect(link).toBeVisible();
    await link.click();
    await page.waitForURL(/\/login\?next=/);
    await context.close();
  });
});

test.describe("the phone's action bar", () => {
  test("the footer can be scrolled clear of the bar", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await visit(page, SEED);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const covered = await page.evaluate(() => {
      const bar = document.querySelector("[data-action-bar]")!;
      const footer = document.querySelector("footer")!;
      return (
        footer.getBoundingClientRect().bottom >
        bar.getBoundingClientRect().top + 1
      );
    });
    // The footer ends above the bar: the reserved room did its job.
    expect(covered).toBe(false);
    await page.context().close();
  });

  for (const width of [390, 768]) {
    test(`the footer can be scrolled clear of the bar on a course page at ${width}px`, async ({
      browser,
      baseURL,
    }) => {
      const page = await newPage(browser, baseURL, { width, height: 900 });
      await visitCourse(page, RICH, "general-20");
      await expect(page.locator("[data-action-bar]")).toBeVisible();
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      const gap = await page.evaluate(() => {
        const bar = document.querySelector("[data-action-bar]")!;
        const footer = document.querySelector("footer")!;
        return (
          bar.getBoundingClientRect().top -
          footer.getBoundingClientRect().bottom
        );
      });
      // The footer ends at or above the bar's top edge.
      expect(gap).toBeGreaterThanOrEqual(-1);
      await page.context().close();
    });
  }
});

test.describe("school page layout", () => {
  for (const locale of ["en", "ar"] as const) {
    for (const width of [390, 320]) {
      test(`no horizontal overflow at ${width}px in ${locale}`, async ({
        browser,
        baseURL,
      }) => {
        const page = await newPage(browser, baseURL, {
          width,
          height: 800,
          locale,
        });
        for (const slug of [SEED, RICH, BARE]) {
          await page.goto(`/schools/${slug}`);
          await schoolReady(page);
          await expect
            .poll(
              () =>
                page.evaluate(
                  () =>
                    document.documentElement.scrollWidth -
                    document.documentElement.clientWidth,
                ),
              { message: `${slug} at ${width}px in ${locale}` },
            )
            .toBeLessThanOrEqual(0);
        }
        await page.context().close();
      });
    }
  }

  test("the Arabic page is right to left, with Arabic tabs, facts and labels", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, { ...DESKTOP, locale: "ar" });
    await visit(page, RICH);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(tabs(page).getByRole("link")).toHaveText([
      "الصور",
      "نظرة عامة",
      "عن المعهد",
      "الدورات",
      "السكن",
      "الشروط",
      "الاعتمادات",
      "المدينة",
      "أسئلة",
    ]);
    const facts = await heroFacts(page);
    expect(Object.keys(facts)).toContain("تبدأ من");
    expect(Object.keys(facts)).toContain("مدة الدورة");
    await expect(page.locator("main")).not.toContainText("—");
    await page.context().close();
  });
});

test.describe("metadata", () => {
  test("title, description, canonical and Open Graph come from the school's own fields", async ({
    page,
  }) => {
    await visit(page, RICH);
    await expect(page).toHaveTitle(
      "Zz Page Rich Academy, London · Bridge Knowledge",
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /fixture school with photographs/,
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/schools\/zz-page-rich$/,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Zz Page Rich Academy, London",
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /\/icon\.svg$/,
    );

    // A school with no summary gets a description made of what is really held.
    await visit(page, BARE);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /Zz Page Bare School in London, United Kingdom\. 1 course/,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
  });

  test("an unknown school is the designed 404", async ({ page }) => {
    const response = await page.goto("/schools/no-such-school-anywhere");
    expect(response?.status()).toBe(404);
  });
});

const SHORT = { width: 1280, height: 560 };

/** Tab (up to `max` times) until `locator` has focus; false if it never does. */
async function tabTo(
  page: Page,
  locator: ReturnType<Page["locator"]>,
  max = 90,
): Promise<boolean> {
  for (let step = 0; step < max; step += 1) {
    await page.keyboard.press("Tab");
    const focused = await locator.evaluate(
      (el) => el === document.activeElement,
    );
    if (focused) return true;
  }
  return false;
}

/** Is the element's whole box inside the viewport? */
async function insideViewport(locator: ReturnType<Page["locator"]>) {
  return locator.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return (
      box.top >= 0 &&
      box.bottom <= window.innerHeight &&
      box.left >= 0 &&
      box.right <= window.innerWidth
    );
  });
}

test.describe("the bar up to the desktop layout", () => {
  test("it shows at 768 and reserves room, and is gone with the room at 1024", async ({
    browser,
    baseURL,
  }) => {
    const tablet = await newPage(browser, baseURL, {
      width: 768,
      height: 1024,
    });
    await visit(tablet, SEED);
    await expect(tablet.locator("[data-action-bar]")).toBeVisible();
    expect(
      await tablet.evaluate(() =>
        parseFloat(getComputedStyle(document.body).paddingBottom),
      ),
    ).toBeGreaterThanOrEqual(80);
    await tablet.context().close();

    const desktop = await newPage(browser, baseURL, {
      width: 1024,
      height: 800,
    });
    await visit(desktop, SEED);
    await expect(desktop.locator("[data-action-bar]")).toBeHidden();
    expect(
      await desktop.evaluate(() =>
        parseFloat(getComputedStyle(document.body).paddingBottom),
      ),
    ).toBe(0);
    await desktop.context().close();
  });
});

test.describe("the tab strip on a phone", () => {
  test("the current tab is scrolled into view without moving the page", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await visit(page, RICH);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(
      tabs(page).getByRole("link", { name: "Questions" }),
    ).toHaveAttribute("aria-current", "true");
    const fits = await tabs(page).evaluate((nav) => {
      const link = nav.querySelector('a[aria-current="true"]')!;
      const list = nav.querySelector("ul")!;
      const l = link.getBoundingClientRect();
      const u = list.getBoundingClientRect();
      return l.left >= u.left - 1 && l.right <= u.right + 1;
    });
    expect(fits).toBe(true);
    await page.context().close();
  });
});

test.describe("the tab strip on a phone, back at the top", () => {
  test("the strip returns to its start, so the first tab is not left cut off", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await visit(page, SEED);
    const list = tabs(page).locator("ul");
    // The seeded school's eight tabs do not fit 390px: the strip scrolls.
    expect(await list.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
      true,
    );
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(
      tabs(page).getByRole("link", { name: "Questions" }),
    ).toHaveAttribute("aria-current", "true");
    expect(await list.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(tabs(page).locator('a[aria-current="true"]')).toHaveCount(0);
    // No tab is current at the top, so nothing keeps the strip scrolled away:
    // the first tab shows whole instead of its first letters cut off.
    await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBe(0);
    await page.context().close();
  });
});

test.describe("the tab strip in Arabic, back at the top", () => {
  test("right to left, the strip also returns to its start", async ({
    browser,
    baseURL,
  }) => {
    // The rich school has five tabs, which overflow 320px in Arabic. The seeded
    // one does not, so it cannot exercise the right-to-left branch.
    const page = await newPage(browser, baseURL, {
      width: 320,
      height: 700,
      locale: "ar",
    });
    await visit(page, RICH);
    const list = tabs(page).locator("ul");
    expect(await list.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
      true,
    );
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(tabs(page).locator('a[aria-current="true"]')).toHaveCount(1);
    expect(await list.evaluate((el) => el.scrollLeft)).not.toBe(0);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(tabs(page).locator('a[aria-current="true"]')).toHaveCount(0);
    await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBe(0);
    await page.context().close();
  });
});

test.describe("without JavaScript", () => {
  test("no control looks live and does nothing on a school's page", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: PHONE,
    });
    const page = await context.newPage();
    await page.goto(`${baseURL}/schools/${SEED}`);
    await expect(page.locator('input[type="radio"]')).toHaveCount(0);
    await expect(page.locator("button[aria-pressed]")).toHaveCount(0);
    // The way on is a plain link, and works.
    const link = page
      .locator("section#courses article")
      .first()
      .getByRole("link", { name: /^View course/ });
    await link.click();
    await page.waitForURL(/\/courses\/[a-z0-9-]+$/);
    await context.close();
  });
});

// The agent viewer's apply card ("ask a student to let you represent them") is
// dormant: agency accounts cannot sign up or in (D-0052), so no browser journey
// reaches it. It stays covered by tests/unit/course-apply-render.test.tsx.

test.describe("Arabic wording", () => {
  test("the school page's bar names the currencies in Arabic", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, { ...PHONE, locale: "ar" });
    await visit(page, RICH);
    await expect(page.locator("[data-action-bar]")).toContainText(
      "الأسعار بعملة",
    );
    await expect(
      page
        .locator("[data-action-bar]")
        .getByRole("link", { name: "اختر دورة" }),
    ).toBeVisible();
    await page.context().close();
  });
});

test.describe("the apply card on a short screen", () => {
  test("the sign-in link can be reached and seen at 1280x560", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, SHORT);
    await visitCourse(page, RICH, "general-20");
    const link = applyCard(page).getByRole("link", {
      name: "Sign in to apply",
    });
    // From the weeks field (a visitor who clicked there), Tab to the link.
    await weeksField(applyCard(page)).focus();
    expect(await tabTo(page, link)).toBe(true);
    expect(await insideViewport(link)).toBe(true);
    await page.context().close();
  });

  test("the Start button is still in view with an error showing", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, SHORT);
    await registerStudent(page, "Shorterr");
    await visitCourse(page, RICH, "general-20");
    await page.route("**/api/v1/applications", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "internal", message: "x" } }),
          })
        : route.continue(),
    );
    const start = startButton(page);
    await start.click();
    await expect(applyCard(page).getByRole("alert")).toBeVisible();
    await weeksField(applyCard(page)).focus();
    expect(await tabTo(page, start)).toBe(true);
    expect(await insideViewport(start)).toBe(true);
    await page.context().close();
  });

  test("with a parent's Applying for field the Start button is still in view", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const studentEmail = `e2e-shortchild-${stamp}@example.test`;
    const parentEmail = `e2e-shortparent-${stamp}@example.test`;
    const password = "a long enough password";
    const page = await newPage(browser, baseURL, SHORT);

    async function register(role: RegExp, first: string, email: string) {
      await page.goto("/register");
      await page.getByLabel(role).check();
      await page.getByLabel("First name").fill(first);
      await page.getByLabel("Last name").fill("Short");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Create account" }).click();
      await page.waitForURL(/\/dashboard/);
    }
    async function signIn(email: string) {
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL(/\/dashboard/);
    }

    await register(/I am the student/i, "Child", studentEmail);
    await signOut(page);
    await register(/parent or guardian/i, "Parent", parentEmail);
    await page.getByLabel("Your child's email address").fill(studentEmail);
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.locator('p[role="status"]')).toBeVisible();
    await signOut(page);
    await signIn(studentEmail);
    await page.getByRole("button", { name: "Accept" }).click();
    await expect(
      page.getByText("Linked", { exact: false }).first(),
    ).toBeVisible();
    await signOut(page);
    await signIn(parentEmail);

    await visitCourse(page, RICH, "general-20");
    await expect(page.getByLabel("Applying for")).toBeVisible();
    const start = startButton(page);
    expect(await tabTo(page, start)).toBe(true);
    expect(await insideViewport(start)).toBe(true);
    await page.context().close();
  });
});

test.describe("a school with a price ladder", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`the course page shows the range, the checked date and passes axe in ${locale}`, async ({
      browser,
      baseURL,
    }) => {
      const page = await newPage(browser, baseURL, { ...DESKTOP, locale });
      await page.goto(`/schools/${LADDER}/courses/ladder-20`);
      await courseReady(page);
      const main = page.locator("main");
      if (locale === "en") {
        await expect(main).toContainText(/€195\.00 to €295\.00 \/ week/);
        await expect(main).toContainText("Price checked on 3 Nov 2026");
      } else {
        await expect(main).toContainText("إلى");
        await expect(main).toContainText("تم التحقق من السعر");
      }
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
        .analyze();
      expect(
        results.violations.map((v) => `${v.id}: ${v.nodes.length}`),
      ).toEqual([]);
      await page.context().close();
    });
  }
});
