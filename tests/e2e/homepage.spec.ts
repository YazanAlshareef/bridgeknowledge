import { expect, test } from "@playwright/test";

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
    // The filter bar reflects the incoming URL, not just the results — a
    // visitor arriving from this link can see what narrowed the list and
    // change or clear it from here.
    await expect(
      page.getByRole("combobox", { name: "Course type" }),
    ).toHaveValue(first);
    // And the list is not empty: every offered type has a school.
    await expect(
      page.getByRole("link", { name: /view school/i }).first(),
    ).toBeVisible();
  });

  test("switches to Arabic and back, right to left", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

    // The toggle is labelled in the language it switches TO.
    await page.locator("header").getByRole("button", { name: "عربي" }).click();

    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "ادرس الإنجليزي",
    );
    // The compliance line is translated too, not left behind in English.
    await expect(page.getByText(/ليست جهة حكومية/)).toBeVisible();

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

    await page.goto("/schools");
    await expect(page.locator("main")).not.toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "دوّر على معهد",
    );

    await page.getByRole("link", { name: "تفاصيل المعهد" }).first().click();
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
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/dashboard/);

    await page.locator("header").getByRole("button", { name: "عربي" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("لوحتي");

    // Start an application and reach the journey, in Arabic.
    await page.goto("/schools");
    await page.getByRole("link", { name: "تفاصيل المعهد" }).first().click();
    await page.getByRole("button", { name: "بدء الطلب" }).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]+/);
    await expect(page.getByRole("heading", { name: "رحلتك" })).toBeVisible();
    // The simulated flight search says so in Arabic as well.
    await expect(page.getByText("بحث رحلات تجريبي.")).toBeVisible();

    // Submit, then withdraw: withdrawing asks first.
    await page.getByRole("button", { name: "أرسل الطلب" }).click();
    await page.getByRole("button", { name: "اسحب الطلب" }).click();
    await expect(page.getByText(/متأكد تبي تسحب الطلب/)).toBeVisible();
    // Focus starts on the safe choice, so Enter does not withdraw.
    await expect(page.getByRole("button", { name: "لا، خلّه" })).toBeFocused();
    await page.getByRole("button", { name: "لا، خلّه" }).click();
    await expect(page.getByText(/متأكد تبي تسحب الطلب/)).toHaveCount(0);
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
    await page.getByRole("button", { name: "إيه، كمّل" }).click();
    expect((await withdrawn).ok()).toBe(true);
    await page.goto("/dashboard");
    await expect(page.getByText("انسحبت").first()).toBeVisible();
  });

  test("signs in and registers in Arabic", async ({ page }) => {
    await page.goto("/");
    await page.locator("header").getByRole("button", { name: "عربي" }).click();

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
  }) => {
    await page.goto("/");

    const explorer = page.getByRole("region", {
      name: /where you can study/i,
    });
    const countries = explorer.getByRole("navigation", { name: "Countries" });
    const second = countries.getByRole("link").nth(1);
    const name = (await second.innerText()).replace(/\s*\d+\s*$/, "");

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

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `horizontal overflow in ${locale}`).toBe(0);

      await context.close();
    }
  });

  test("states plainly that the platform is not a government authority", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText(/not a government authority/i)).toBeVisible();
  });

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

    const firstSchool = page
      .getByRole("link", { name: /view school/i })
      .first();
    await expect(firstSchool).toBeVisible();
    await firstSchool.click();

    // Every card used to link to a page that did not exist.
    await expect(page).toHaveURL(/\/schools\/[a-z0-9-]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByText(/accreditations reported by the school/i).first(),
    ).toBeVisible();
  });

  test("keeps a filtered search in the URL", async ({ page }) => {
    await page.goto("/schools?country=gb");

    await expect(page.getByRole("combobox", { name: "Country" })).toHaveValue(
      "gb",
    );
    // Reloading the same address must reproduce the same search.
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Country" })).toHaveValue(
      "gb",
    );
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
    // A price sort with no currency is rejected by the API. A hand-edited or
    // stale link must not produce a 500 page.
    const response = await page.goto("/schools?sort=price_asc");

    expect(response?.status()).toBe(200);
    // Scoped by heading: Next renders its own empty `role="alert"` route
    // announcer on every page, so a bare alert lookup is ambiguous.
    const alert = page
      .getByRole("alert")
      .filter({ hasText: /that search could not be run/i });
    await expect(alert).toContainText(/currency/i);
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
