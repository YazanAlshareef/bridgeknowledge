import { execFileSync } from "node:child_process";

import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from "@playwright/test";

import {
  registerStudent,
  schoolReady,
  signOut,
  tabStripBottom,
} from "./helpers";

/**
 * A school's page (W5): the fact band, the anchored tabs, the course and
 * accommodation cards, the application panel they fill in, and the phone's
 * action bar.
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
      page.getByRole("img", { name: /^Illustration: London, United Kingdom$/ }),
    ).toBeVisible();
    await expect(page.locator("main img")).toHaveCount(0);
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
    await expect(
      page.getByRole("img", { name: /^Illustration: / }),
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
      "Courses",
      "Accommodation",
      "About the school",
    ]);

    await visit(page, BARE);
    await expect(tabs(page).getByRole("link")).toHaveText([
      "Overview",
      "Courses",
    ]);
    await expect(page.locator("#accommodation")).toHaveCount(0);
    await expect(page.locator("#about")).toHaveCount(0);

    await visit(page, RICH);
    await expect(tabs(page).getByRole("link")).toHaveText([
      "Photos",
      "Overview",
      "Courses",
      "Accommodation",
      "About the school",
    ]);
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

  test("nothing is chosen on load: no card is selected and the panel asks for a course", async ({
    page,
  }) => {
    await visit(page, RICH);
    const radios = page.getByRole("radio", { name: /^Select course: / });
    await expect(radios).toHaveCount(8);
    for (const radio of await radios.all())
      await expect(radio).not.toBeChecked();
    await expect(page.locator("section#courses")).not.toContainText("Selected");

    const field = page.getByLabel("Course", { exact: true });
    await expect(field).toHaveValue("");
    await expect(field.locator("option").first()).toHaveText("Choose a course");
    await expect(field.locator("option").first()).toBeDisabled();
    // The weeks wait for a course.
    await expect(page.getByLabel("Duration (weeks)")).toBeDisabled();
  });

  test("the panel lists its courses in the cards' grouped order", async ({
    page,
  }) => {
    await visit(page, RICH);
    const groups = page.locator("#apply-course optgroup");
    await expect(groups).toHaveCount(5);
    await expect(groups.first()).toHaveAttribute("label", "General English");
    // The same order as the cards' group headings.
    const headings = await page.locator("section#courses h3").allTextContents();
    const labels = await groups.evaluateAll((els) =>
      els.map((el) => el.getAttribute("label")),
    );
    expect(headings.map((h) => h.replace(/ \(\d+\)$/, ""))).toEqual(labels);

    // Six or fewer courses are one flat list, as on the cards.
    await visit(page, SEED);
    await expect(page.locator("#apply-course optgroup")).toHaveCount(0);
  });

  test("choosing a card selects it, with a constant label, and fills the panel", async ({
    page,
    request,
  }) => {
    const api = await detail(request, SEED);
    const target = api.courses.find((c) => /IELTS/.test(c.name))!;
    await visit(page, SEED);

    const radio = page.getByRole("radio", {
      name: `Select course: ${target.name}`,
    });
    await radio.check({ force: true });
    await expect(radio).toBeChecked();
    // The visible word does not change (a speech user says what they see).
    await expect(page.locator("label", { has: radio })).toHaveText(
      "Select course",
    );
    const field = page.getByLabel("Course", { exact: true });
    await expect(field).toHaveValue(target.id);
    await expect(
      page.locator('section#courses input[type="radio"]:checked'),
    ).toHaveCount(1);

    // The weeks start at that course's shortest.
    const course = (
      await (await request.get(`/api/v1/schools/${SEED}`)).json()
    ).data.courses.find((c: { id: string }) => c.id === target.id);
    await expect(page.getByLabel("Duration (weeks)")).toHaveValue(
      String(course.minWeeks),
    );

    // And choosing in the panel is reflected on the cards.
    await field.selectOption(api.courses[0]!.id);
    await expect(
      page.getByRole("radio", {
        name: `Select course: ${api.courses[0]!.name}`,
      }),
    ).toBeChecked();
    await expect(radio).not.toBeChecked();
  });

  test("the cards are one radio group: arrow keys move the choice", async ({
    page,
  }) => {
    await visit(page, SEED);
    const radios = page.getByRole("radio", { name: /^Select course: / });
    await radios.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(1)).toBeChecked();
    await expect(radios.nth(1)).toBeFocused();
  });

  test("Start application is guarded until a course is chosen", async ({
    page,
  }) => {
    await registerStudent(page, "Guarded");
    await page.goto(`/schools/${SEED}`);
    await schoolReady(page);
    let posted = false;
    await page.route("**/api/v1/applications", (route) => {
      if (route.request().method() === "POST") posted = true;
      return route.continue();
    });

    await page.getByRole("button", { name: "Start application" }).click();
    await expect(page.getByLabel("Course", { exact: true })).toBeFocused();
    await expect(page.locator("#apply-course-error")).toContainText(
      "Choose a course to start an application.",
    );
    await expect(page.getByLabel("Course", { exact: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(posted).toBe(false);

    // Choosing clears the message and lets it through.
    await page
      .getByRole("radio", { name: /^Select course: / })
      .first()
      .check({ force: true });
    await expect(page.locator("#apply-course-error")).toHaveCount(0);
    await page.getByRole("button", { name: "Start application" }).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]+/);
    expect(posted).toBe(true);
  });

  test("Select accommodation fills it in, and choosing it again clears it", async ({
    page,
    request,
  }) => {
    const api = await detail(request, SEED);
    const target = api.accommodations[0]!;
    await visit(page, SEED);

    const button = page.getByRole("button", {
      name: `Select accommodation: ${target.name}`,
    });
    await expect(button).toHaveText("Select accommodation");
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await button.click();
    const field = page.getByLabel("Accommodation (optional)");
    await expect(field).toHaveValue(target.id);
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(button).toHaveText("Select accommodation");

    await button.click();
    await expect(field).toHaveValue("");
    await expect(button).toHaveAttribute("aria-pressed", "false");
  });

  test("on a phone, choosing a course brings the panel into view", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, PHONE);
    await visit(page, SEED);
    await page
      .getByRole("radio", { name: /^Select course: / })
      .nth(1)
      .click({ force: true });
    await expect
      .poll(async () => {
        const box = await page.locator("section#apply").boundingBox();
        return box
          ? box.y + 40 < PHONE.height && box.y + box.height > 0
          : false;
      })
      .toBe(true);
    await page.context().close();
  });
});

test.describe("the phone's action bar", () => {
  test("it shows on a phone with the price and the action, and not at 1024", async ({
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

    await bar.getByRole("link", { name: "Start application" }).click();
    await expect(phone).toHaveURL(/#apply$/);
    await expect(
      phone.getByRole("heading", { name: "Start an application" }),
    ).toBeInViewport();
    await phone.context().close();

    const wide = await newPage(browser, baseURL, { width: 1024, height: 800 });
    await visit(wide, SEED);
    await expect(wide.locator("[data-action-bar]")).toBeHidden();
    await wide.context().close();
  });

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
});

test.describe("the application panel's errors", () => {
  test("a failed request is explained in Arabic in Arabic, and in English in English", async ({
    page,
    baseURL,
  }) => {
    await registerStudent(page, "Panelerr");
    await page.goto(`/schools/${SEED}`);
    await schoolReady(page);
    // A course has to be chosen before Start does anything.
    await page
      .getByRole("radio", { name: /^Select course: / })
      .first()
      .check({ force: true });

    let mode: "server" | "network" = "server";
    await page.route("**/api/v1/applications", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      if (mode === "network") return route.abort();
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "internal", message: "boom from the server" },
        }),
      });
    });

    const alert = page
      .getByRole("alert")
      .filter({ hasNotText: /^$/ })
      .filter({ hasText: /\S/ });
    await page.getByRole("button", { name: "Start application" }).click();
    await expect(alert.last()).toContainText(
      "Could not start the application. Try again in a moment.",
    );
    await expect(alert.last()).not.toContainText("boom");
    // The button is usable again, and focus never left it.
    await expect(
      page.getByRole("button", { name: "Start application" }),
    ).not.toHaveAttribute("aria-busy", "true");

    mode = "network";
    await page.getByRole("button", { name: "Start application" }).click();
    await expect(alert.last()).toContainText(
      "Could not reach the server. Check your connection.",
    );

    // The same failures, in Arabic.
    await page
      .context()
      .addCookies([{ name: "bk_locale", value: "ar", url: baseURL! }]);
    await page.reload();
    await schoolReady(page);
    mode = "server";
    await page
      .getByRole("radio", { name: /^اختر الدورة: / })
      .first()
      .check({ force: true });
    await page.getByRole("button", { name: "بدء الطلب" }).click();
    await expect(alert.last()).toContainText(
      "ما قدرنا نبدأ الطلب. جرّب مرة ثانية بعد شوي.",
    );
    await expect(alert.last()).not.toContainText("boom");

    mode = "network";
    await page.getByRole("button", { name: "بدء الطلب" }).click();
    await expect(alert.last()).toContainText(
      "ما قدرنا نوصل للخادم. تأكد من اتصالك بالإنترنت.",
    );
  });

  test("a signed-out visitor gets a real link to sign in and back to the panel", async ({
    page,
  }) => {
    await visit(page, SEED);
    const link = page.getByRole("link", { name: "Sign in to start" });
    await expect(link).toHaveAttribute(
      "href",
      `/login?next=${encodeURIComponent(`/schools/${SEED}#apply`)}`,
    );
    await link.click();
    await page.waitForURL(new RegExp(`/login\\?next=`));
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
      "الدورات",
      "السكن",
      "عن المعهد",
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

test.describe("the sticky apply column on a short screen", () => {
  test("the Start button can be reached and seen at 1280x560", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, SHORT);
    await visit(page, RICH);
    const start = page.locator("section#apply").getByText("Sign in to start");
    // From a field in the panel (a visitor who clicked there), Tab to Start.
    await page.getByLabel("Course", { exact: true }).focus();
    expect(
      await tabTo(
        page,
        start.locator("xpath=ancestor-or-self::*[self::a or self::button][1]"),
      ),
    ).toBe(true);
    expect(
      await insideViewport(
        start.locator("xpath=ancestor-or-self::*[self::a or self::button][1]"),
      ),
    ).toBe(true);
    await page.context().close();
  });

  test("the Start button is still in view with an error showing", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, SHORT);
    await registerStudent(page, "Shorterr");
    await visit(page, RICH);
    await page.route("**/api/v1/applications", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "internal", message: "x" } }),
          })
        : route.continue(),
    );
    await page
      .getByRole("radio", { name: /^Select course: / })
      .first()
      .check({ force: true });
    const start = page.getByRole("button", { name: "Start application" });
    await start.click();
    await expect(
      page.locator("section#apply").getByRole("alert"),
    ).toBeVisible();
    await page.getByLabel("Course", { exact: true }).focus();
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

    await visit(page, RICH);
    await expect(page.getByLabel("Applying for")).toBeVisible();
    const start = page.getByRole("button", { name: "Start application" });
    expect(await tabTo(page, start)).toBe(true);
    expect(await insideViewport(start)).toBe(true);
    await page.context().close();
  });
});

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
      tabs(page).getByRole("link", { name: "About the school" }),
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

test.describe("without JavaScript", () => {
  test("no control looks live and does nothing, and signing in is a link", async ({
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
    const link = page.getByRole("link", { name: "Sign in to start" });
    await expect(link).toBeVisible();
    await link.click();
    await page.waitForURL(/\/login\?next=/);
    await context.close();
  });
});

test.describe("carrying the choice through sign in", () => {
  test("course and weeks come back after login; a course from elsewhere is ignored", async ({
    browser,
    baseURL,
    request,
  }) => {
    const api = await detail(request, SEED);
    const other = await detail(request, BARE);
    const target = api.courses[1]!;

    // An account to sign in with.
    const setup = await newPage(browser, baseURL, DESKTOP);
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const email = `e2e-carry-${stamp}@example.test`;
    await setup.goto("/register");
    await setup.getByLabel("First name").fill("Carry");
    await setup.getByLabel("Last name").fill("Student");
    await setup.getByLabel("Email").fill(email);
    await setup.getByLabel("Password").fill("a long enough password");
    await setup.getByRole("button", { name: "Create account" }).click();
    await setup.waitForURL(/\/dashboard/);
    await setup.context().close();

    const page = await newPage(browser, baseURL, DESKTOP);
    await visit(page, SEED);
    await page
      .getByRole("radio", { name: `Select course: ${target.name}` })
      .check({ force: true });
    await page.getByLabel("Duration (weeks)").fill("5");
    await page.getByRole("link", { name: "Sign in to start" }).click();
    await page.waitForURL(/\/login\?next=/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(new RegExp(`/schools/${SEED}\\?course=`));
    await schoolReady(page);
    expect(new URL(page.url()).searchParams.get("course")).toBe(target.id);
    expect(new URL(page.url()).searchParams.get("weeks")).toBe("5");
    await expect(page.getByLabel("Course", { exact: true })).toHaveValue(
      target.id,
    );
    await expect(page.getByLabel("Duration (weeks)")).toHaveValue("5");
    await expect(
      page.getByRole("radio", { name: `Select course: ${target.name}` }),
    ).toBeChecked();

    // An id that is not this school's course, or not an id, is ignored.
    for (const bad of [other.courses[0]!.id, "not-an-id"]) {
      await page.goto(`/schools/${SEED}?course=${bad}&weeks=5`);
      await schoolReady(page);
      await expect(page.getByLabel("Course", { exact: true })).toHaveValue("");
    }
    await page.context().close();
  });
});

test.describe("viewers who cannot apply", () => {
  test("an agent with nobody to apply for sees no Select, no price promise and no bar", async ({
    page,
  }) => {
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await page.goto("/register");
    await page.getByLabel(/counsellor or agency/i).check();
    await page.getByLabel("First name").fill("Agent");
    await page.getByLabel("Last name").fill("Nobody");
    await page.getByLabel("Email").fill(`e2e-agentnone-${stamp}@example.test`);
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/dashboard/);

    await visit(page, SEED);
    await expect(page.locator('input[type="radio"]')).toHaveCount(0);
    await expect(
      page.locator("section#accommodation button[aria-pressed]"),
    ).toHaveCount(0);
    await expect(page.locator("section#apply")).not.toContainText(
      "locked in at the moment you submit",
    );
    await expect(page.locator("[data-action-bar]")).toHaveCount(0);
  });
});

test.describe("the sign-in error", () => {
  test("an ended session offers a link to sign in", async ({ page }) => {
    await registerStudent(page, "Ended");
    await visit(page, SEED);
    await page.route("**/api/v1/applications", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 401,
            contentType: "application/json",
            body: JSON.stringify({
              error: { code: "unauthenticated", message: "x" },
            }),
          })
        : route.continue(),
    );
    await page
      .getByRole("radio", { name: /^Select course: / })
      .first()
      .check({ force: true });
    await page.getByRole("button", { name: "Start application" }).click();
    const alert = page.locator("section#apply").getByRole("alert");
    await expect(alert).toContainText("Your session has ended.");
    await expect(alert.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      /^\/login\?next=/,
    );
  });
});

test.describe("Arabic wording", () => {
  test("option text uses the Arabic comma, and the bar names the currencies in Arabic", async ({
    browser,
    baseURL,
  }) => {
    const page = await newPage(browser, baseURL, { ...PHONE, locale: "ar" });
    await visit(page, RICH);
    const first = await page
      .locator("#apply-course option:not([disabled])")
      .first()
      .textContent();
    expect(first).toContain("، ");
    expect(first).not.toContain(", ");
    await expect(page.locator("[data-action-bar]")).toContainText(
      "الأسعار بعملة",
    );
    await page.context().close();
  });
});
