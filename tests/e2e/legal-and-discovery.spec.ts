import { expect, test } from "@playwright/test";

import { caller, newPage, stamp } from "./a11y-helpers";

/**
 * The legal pages, the consent box, the privacy request flow, the crawler
 * files and the response headers: the parts of the launch checklist that a
 * browser can see. Runs against the production build (playwright.config.ts).
 */

test.describe("legal pages", () => {
  for (const [path, title] of [
    ["/privacy", "Privacy notice"],
    ["/terms", "Terms of use"],
    ["/cookies", "Cookie notice"],
  ] as const) {
    test(`${path} renders in English and Arabic`, async ({
      page,
      context,
      baseURL,
    }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(page).toHaveTitle(new RegExp(title));

      await context.addCookies([
        { name: "bk_locale", value: "ar", url: baseURL! },
      ]);
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(
        title,
      );
    });
  }

  test("every internal link on the home page and in the footer works", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    const hrefs = await page
      .locator('a[href^="/"]')
      .evaluateAll((links) =>
        [...new Set(links.map((a) => a.getAttribute("href")!))].filter(
          (href) => !href.startsWith("/api/"),
        ),
      );
    expect(hrefs).toEqual(
      expect.arrayContaining(["/privacy", "/terms", "/cookies"]),
    );
    for (const href of hrefs) {
      const response = await request.get(href);
      expect(response.status(), href).toBeLessThan(400);
    }
  });
});

test.describe("registration consent", () => {
  test("cannot be submitted without agreeing, and links to both documents", async ({
    page,
  }) => {
    await page.goto("/register");
    await page.getByLabel("First name").fill("Consent");
    await page.getByLabel("Last name").fill("Check");
    await page
      .getByLabel("Email", { exact: true })
      .fill(`consent-${stamp()}@example.test`);
    await page.getByLabel("Password").fill("a long enough password");

    const posted: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/auth/register")) posted.push(r.url());
    });
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("checkbox")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    // In the error summary and beside the box.
    await expect(page.getByText("Tick the box to agree")).toHaveCount(2);
    expect(posted).toEqual([]);

    const terms = page
      .locator("main")
      .getByRole("link", { name: /terms of use/i });
    await expect(terms).toHaveAttribute("href", "/terms");
    await expect(
      page.locator("main").getByRole("link", { name: /privacy notice/i }),
    ).toHaveAttribute("href", "/privacy");

    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboard");
  });

  test("a bot that fills the hidden field gets no account", async ({
    page,
  }) => {
    const api = await newPage(page.context().browser()!);
    const response = await caller(api)("POST", "/api/v1/auth/register", {
      email: `bot-${stamp()}@example.test`,
      password: "a long enough password",
      role: "student",
      firstName: "Bot",
      lastName: "Filler",
      bkTrap: "https://spam.example",
    });
    expect(response.status).toBe(422);
  });

  test("a filled trap submitted too fast gets no account either", async ({
    request,
  }) => {
    const response = await request.post("/api/v1/auth/register", {
      data: {
        email: `fast-${stamp()}@example.test`,
        password: "a long enough password",
        role: "student",
        firstName: "Fast",
        lastName: "Filler",
        bkTrap: "filled",
        bkElapsedMs: 300,
      },
    });
    expect(response.status()).toBe(422);
  });

  // The trap is no longer a gate on its own (D-0065): a person whose password
  // manager filled it, and who took their time, gets through, and what stops a
  // flood is the per-address registration limit (10 an hour), which sits in
  // front of the trap and still holds when the trap passes.
  test("the registration rate limit still applies when the trap passes", async ({
    request,
  }) => {
    const address = `198.51.100.${1 + Math.floor(Math.random() * 250)}`;
    const register = (n: number) =>
      request.post("/api/v1/auth/register", {
        headers: { "x-forwarded-for": address },
        data: {
          email: `limit-${n}-${stamp()}@example.test`,
          password: "a long enough password",
          role: "student",
          firstName: "Limit",
          lastName: "Check",
          bkTrap: "filled-by-a-password-manager",
          bkElapsedMs: 8000,
        },
      });
    for (let n = 0; n < 10; n++) {
      expect((await register(n)).status(), `account ${n + 1}`).toBe(201);
    }
    expect((await register(10)).status()).toBe(429);
  });
});

test.describe("privacy requests", () => {
  test("a signed-in person can ask for deletion once, and sees it", async ({
    page,
  }) => {
    await page.goto("/register");
    await page.getByLabel("First name").fill("Privacy");
    await page.getByLabel("Last name").fill("Asker");
    await page
      .getByLabel("Email", { exact: true })
      .fill(`privacy-${stamp()}@example.test`);
    await page.getByLabel("Password").fill("a long enough password");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboard");

    await page.getByRole("link", { name: "Privacy requests" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Privacy requests",
    );
    await expect(page.getByText("You have not made a request.")).toBeVisible();

    // The first click only asks. Cancel sends nothing and returns focus.
    const ask = page.getByRole("button", { name: "Ask for deletion" });
    await ask.click();
    const dialog = page.getByRole("dialog", { name: "Delete your data?" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(ask).toBeFocused();
    await expect(page.getByText("You have not made a request.")).toBeVisible();

    // The second click sends it.
    await ask.click();
    await dialog.getByRole("button", { name: "Yes, request deletion" }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByText("Received, waiting for our answer"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Ask for deletion" }),
    ).toBeDisabled();
    // Focus lands on the confirmation, not on nothing.
    await expect(page.getByText("Request sent.")).toBeFocused();
  });

  test("redirects a visitor to sign in", async ({ page }) => {
    await page.goto("/account/privacy");
    await expect(page).toHaveURL(
      /\/login\?next=(%2F|\/)account(%2F|\/)privacy/,
    );
  });
});

test.describe("crawlers, previews and headers", () => {
  // The site is PRIVATE until launch (SITE_INDEXING, D-0010/launch gate): the
  // default build tells every crawler to stay away. These run on the default
  // server; the two "open" tests below run only when it was built with
  // SITE_INDEXING=on (`SITE_INDEXING=on pnpm test:e2e`).
  const siteOpen = process.env.SITE_INDEXING === "on";

  test("while the site is private, robots.txt disallows everything, offers no sitemap, and every response says noindex", async ({
    request,
  }) => {
    test.skip(siteOpen, "built with SITE_INDEXING=on");
    const body = await (await request.get("/robots.txt")).text();
    expect(body).toMatch(/^Disallow: \/$/m);
    expect(body).not.toMatch(/^Allow:/m);
    expect(body).not.toMatch(/Sitemap:/i);
    for (const path of [
      "/",
      "/schools",
      "/robots.txt",
      "/api/v1/health",
      // A page that does not exist: the error page carries it too.
      "/no-such-page-anywhere",
    ]) {
      const response = await request.get(path);
      expect(
        response.headers()["x-robots-tag"],
        `X-Robots-Tag on ${path}`,
      ).toBe("noindex, nofollow");
    }
  });

  test("robots.txt keeps crawlers out of the API and signed-in pages and names the sitemap", async ({
    request,
  }) => {
    test.skip(!siteOpen, "the site is private by default");
    const body = await (await request.get("/robots.txt")).text();
    for (const path of ["/api/", "/dashboard", "/account/", "/admin/"]) {
      expect(body).toContain(`Disallow: ${path}`);
    }
    expect(body).toMatch(/Sitemap: https?:\/\/.+\/sitemap\.xml/);
  });

  test("robots.txt never hides a page that should be found", async ({
    request,
  }) => {
    test.skip(!siteOpen, "the site is private by default");
    const body = await (await request.get("/robots.txt")).text();
    const rules = [...body.matchAll(/^Disallow: (.+)$/gm)].map((m) => m[1]);
    // Robots rules match by prefix; "$" ends the match.
    const blocks = (rule: string, path: string) =>
      rule.endsWith("$") ? path === rule.slice(0, -1) : path.startsWith(rule);
    const sitemap = await (await request.get("/sitemap.xml")).text();
    const listed = [
      ...sitemap.matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g),
    ].map((m) => m[1]);
    expect(listed.length).toBeGreaterThan(6);
    for (const path of listed) {
      for (const rule of rules) {
        expect(blocks(rule, path), `${rule} blocks ${path}`).toBe(false);
      }
    }
    // And it does hide the pages it means to.
    for (const path of ["/dashboard", "/school", "/api/v1/health"]) {
      expect(
        rules.some((rule) => blocks(rule, path)),
        path,
      ).toBe(true);
    }
  });

  test("while the site is private, sitemap.xml lists nothing", async ({
    request,
  }) => {
    test.skip(siteOpen, "built with SITE_INDEXING=on");
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    expect(await response.text()).not.toMatch(/<loc>/);
  });

  test("sitemap.xml lists the public pages and the schools", async ({
    request,
  }) => {
    test.skip(!siteOpen, "the site is private by default");
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).toContain("/how-it-works");
    expect(body).toContain("/privacy");
    for (const path of ["/support", "/visa", "/advisor"]) {
      expect(body, path).toMatch(new RegExp(`${path}</loc>`));
    }
    expect(body).toMatch(/\/schools\/[a-z0-9-]+</);
    expect(body).not.toContain("/dashboard");
    // Pages that send a visitor to sign in are not advertised.
    expect(body).not.toContain("/complaints");
  });

  test("signed-in pages ask not to be indexed", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
  });

  test("a shared link has a preview image, a description and a canonical address", async ({
    page,
    request,
  }) => {
    await page.goto("/how-it-works?utm_source=test");
    const image = await page
      .locator('meta[property="og:image"]')
      .getAttribute("content");
    expect(image).toBeTruthy();
    const png = await request.get(new URL(image!).pathname);
    expect(png.status()).toBe(200);
    expect(png.headers()["content-type"]).toContain("image/png");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /.+/,
    );
    const canonical = await page
      .locator('link[rel="canonical"]')
      .getAttribute("href");
    expect(canonical).toMatch(/\/how-it-works$/);
  });

  test("pages carry HSTS and a nonce-based policy that changes per request", async ({
    request,
  }) => {
    const first = await request.get("/");
    const second = await request.get("/");
    expect(first.headers()["strict-transport-security"]).toContain("max-age=");
    const policy = first.headers()["content-security-policy"];
    expect(policy).toMatch(/script-src 'self' 'nonce-/);
    expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(second.headers()["content-security-policy"]).not.toBe(policy);
  });

  test("the public health check says whether it works and nothing about the deployment", async ({
    request,
  }) => {
    const { data } = await (await request.get("/api/v1/health")).json();
    expect(data.status).toBe("ok");
    expect(JSON.stringify(data)).not.toMatch(/latency|applied|expected/);
  });

  test("a cross-site write to the API is refused", async ({ request }) => {
    const response = await request.post("/api/v1/auth/login", {
      headers: {
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      data: { email: "a@b.co", password: "x" },
    });
    expect(response.status()).toBe(403);
  });
});

test.describe("the Content-Security-Policy in a real browser", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`no page breaks its own policy (${locale})`, async ({
      page,
      context,
      baseURL,
    }) => {
      await context.addCookies([
        { name: "bk_locale", value: locale, url: baseURL! },
      ]);
      const problems: string[] = [];
      page.on("console", (message) => {
        if (
          message.type() === "error" ||
          /Content Security Policy|Refused to/i.test(message.text())
        ) {
          problems.push(message.text().slice(0, 200));
        }
      });
      page.on("pageerror", (error) => problems.push(error.message));

      const visit = async (path: string) => {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
      };
      for (const path of [
        "/",
        "/schools",
        "/how-it-works",
        "/privacy",
        "/login",
        "/register",
      ]) {
        await visit(path);
      }
      // A school page, reached the way a visitor reaches it.
      await visit("/schools");
      await page.locator('main a[href^="/schools/"]').first().click();
      await page.waitForLoadState("networkidle");

      expect(problems).toEqual([]);
    });
  }
});

test.describe("switching language", () => {
  test("changes language in place: same page, scroll kept, fonts ready", async ({
    page,
  }) => {
    await page.goto("/schools?country=gb");
    await page.evaluate(() => {
      window.scrollTo(0, 400);
      (window as unknown as { __same: boolean }).__same = true;
    });
    let loads = 0;
    page.on("load", () => loads++);

    // A real mouse click: the page must not scroll or reload.
    const toggle = page.locator("header").getByRole("button", { name: "عربي" });
    const box = (await toggle.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page).toHaveTitle(/معهد/);
    expect(
      await page.evaluate(
        () => (window as unknown as { __same?: boolean }).__same,
      ),
    ).toBe(true);
    expect(loads).toBe(0);
    expect(await page.evaluate(() => Math.round(scrollY))).toBeGreaterThan(300);
    // The Arabic face is a loaded face on this very first Arabic view.
    expect(
      await page.evaluate(() =>
        document.fonts.check('400 16px "IBM Plex Sans Arabic"', "ن"),
      ),
    ).toBe(true);
    // The choice was saved, and survives a reload.
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");

    // And back.
    await page
      .locator("header")
      .getByRole("button", { name: "English" })
      .click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  });

  test("keeps the filters in the address when it switches", async ({
    page,
  }) => {
    await page.goto("/schools?country=gb");
    await page.locator("header").getByRole("button", { name: "عربي" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    expect(new URL(page.url()).searchParams.get("country")).toBe("gb");
  });

  test("falls back to the plain form post when the call fails", async ({
    page,
  }) => {
    await page.goto("/how-it-works");
    // Refuse the fetch only; the form post that follows must go through.
    let refused = 0;
    await page.route("**/api/v1/preferences/locale", async (route) => {
      const request = route.request();
      if (request.headers()["content-type"]?.includes("application/json")) {
        refused++;
        return route.abort("failed");
      }
      return route.continue();
    });
    await page.locator("header").getByRole("button", { name: "عربي" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    expect(refused).toBe(1);
    await expect(page).toHaveURL(/\/how-it-works$/);
  });
});
