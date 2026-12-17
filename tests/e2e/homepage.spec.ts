import { expect, test, type Page } from "@playwright/test";

import { openSchool, schoolLinks, chooseFirstCourse } from "./helpers";

/** The guided finder's form, named by its (question-counted) heading. */
const finderForm = (page: Page) =>
  page.getByRole("form", { name: /^Narrow the list in \w+ questions$/ });
const AMOUNT_LABEL = /Most you.d pay per week/;

test.describe("public homepage", () => {
  test("renders the value proposition and journey stages", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Study English abroad",
    );

    // Matched on the section's accessible name. The visible heading is "What
    // happens after you choose"; an earlier version of this test looked for
    // /journey/i, which stopped matching the moment that heading was reworded
    // while the list itself was unchanged.
    const journey = page.getByRole("region", {
      name: /what happens after you choose/i,
    });
    await expect(journey.getByRole("listitem")).toHaveCount(9);
  });

  test("has a descriptive tab title and description in each language", async ({
    page,
    context,
    baseURL,
  }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(
      "Compare English language schools abroad · Bridge Knowledge",
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /^Compare English language schools/,
    );

    await context.addCookies([
      { name: "bk_locale", value: "ar", url: baseURL! },
    ]);
    await page.goto("/");
    await expect(page).toHaveTitle(
      "قارن بين معاهد اللغة الإنجليزية بالخارج · بريدج نولدج",
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /^قارن بين معاهد/,
    );
  });

  // D-0030 puts the FAQ on /how-it-works and keeps it off the homepage. It
  // moved there in W7a; this is the check that it does not creep back.
  test("carries no FAQ: it moved to /how-it-works", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Study English abroad",
    );
    await expect(
      page.getByRole("region", { name: "Questions families ask" }),
    ).toHaveCount(0);
    await expect(page.getByText("Questions families ask")).toHaveCount(0);
    // The journey band stays; its words are the shared stage copy.
    await expect(
      page
        .getByRole("region", { name: /what happens after you choose/i })
        .getByRole("listitem"),
    ).toHaveCount(9);

    await page.goto("/how-it-works");
    await expect(
      page.getByRole("region", { name: "Questions families ask" }),
    ).toBeVisible();
  });

  test("links a course type to a working filtered search", async ({
    page,
    request,
  }) => {
    // One card per course type the catalogue actually teaches — the same
    // list the destinations endpoint offers, so no card leads nowhere.
    const { data } = await (await request.get("/api/v1/destinations")).json();

    await page.goto("/");

    const courseTypes = page.getByRole("region", {
      name: /find the right kind of course/i,
    });
    await expect(courseTypes.getByRole("listitem")).toHaveCount(
      data.courseTypes.length,
    );

    const first: string = data.courseTypes[0];
    await courseTypes.getByRole("link").first().click();

    await expect(page).toHaveURL(new RegExp(`/schools\\?courseType=${first}`));
    // The filter panel reflects the incoming URL, not just the results: a
    // visitor arriving from this link can see what narrowed the list (a
    // chip, and the chip in the panel is on) and change or clear it from here.
    await expect(
      page.locator(".bk-filters-desktop").getByRole("radio", {
        checked: true,
      }),
    ).toHaveAttribute("value", first);
    await expect(
      page.getByRole("list", { name: "Applied filters" }).getByRole("link"),
    ).toHaveCount(1);
    // And the list is not empty: every offered type has a school.
    await expect(schoolLinks(page).first()).toBeVisible();
  });

  test("switches to Arabic and back, right to left", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

    // The toggle is labelled in the language it switches TO.
    await page.locator("header").getByRole("button", { name: "عربي" }).click();
    // The switch saves the language in the background: wait for it before moving on.
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");

    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "ادرس الإنجليزي",
    );
    // The compliance line is translated too, not left behind in English.
    await expect(
      page.getByRole("contentinfo").getByText(/ليست جهة حكومية/),
    ).toBeVisible();

    // The choice sticks across navigation.
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    await page
      .locator("header")
      .getByRole("button", { name: "English" })
      .click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  });

  test("searches and opens a school in Arabic", async ({ page }) => {
    await page.goto("/");
    await page.locator("header").getByRole("button", { name: "عربي" }).click();
    // The switch saves the language in the background: wait for it before moving on.
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");

    await page.goto("/schools");
    await expect(page.locator("main")).not.toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "ابحث عن معهد",
    );

    await openSchool(page);
    await expect(page).toHaveURL(/\/schools\/[a-z0-9-]+$/);
    await expect(page.getByRole("link", { name: /كل المعاهد/ })).toBeVisible();
    // The compliance line is translated, not left in English.
    await expect(page.getByText(/ما تصدر تأشيرات/)).toBeVisible();
  });

  test("keeps the search filters when switching language", async ({ page }) => {
    // The query holds the visitor's filters. Found in review: the switch
    // returned to the bare path and silently cleared them.
    await page.goto("/schools?country=gb");
    await page.locator("header").getByRole("button", { name: "عربي" }).click();
    // The switch saves the language in the background: wait for it before moving on.
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page).toHaveURL(/\/schools\?country=gb$/);
  });

  test("switches language without JavaScript", async ({ browser }) => {
    // A plain form post with a 303 back, so a visitor whose bundle never
    // arrived can still read the site in their language.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    await page.goto("/schools");
    await page.locator("header").getByRole("button", { name: "عربي" }).click();
    // The switch saves the language in the background: wait for it before moving on.
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");

    await expect(page).toHaveURL(/\/schools$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    await context.close();
  });

  test("runs the signed-in pages in Arabic too", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("First name").fill("Arabic");
    await page.getByLabel("Last name").fill("Journey");
    await page
      .getByLabel("Email")
      .fill(
        `e2e-ar-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
      );
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/dashboard/);

    await page.locator("header").getByRole("button", { name: "عربي" }).click();
    // The switch saves the language in the background: wait for it before moving on.
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("لوحتي");

    // Start an application and reach the journey, in Arabic.
    await page.goto("/schools");
    await openSchool(page);
    await chooseFirstCourse(page);
    await page.getByRole("button", { name: "قدّم طلبك" }).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]+/);
    await expect(
      page.getByRole("heading", { name: "مسار طلبك" }),
    ).toBeVisible();
    // A draft shows no flight demo, only the note that it opens after
    // submitting (IMP-031), in Arabic as well.
    await expect(page.getByText("بحث رحلات تجريبي.")).toHaveCount(0);
    await expect(
      page.getByText("تُفتح هذه الخطوة بعد إرسال طلبك.").first(),
    ).toBeVisible();

    // Submit: the flight demo stays closed until the offer is accepted, and
    // the note says so in Arabic as well.
    await page.getByRole("button", { name: "أرسل الطلب" }).click();
    await expect(
      page.getByText("تُفتح هذه الخطوة بعد أن تقبل عرض المعهد.").first(),
    ).toBeVisible();
    await expect(page.getByText("بحث رحلات تجريبي.")).toHaveCount(0);

    // Then withdraw: withdrawing asks first.
    await page.getByRole("button", { name: "اسحب الطلب" }).click();
    await expect(page.getByText(/هل تريد سحب الطلب/)).toBeVisible();
    // Focus starts on the safe choice, so Enter does not withdraw.
    await expect(page.getByRole("button", { name: "لا، أبقِه" })).toBeFocused();
    await page.getByRole("button", { name: "لا، أبقِه" }).click();
    await expect(page.getByText(/هل تريد سحب الطلب/)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "اسحب الطلب" }),
    ).toBeFocused();

    // And confirming does withdraw it.
    await page.getByRole("button", { name: "اسحب الطلب" }).click();
    // Wait for the change itself: the trigger disappears as soon as the
    // question opens, so its absence proves nothing about the request.
    const withdrawn = page.waitForResponse(
      (response) =>
        response.url().includes("/transition") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "نعم، تابع" }).click();
    expect((await withdrawn).ok()).toBe(true);
    await page.goto("/dashboard");
    await expect(page.getByText("انسحبت").first()).toBeVisible();
  });

  test("signs in and registers in Arabic", async ({ page }) => {
    await page.goto("/");
    await page.locator("header").getByRole("button", { name: "عربي" }).click();
    // The switch saves the language in the background: wait for it before moving on.
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");

    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "تسجيل الدخول",
    );
    await page.getByLabel("البريد الإلكتروني").fill("nobody@example.test");
    await page.getByLabel("كلمة المرور").fill("not the password");
    await page.getByRole("button", { name: "سجّل الدخول" }).click();
    // The server answers in English; the page shows the Arabic for its code.
    await expect(
      page.getByRole("alert").filter({ hasText: /غير صحيحة/ }),
    ).toBeVisible();
  });

  test("opens the destination explorer on a chosen country", async ({
    page,
    request,
  }) => {
    await page.goto("/");

    const explorer = page.getByRole("region", {
      name: /where you can study/i,
    });
    const countries = explorer.getByRole("navigation", { name: "Countries" });
    const second = countries.getByRole("link").nth(1);
    const { data } = await (await request.get("/api/v1/destinations")).json();
    const name: string = data.countries[1].nameEn;

    await second.click();
    await expect(page).toHaveURL(/\?destination=[a-z]{2}#destinations$/);
    await expect(countries.getByRole("link", { name })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(
      explorer.getByRole("link", { name: new RegExp(`in ${name}$`) }),
    ).toBeVisible();
  });

  test("never scrolls sideways on a phone, in either language", async ({
    browser,
    baseURL,
  }) => {
    // The destination explorer's city line once rendered as one unbreakable
    // word ("London·Oxford·…") and pushed the page 20px wider than a 390px
    // screen. Nothing else catches that: it looks fine at desktop width.
    for (const locale of ["en", "ar"]) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
      });
      await context.addCookies([
        { name: "bk_locale", value: locale, url: baseURL! },
      ]);
      const page = await context.newPage();
      await page.goto("/");

      const overflow = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
      expect(await overflow(), `horizontal overflow in ${locale}`).toBe(0);

      // Every question of the guided finder, one at a time: an Arabic label
      // wider than its English source is exactly what would push a step out.
      const next = page.getByRole("button", {
        name: locale === "ar" ? "التالي" : "Next",
      });
      for (let step = 1; step <= 3; step++) {
        await next.click();
        expect(
          await overflow(),
          `horizontal overflow in ${locale}, finder question ${step + 1}`,
        ).toBe(0);
      }

      // The destination explorer on another country (its own city cards).
      await page.goto("/?destination=ie");
      expect(await overflow(), `overflow in ${locale}, ?destination`).toBe(0);

      await context.close();
    }
  });

  test("the catalogue strip shows exactly the counts the API reports", async ({
    page,
    request,
  }) => {
    const { data } = await (await request.get("/api/v1/destinations")).json();
    const schools = data.countries.reduce(
      (n: number, c: { schoolCount: number }) => n + c.schoolCount,
      0,
    );
    const cities = data.countries.reduce(
      (n: number, c: { cities: unknown[] }) => n + c.cities.length,
      0,
    );

    await page.goto("/");
    const strip = page.getByRole("region", { name: "The catalogue today" });
    const figures = await strip.locator("dd").allInnerTexts();
    expect(figures).toEqual([
      String(schools),
      String(data.countries.length),
      String(cities),
      String(data.courseTypes.length),
    ]);
  });

  test("the hero form is reachable and usable by keyboard alone", async ({
    page,
    request,
  }) => {
    const { data } = await (await request.get("/api/v1/destinations")).json();
    await page.goto("/");

    // The skip link is still the first Tab stop, ahead of the hero.
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Skip to content" }),
    ).toBeFocused();

    const search = page.getByRole("group", {
      name: "Where do you want to study English?",
    });
    const destination = search.getByLabel("Destination");
    await destination.focus();

    // The ring on the light panel inside the ink band is the cobalt accent,
    // not the band's light ring: the panel resets it (data-surface).
    // Polled: the field transitions its colours, and the ring is read the
    // instant it takes focus.
    const expectAccentRing = () =>
      expect
        .poll(() =>
          page.evaluate(() => {
            const style = getComputedStyle(document.activeElement!);
            return [style.outlineStyle, style.outlineColor];
          }),
        )
        .toEqual(["solid", "rgb(143, 45, 58)"]);
    await expectAccentRing();

    // The Arrow key picks the first country without opening the list.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Tab");
    await expect(search.getByLabel("Course type")).toBeFocused();
    await page.keyboard.press("Tab");
    const name = search.getByLabel("Search by school name");
    await expect(name).toBeFocused();
    await page.keyboard.type("Thames");
    await page.keyboard.press("Tab");
    await expect(search.getByRole("button", { name: "Search" })).toBeFocused();
    await expectAccentRing();
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Help me choose" }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Browse all schools" }),
    ).toBeFocused();

    // Enter in the text field submits the form.
    await name.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/schools\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get("country")).toBe(data.countries[0].code);
    expect(url.searchParams.get("name")).toBe("Thames");
  });

  test("the guided finder builds the expected search and lands on results", async ({
    page,
    request,
  }) => {
    const { data } = await (await request.get("/api/v1/destinations")).json();
    const courseType: string = data.courseTypes[0];
    // A country whose billing currency is NOT the alphabetically first one in
    // the catalogue: the case that once defaulted to the wrong currency and
    // landed on an empty results page.
    const country = data.countries.find(
      (c: { currencies: string[] }) => c.currencies[0] !== data.currencies[0],
    );
    expect(
      country,
      "the seed has a country not billing in currencies[0]",
    ).toBeTruthy();
    const currency: string = country.currencies[0];
    // The amount in the currency's own minor unit: 300 major units.
    const exponent = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits!;
    const maxPrice = String(300 * 10 ** exponent);

    await page.goto("/");
    // "Help me choose" in the hero jumps to the finder.
    await page.getByRole("link", { name: "Help me choose" }).click();
    await expect(page).toHaveURL(/#finder$/);

    const finder = finderForm(page);
    const choose = (value: string) =>
      finder
        .locator("label")
        .filter({ has: page.locator(`input[type="radio"][value="${value}"]`) })
        .click();
    const next = finder.getByRole("button", { name: "Next" });

    await expect(
      finder.getByRole("group", { name: "What do you want to study?" }),
    ).toBeVisible();
    await choose(courseType);
    await next.click();

    // Focus moves into the new question, so a keyboard user is not stranded.
    await expect(
      finder.getByRole("group", { name: "Where would you like to study?" }),
    ).toBeVisible();
    await expect(
      finder.getByRole("radio", { name: "Not sure yet" }),
    ).toBeFocused();
    await choose(country.code);
    await next.click();

    await expect(
      finder.getByRole("group", { name: "What is your budget per week?" }),
    ).toBeVisible();
    // The currency was defaulted from the country, not left on the first one.
    const currencySelect = finder.getByLabel("Currency");
    await expect(currencySelect).toHaveValue(currency);
    const amount = finder.getByLabel(AMOUNT_LABEL);
    // A fraction is refused, with a reason, and does not advance...
    await amount.fill("300.5");
    await next.click();
    await expect(finder.getByText(/whole number/)).toBeVisible();
    await expect(
      finder.getByRole("group", { name: "What is your budget per week?" }),
    ).toBeVisible();
    await amount.fill("300");
    await next.click();

    await finder.getByText("5 to 12 weeks").click();
    await finder.getByRole("button", { name: "Show my schools" }).click();

    await expect(page).toHaveURL(/\/schools\?/);
    const params = Object.fromEntries(new URL(page.url()).searchParams);
    expect(params).toEqual({
      courseType,
      country: country.code,
      currency,
      maxPrice,
      // "Per week" is enforced by the API only with the unit.
      priceUnit: "per_week",
      minDuration: "5",
      maxDuration: "12",
    });
    // The results page opens on a real, error-free search...
    await expect(
      page.getByRole("heading", { level: 1, name: "Find a school" }),
    ).toBeVisible();
    await expect(
      page.getByRole("alert").filter({ hasText: /could not be run/i }),
    ).toHaveCount(0);
    // ...and the same search through the API says how many schools it finds,
    // so a page that ignored a filter, or an empty default, would differ.
    const api = await (
      await request.get(`/api/v1/schools?${new URL(page.url()).searchParams}`)
    ).json();
    await expect(schoolLinks(page)).toHaveCount(api.data.data.length);
  });

  test("with no destination the currency is left for the person to choose", async ({
    page,
  }) => {
    await page.goto("/");
    const finder = finderForm(page);
    const next = finder.getByRole("button", { name: "Next" });
    await next.click(); // goal: not sure
    await next.click(); // destination: not sure

    const currency = finder.getByLabel("Currency");
    await expect(currency).toHaveValue("");
    await expect(currency.locator("option").first()).toHaveText(
      "Choose a currency",
    );

    // A budget with no currency is not accepted, and says why.
    await finder.getByLabel(AMOUNT_LABEL).fill("300");
    await next.click();
    await expect(
      finder.getByText("Choose the currency this amount is in."),
    ).toBeVisible();
    await expect(
      finder.getByRole("group", { name: "What is your budget per week?" }),
    ).toBeVisible();
    await expect(currency).toBeFocused();

    await currency.selectOption({ index: 1 });
    await next.click();
    await expect(
      finder.getByRole("group", { name: "How long do you want to study?" }),
    ).toBeVisible();
  });

  test("the budget hint is read with the field, and an error waits for the person to finish", async ({
    page,
  }) => {
    await page.goto("/");
    const finder = finderForm(page);
    const next = finder.getByRole("button", { name: "Next" });
    await next.click();
    await next.click();

    const amount = finder.getByLabel(AMOUNT_LABEL);
    await finder.getByLabel("Currency").selectOption({ index: 1 });
    await expect(amount).toHaveAccessibleDescription(
      /in the currency the school charges in/,
    );
    // Mid-keystroke "300." is not yet an error...
    await amount.click();
    await page.keyboard.type("300.");
    await expect(finder.getByText(/whole number/)).toHaveCount(0);
    // ...once they leave the field it is.
    await page.keyboard.press("Tab");
    await expect(finder.getByText(/whole number/)).toBeVisible();
  });

  test("Enter on the last question opens the results", async ({ page }) => {
    await page.goto("/");
    const finder = finderForm(page);
    const next = finder.getByRole("button", { name: "Next" });
    await next.click();
    await next.click();
    await next.click();
    // Choose with the keyboard: the group's one tab stop is the checked
    // radio, and an arrow moves the choice.
    await finder.getByRole("radio", { name: "Any length" }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(
      finder.getByRole("radio", { name: "Up to 4 weeks" }),
    ).toBeChecked();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/schools\?.*maxDuration=4/);
  });

  test("the guided finder can be skipped end to end", async ({ page }) => {
    await page.goto("/");
    const finder = finderForm(page);
    for (let i = 0; i < 3; i++) {
      await finder.getByRole("button", { name: "Next" }).click();
    }
    // Back keeps the answers and the last question is reachable again.
    await finder.getByRole("button", { name: "Back" }).click();
    await expect(
      finder.getByRole("group", { name: "What is your budget per week?" }),
    ).toBeVisible();
    await finder.getByRole("button", { name: "Next" }).click();
    await finder.getByRole("button", { name: "Show my schools" }).click();
    await expect(page).toHaveURL(/\/schools$/);
  });

  test("the finder buttons stay put from question to question, in both languages", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    for (const locale of ["en", "ar"]) {
      for (const width of [320, 390, 1440]) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
        });
        await context.addCookies([
          { name: "bk_locale", value: locale, url: baseURL! },
        ]);
        const page = await context.newPage();
        await page.goto("/");
        const finder = page.locator("#finder form");
        const footer = finder.locator("button[type=submit]");
        const positions: number[] = [];
        for (let step = 0; step < 4; step++) {
          positions.push(
            // Page coordinates: the click scrolls, the layout must not move.
            await footer.evaluate(
              (el) => el.getBoundingClientRect().top + window.scrollY,
            ),
          );
          if (step < 3) await footer.click();
        }
        expect(
          Math.max(...positions) - Math.min(...positions),
          `${locale} ${width}: button top per question ${positions}`,
        ).toBeLessThanOrEqual(1);
        await context.close();
      }
    }
  });

  test("the finder is real markup before it hydrates, and does not move when it does", async ({
    browser,
    request,
  }) => {
    // The first question is in the server's HTML, in a GET form to /schools.
    const html = await (await request.get("/")).text();
    expect(html).toMatch(/<form[^>]*action="\/schools"[^>]*method="get"/);
    expect(html).toMatch(/<input type="radio"[^>]*name="courseType"/);

    // Same height with and without script, at a phone and a desktop width.
    for (const width of [390, 1440]) {
      const heights: number[] = [];
      for (const javaScriptEnabled of [false, true]) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
          javaScriptEnabled,
        });
        const page = await context.newPage();
        await page.goto("/");
        await page.waitForLoadState("networkidle");
        heights.push(
          await page
            .locator("#finder")
            .evaluate((el) => el.getBoundingClientRect().height),
        );
        await context.close();
      }
      expect(
        Math.abs(heights[0]! - heights[1]!),
        `#finder height at ${width}: no-JS ${heights[0]}, hydrated ${heights[1]}`,
      ).toBeLessThanOrEqual(2);
    }
  });

  test("without JavaScript the finder's first question still filters", async ({
    browser,
    request,
  }) => {
    const { data } = await (await request.get("/api/v1/destinations")).json();
    const courseType: string = data.courseTypes[0];
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    const finder = finderForm(page);
    await finder
      .locator("label")
      .filter({
        has: page.locator(`input[type="radio"][value="${courseType}"]`),
      })
      .click();
    await finder.getByRole("button", { name: "Show my schools" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/schools\\?.*courseType=${courseType}`),
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Find a school" }),
    ).toBeVisible();
    await context.close();
  });

  test("the results page applies the budget and length it is given", async ({
    page,
    request,
  }) => {
    const { data } = await (await request.get("/api/v1/destinations")).json();
    const country = data.countries[0];
    const currency: string = country.currencies[0];
    const exponent = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits!;
    const cases: Record<string, string>[] = [
      // Every price is above 1 major unit: nothing fits.
      { maxPrice: String(1 * 10 ** exponent) },
      // No course runs 500 weeks or more.
      { minDuration: "500" },
      // A generous budget and any length: the schools that bill in it.
      { maxPrice: String(100_000 * 10 ** exponent) },
    ];
    let sawEmpty = false;
    let sawSome = false;
    for (const extra of cases) {
      const query = new URLSearchParams({
        country: country.code,
        currency,
        ...extra,
      });
      const api = await (await request.get(`/api/v1/schools?${query}`)).json();
      await page.goto(`/schools?${query}`);
      await expect(schoolLinks(page), `${query}`).toHaveCount(
        api.data.data.length,
      );
      if (api.data.data.length === 0) {
        sawEmpty = true;
        await expect(
          page.getByRole("heading", { name: "No schools match these filters" }),
        ).toBeVisible();
      } else sawSome = true;
    }
    expect(sawEmpty && sawSome, "the cases cover both outcomes").toBe(true);
  });

  test("city names are never cut off a tile, on any small phone, in either language", async ({
    browser,
    baseURL,
    request,
  }) => {
    test.setTimeout(120_000);
    const { data } = await (await request.get("/api/v1/destinations")).json();
    const codes: string[] = data.countries.map((c: { code: string }) => c.code);
    for (const locale of ["en", "ar"]) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 800 },
      });
      await context.addCookies([
        { name: "bk_locale", value: locale, url: baseURL! },
      ]);
      const page = await context.newPage();
      for (const width of [320, 360, 390]) {
        await page.setViewportSize({ width, height: 800 });
        for (const code of codes) {
          await page.goto(`/?destination=${code}`);
          const cut = await page.evaluate(() =>
            [...document.querySelectorAll("#destinations [role=img]")]
              .filter((card) => {
                const name = card.querySelector("p")!.getBoundingClientRect();
                const box = card.getBoundingClientRect();
                return name.top < box.top || name.bottom > box.bottom;
              })
              .map((card) => card.querySelector("p")!.textContent),
          );
          expect(cut, `${locale} ${width} ${code}`).toEqual([]);
        }
      }
      await context.close();
    }
  });

  test("the destination explorer's names, targets and borders", async ({
    browser,
    request,
  }) => {
    const { data } = await (await request.get("/api/v1/destinations")).json();
    const [first, second] = data.countries;

    // A phone with a touch screen: every link is a 44px target, the price
    // sits under the school's name.
    const touch = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const phone = await touch.newPage();
    await phone.goto("/");
    const explorer = phone.getByRole("region", {
      name: /where you can study/i,
    });
    const rows = explorer.locator("ul").last().getByRole("link");
    const heights = await rows.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().height),
    );
    expect(heights.length).toBeGreaterThan(0);
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(43.5);
    const viewAll = explorer.getByRole("link", {
      name: /^View all \d+ schools? in /,
    });
    expect(
      (await viewAll.boundingBox())!.height,
      "View all link height on touch",
    ).toBeGreaterThanOrEqual(43.5);
    // Stacked on a phone: the price block starts below the school name.
    const stacked = await explorer
      .locator("ul")
      .last()
      .locator("li")
      .first()
      .evaluate((li) => getComputedStyle(li).flexDirection);
    expect(stacked).toBe("column");
    await touch.close();

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    await page.goto("/");
    const region = page.getByRole("region", { name: /where you can study/i });
    const row = await region
      .locator("ul")
      .last()
      .locator("li")
      .first()
      .evaluate((li) => getComputedStyle(li).flexDirection);
    expect(row).toBe("row");

    // The pill is announced with its count as a phrase, not "Australia3".
    const plural = (n: number) => `${n} ${n === 1 ? "school" : "schools"}`;
    const pills = region.getByRole("navigation", { name: "Countries" });
    await expect(
      pills.getByRole("link", {
        name: `${second.nameEn}, ${plural(second.schoolCount)}`,
      }),
    ).toBeVisible();
    // An unselected pill's border is the 3:1 control border, not the hairline.
    const border = await pills
      .getByRole("link", {
        name: `${second.nameEn}, ${plural(second.schoolCount)}`,
      })
      .evaluate((el) => getComputedStyle(el).borderTopColor);
    expect(border).toBe("rgb(122, 112, 116)");

    // A city tile's link is named for the city, not for its illustration.
    await page.goto(`/?destination=${first.code}`);
    const city = first.cities[0];
    await expect(
      page
        .getByRole("region", { name: /where you can study/i })
        .getByRole("link", {
          name: `${city.nameEn}, ${first.nameEn}, ${plural(city.schoolCount)}`,
        }),
    ).toHaveCount(1);
    await expect(
      page.getByText(/Illustration|Photo of the city by/).first(),
    ).toBeVisible();
    await context.close();
  });

  test("the hero does not shift when the webfonts swap in", async ({
    browser,
    baseURL,
  }) => {
    // The 90px reflow of the display headline moved the search form under the
    // thumb: 0.12 CLS at 320px. Metric-matched fallbacks keep it small.
    //
    // This is the LATE-font case (the preloaded Arabic files arriving after the
    // first paint, as on a slow connection); the normal load is swept over every
    // phone width in the next test. The swap is measured between two states the test controls: the webfont
    // files are HELD (every request waits), so the page is drawn in the
    // fallback faces, and then RELEASED. That makes the measurement the swap
    // and nothing else, whatever the network does.
    //
    // What it cannot control is the fallback face itself: that is a font the
    // system supplies (`local(...)` in globals.css), and a runner may not have
    // it. A metric-matched fallback can only be tested where the face it is
    // matched to loaded, so each script asks the browser whether its fallback
    // face resolved here. Latin falls back to Arial or Liberation Sans, which
    // every runner this project uses has, and is always held to the bound. The
    // Arabic faces are matched to DejaVu Sans; where it is missing the page
    // falls back to some other, unadjusted Arabic face, the product makes no
    // promise about that, and the test says so in an annotation instead of
    // guessing at a tolerance for a font nobody chose. (The CI runner is such a
    // case: the same page that shifts 0.02 here shifted 0.15 there.)
    const MAX_CLS = 0.05;

    for (const locale of ["en", "ar"] as const) {
      const fallbackFamily =
        locale === "ar" ? "Plex Arabic Fallback" : "Plex Sans Fallback";
      const webfontFamily =
        locale === "ar" ? "IBM Plex Sans Arabic" : "IBM Plex Sans";
      const sample = locale === "ar" ? "ادرس" : "Study";

      for (const width of [320, 390]) {
        const context = await browser.newContext({
          viewport: { width, height: 800 },
        });
        await context.addCookies([
          { name: "bk_locale", value: locale, url: baseURL! },
        ]);
        const page = await context.newPage();
        await page.addInitScript(() => {
          (window as unknown as { __cls: number }).__cls = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const shift = entry as PerformanceEntry & {
                value: number;
                hadRecentInput: boolean;
              };
              if (!shift.hadRecentInput)
                (window as unknown as { __cls: number }).__cls += shift.value;
            }
          }).observe({ type: "layout-shift", buffered: true });
        });

        // Hold the webfonts.
        let release!: () => void;
        const released = new Promise<void>((resolve) => (release = resolve));
        await page.route("**/*.woff2", async (route) => {
          await released;
          await route.continue().catch(() => {});
        });

        await page.goto("/", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

        // Did the fallback faces this script uses resolve on this machine?
        const fallbackResolved = await page.evaluate(
          async ([family, text]) => {
            try {
              const loaded = await Promise.all(
                ["400", "600"].map((weight) =>
                  document.fonts.load(`${weight} 40px "${family}"`, text),
                ),
              );
              return loaded.every((faces) => faces.length > 0);
            } catch {
              return false;
            }
          },
          [fallbackFamily, sample],
        );
        const held = await page.evaluate(
          (family) =>
            [...document.fonts].filter(
              (face) =>
                face.family.includes(family) && face.status === "loaded",
            ).length,
          webfontFamily,
        );
        expect(held, "the webfonts are still held").toBe(0);
        const before = await page.evaluate(() => {
          const form = document.querySelector("main form");
          return form ? form.getBoundingClientRect().top : -1;
        });

        // Release them and wait for the swap.
        release();
        await expect
          .poll(() =>
            page.evaluate(
              (family) =>
                [...document.fonts].some(
                  (face) =>
                    face.family.includes(family) && face.status === "loaded",
                ),
              webfontFamily,
            ),
          )
          .toBe(true);
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(800);

        const after = await page.evaluate(() => {
          const form = document.querySelector("main form");
          return form ? form.getBoundingClientRect().top : -1;
        });
        const cls = await page.evaluate(
          () => (window as unknown as { __cls: number }).__cls,
        );
        const detail = `${locale} ${width}px: form top ${before} to ${after}, CLS ${cls.toFixed(3)}, fallback ${fallbackResolved ? "resolved" : "missing"}`;

        if (fallbackResolved) {
          expect(cls, detail).toBeLessThan(MAX_CLS);
        } else {
          test.info().annotations.push({
            type: "fallback font missing",
            description: `${detail}. The metric-matched ${fallbackFamily} faces did not resolve on this machine, so the swap is to an unadjusted system face and is not held to ${MAX_CLS}.`,
          });
          // Still true everywhere: the page is whole after the swap.
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          await expect(page.locator("main form").first()).toBeVisible();
          expect(
            await page.evaluate(
              () =>
                document.documentElement.scrollWidth -
                document.documentElement.clientWidth,
            ),
          ).toBeLessThanOrEqual(0);
        }
        // The Latin faces are matched to fonts every runner here has.
        if (locale === "en") expect(fallbackResolved, detail).toBe(true);
        await context.close();
      }
    }
  });

  for (const locale of ["en", "ar"] as const) {
    test(`the hero does not shift at any phone width from 320 to 440px (${locale})`, async ({
      browser,
      baseURL,
    }) => {
      // Natural load, cold cache, every 2px. The Arabic headline sits close to
      // a line break at some width for every font size, so a swap from a
      // fallback face to Plex Sans Arabic moves the search form by a line in a
      // band a few pixels wide: found at 412 to 424px in the browser review,
      // where checking only 320 and 390 saw nothing. The Arabic files are
      // preloaded (layout.tsx), so on a normal load there is no swap to shift.
      test.setTimeout(240_000);
      const bad: string[] = [];
      for (let width = 320; width <= 440; width += 2) {
        const context = await browser.newContext({
          viewport: { width, height: 800 },
        });
        await context.addCookies([
          { name: "bk_locale", value: locale, url: baseURL! },
        ]);
        const page = await context.newPage();
        await page.addInitScript(() => {
          (window as unknown as { __cls: number }).__cls = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const shift = entry as PerformanceEntry & {
                value: number;
                hadRecentInput: boolean;
              };
              if (!shift.hadRecentInput)
                (window as unknown as { __cls: number }).__cls += shift.value;
            }
          }).observe({ type: "layout-shift", buffered: true });
        });
        await page.goto("/");
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        const cls = await page.evaluate(
          () => (window as unknown as { __cls: number }).__cls,
        );
        if (cls >= 0.05) bad.push(`${width}px: ${cls.toFixed(3)}`);
        await context.close();
      }
      expect(bad, `CLS of 0.05 or more at: ${bad.join(", ")}`).toEqual([]);
    });
  }

  test("states plainly that the platform is not a government authority", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("contentinfo").getByText(/not a government authority/i),
    ).toBeVisible();
  });

  for (const locale of ["en", "ar"] as const) {
    test(`shows a short reassurance block in plain text, no script needed (${locale})`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      await context.addCookies([
        { name: "bk_locale", value: locale, url: baseURL! },
      ]);
      const page = await context.newPage();
      await page.goto("/");
      const block = page.locator(
        "section[aria-labelledby=reassurance-heading]",
      );
      await expect(block).toBeVisible();
      await expect(block.getByRole("listitem")).toHaveCount(3);
      await expect(block.getByRole("link")).toHaveAttribute(
        "href",
        "/how-it-works",
      );
      await expect(block).toContainText(
        locale === "en" ? "not a government authority" : "ليست جهة حكومية",
      );
      await context.close();
    });
  }

  test("shows the journey stages without JavaScript", async ({ browser }) => {
    // The stages are scroll-revealed. The reveal must be an enhancement, so
    // with JavaScript disabled the content has to be there and VISIBLE — not
    // present-but-transparent. This is the regression test for hiding in CSS
    // and revealing in JS, which rendered all nine as blank space.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    await page.goto("/");
    const journey = page.getByRole("region", {
      name: /what happens after you choose/i,
    });
    await expect(journey.getByRole("listitem").first()).toBeVisible();
    await expect(journey.getByRole("listitem")).toHaveCount(9);

    await context.close();
  });

  test("the search form reaches the results page without JavaScript", async ({
    browser,
  }) => {
    // A plain GET form, so the homepage's primary action works before (or
    // without) hydration.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    await page.goto("/");
    await page.getByLabel("Search by school name").fill("Thames");
    await page.getByRole("button", { name: "Search" }).click();

    await expect(page).toHaveURL(/\/schools\?.*name=Thames/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Find a school" }),
    ).toBeVisible();

    await context.close();
  });
});

test.describe("school search", () => {
  test("lists schools and opens one", async ({ page }) => {
    await page.goto("/schools");

    const firstSchool = schoolLinks(page).first();
    await expect(firstSchool).toBeVisible();
    await firstSchool.click();

    // Every card used to link to a page that did not exist.
    await expect(page).toHaveURL(/\/schools\/[a-z0-9-]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // The band says the accreditations are the school's own claim (W5
    // reworded "Accreditations reported by the school" to this one clause).
    await expect(
      page.locator("header").getByText("Reported by the school:"),
    ).toBeVisible();
  });

  test("keeps a filtered search in the URL", async ({ page }) => {
    await page.goto("/schools?country=gb");

    const country = page
      .getByRole("complementary", { name: "Filters" })
      .getByRole("combobox", { name: "Destination country" });
    await expect(country).toHaveValue("gb");
    // Reloading the same address must reproduce the same search.
    await page.reload();
    await expect(country).toHaveValue("gb");
  });

  test("says which currency a price sort is using", async ({ page }) => {
    await page.goto("/schools?sort=price_asc&currency=GBP");

    // Choosing a price sort silently narrows the results to one currency, so
    // the page has to say so rather than appear to have lost schools.
    await expect(page.getByText(/sorted by price in GBP/i)).toBeVisible();
    await expect(
      page.getByText(/never converted between currencies/i),
    ).toBeVisible();
  });

  test("explains a bad query string instead of erroring", async ({ page }) => {
    // A price sort with no currency is a mistake the page names itself, in the
    // visitor's language, beside the field. A hand-edited or stale link must
    // not produce a 500 page.
    const response = await page.goto("/schools?sort=price_asc");

    expect(response?.status()).toBe(200);
    // Scoped by heading: Next renders its own empty `role="alert"` route
    // announcer on every page, so a bare alert lookup is ambiguous.
    const alert = page
      .getByRole("alert")
      .filter({ hasText: /check your filters/i });
    await expect(alert).toContainText(/choose a currency to sort by price/i);

    // A value the page can check against its own lists is named in the
    // visitor's language, not as a raw schema message.
    const level = await page.goto("/schools?level=Z9");
    expect(level?.status()).toBe(200);
    await expect(
      page.getByRole("alert").filter({ hasText: /check your filters/i }),
    ).toContainText(/English level is not one we offer/i);

    // A value only the service can judge keeps its English message.
    const bad = await page.goto(`/schools?name=${"a".repeat(201)}`);
    expect(bad?.status()).toBe(200);
    const rejected = page
      .getByRole("alert")
      .filter({ hasText: /that search could not be run/i });
    await expect(rejected).toContainText(/name/i);
  });

  test("returns 404 for a school that does not exist", async ({ page }) => {
    const response = await page.goto("/schools/no-such-school-anywhere");
    expect(response?.status()).toBe(404);
  });
});

test.describe("health endpoint", () => {
  test("reports database connectivity", async ({ request }) => {
    const response = await request.get("/api/v1/health");
    const body = await response.json();

    expect(body.data.checks.database.status).toBe("ok");
    expect(body.data.checks.migrations.status).toBe("ok");
    expect(response.status()).toBe(200);
  });
});

test.describe("destinations endpoint", () => {
  test("only offers destinations that have schools", async ({ request }) => {
    const response = await request.get("/api/v1/destinations");
    expect(response.status()).toBe(200);

    const { data } = await response.json();
    expect(data.countries.length).toBeGreaterThan(0);
    expect(data.currencies.length).toBeGreaterThan(0);

    for (const country of data.countries) {
      expect(country.schoolCount).toBeGreaterThan(0);
      for (const city of country.cities) {
        expect(city.schoolCount).toBeGreaterThan(0);
      }
    }
  });
});

test.describe("the language switch", () => {
  test("refuses a form posted from another site", async ({ request }) => {
    const response = await request.post("/api/v1/preferences/locale", {
      headers: { origin: "https://evil.example" },
      form: { locale: "ar", returnTo: "/" },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(403);
  });

  test("refuses JSON smuggled in a cross-site text/plain form", async ({
    request,
  }) => {
    // A plain HTML form can post `enctype="text/plain"`, and a body shaped
    // like `{"locale":"x=","locale":"ar"}` parses as JSON. Found in review:
    // the Origin check only covered urlencoded posts.
    const response = await request.post("/api/v1/preferences/locale", {
      headers: {
        origin: "https://evil.example",
        "content-type": "text/plain",
      },
      data: '{"locale":"x=","locale":"ar"}',
    });
    expect(response.status()).toBe(403);
  });

  test("answers a malformed form body with 422, not 500", async ({
    request,
  }) => {
    const response = await request.post("/api/v1/preferences/locale", {
      headers: {
        "content-type": "application/x-www-form-urlencoded-but-not-really",
      },
      data: "%%%",
    });
    expect(response.status()).toBe(422);
  });
});

test.describe("malformed request bodies", () => {
  test("get a 422 from a JSON route, not a 500", async ({ request }) => {
    // Every JSON route reads its body through readJsonBody. This checks one
    // real route end to end, through the production build.
    const response = await request.post("/api/v1/auth/login", {
      headers: { "Content-Type": "application/json" },
      data: '{"email":',
    });
    expect(response.status()).toBe(422);
    expect((await response.json()).error.code).toBe("validation_failed");
  });
});

test.describe("form fields on a phone", () => {
  test("are at least 16px, so iOS does not zoom the page on focus", async ({
    browser,
  }) => {
    // iOS Safari zooms in when a field under 16px takes focus and stays
    // zoomed. Several fields were 14px at every width.
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();

    for (const path of ["/", "/schools", "/login", "/register"]) {
      await page.goto(path);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll("main input, main select, main textarea")]
          .filter((el) => (el as HTMLInputElement).type !== "hidden")
          .filter((el) => (el as HTMLInputElement).type !== "checkbox")
          .filter((el) => (el as HTMLInputElement).type !== "radio")
          .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
          .map((el) => el.id || el.getAttribute("name") || el.tagName),
      );
      expect(small, `fields under 16px on ${path}`).toEqual([]);
    }

    await context.close();
  });
});

test.describe("scroll-linked background (D-0078)", () => {
  test("the journey band has its photographs and the first one shows", async ({
    page,
  }) => {
    await page.goto("/");
    const band = page.getByRole("region", {
      name: /what happens after you choose/i,
    });
    const slides = band.locator(".bk-backdrop-slide");
    await expect(slides).toHaveCount(3);
    await band.scrollIntoViewIfNeeded();
    await expect(slides.nth(0)).toHaveCSS("opacity", "1");
    await expect(slides.nth(1)).toHaveCSS("opacity", "0");
    await expect(band.getByRole("listitem")).toHaveCount(9);
  });

  test("scrolling through the band changes the photograph", async ({
    page,
  }) => {
    await page.goto("/");
    const band = page.getByRole("region", {
      name: /what happens after you choose/i,
    });
    await band.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + rect.bottom - 200);
    });
    const backdrop = band.locator(".bk-backdrop");
    await expect(backdrop).toHaveAttribute("data-active", "2");
  });

  test("under reduced motion the first photograph stays", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(`${baseURL}/`);
    const band = page.getByRole("region", {
      name: /what happens after you choose/i,
    });
    await band.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + rect.bottom - 200);
    });
    await expect(band.locator(".bk-backdrop")).not.toHaveAttribute(
      "data-active",
      /.*/,
    );
    await expect(band.locator(".bk-backdrop-slide").nth(0)).toHaveCSS(
      "opacity",
      "1",
    );
    await context.close();
  });
});
