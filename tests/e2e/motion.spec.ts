import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";

import {
  chooseFirstCourse,
  hydrated,
  openSchool,
  registerStudent,
  schoolLinks,
  transitionsDone,
} from "./helpers";

/**
 * The motion pass (W8, D-0034).
 *
 * Motion is an enhancement, so the first things proved are the failures it
 * must not cause: with `prefers-reduced-motion: reduce`, and with JavaScript
 * off, every word and control is visible and works. Then, with motion on, the
 * transitions run, leave nothing behind and can be interrupted.
 */

type Locale = "en" | "ar";

async function openPage(
  browser: Browser,
  baseURL: string | undefined,
  options: BrowserContextOptions & { locale?: Locale } = {},
): Promise<Page> {
  const { locale = "en", ...rest } = options;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...rest,
  });
  await context.addCookies([
    { name: "bk_locale", value: locale, url: baseURL! },
  ]);
  return context.newPage();
}

/**
 * Record every `startViewTransition` call and the names that were on the page
 * when it started, so a test can see that a transition ran without having to
 * catch it mid-flight.
 */
async function spyOnViewTransitions(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __vt: string[][] };
    w.__vt = [];
    const original = document.startViewTransition?.bind(document);
    if (!original) return;
    document.startViewTransition = ((update: () => void) => {
      w.__vt.push(
        [...document.querySelectorAll<HTMLElement>("*")]
          .filter((el) => el.style.viewTransitionName)
          .map((el) => el.style.viewTransitionName),
      );
      return original(update);
    }) as typeof document.startViewTransition;
  });
}

const transitionsStarted = (page: Page) =>
  page.evaluate(() => (window as unknown as { __vt: string[][] }).__vt);

/** Elements that still carry a `view-transition-name`, and the root's class. */
const leftovers = (page: Page) =>
  page.evaluate(() => ({
    names: [...document.querySelectorAll<HTMLElement>("*")]
      .filter((el) => el.style.viewTransitionName)
      .map((el) => el.style.viewTransitionName),
    rootClass: document.documentElement.className,
  }));

const overflow = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

const resultsHeading = (page: Page) =>
  page.locator('[data-vt-scope="results"] h2').first();

test.describe("with prefers-reduced-motion: reduce", () => {
  test("headlines are visible, and nothing is hidden by script", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, { reducedMotion: "reduce" });
    for (const path of ["/", "/how-it-works"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toBeVisible();
      // No hidden class was ever added, so the words are where they are.
      expect(await page.locator(".bk-mask-ready, .bk-mask-in").count()).toBe(0);
      // The word wrappers sit in place: no word is translated.
      const moved = await page
        .locator(".bk-mask-word")
        .evaluateAll(
          (els) =>
            els.filter((el) => getComputedStyle(el).transform !== "none")
              .length,
        );
      expect(moved).toBe(0);
    }
    await page.context().close();
  });

  test("a filter change does not start a view transition and still updates the list", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, { reducedMotion: "reduce" });
    await spyOnViewTransitions(page);
    await page.goto("/schools");
    await hydrated(page);
    const panel = page.locator(".bk-filters-desktop");
    await panel.getByLabel("Destination country").selectOption({ index: 1 });
    await panel.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/country=/);
    await expect(
      page.getByRole("link", { name: /Remove filter/ }).first(),
    ).toBeVisible();
    expect(await transitionsStarted(page)).toEqual([]);
    expect(await leftovers(page)).toEqual({
      names: [],
      rootClass: expect.not.stringContaining("bk-vt"),
    });
    await page.context().close();
  });

  test("a card still opens its school, with no transition", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, { reducedMotion: "reduce" });
    await spyOnViewTransitions(page);
    await page.goto("/schools");
    await hydrated(page);
    const name = (await schoolLinks(page).first().innerText()).trim();
    await schoolLinks(page).first().click();
    await page.waitForURL(/\/schools\/[a-z0-9-]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    expect(await transitionsStarted(page)).toEqual([]);
    await page.context().close();
  });

  test("a toast appears and leaves at once, and a dialog closes at once", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, { reducedMotion: "reduce" });
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Danger" }).click();
    const toast = page.locator("[data-toast-region] > div");
    await expect(toast).toHaveCount(1);
    await toast.getByRole("button", { name: "Dismiss" }).click();
    // No exit to play: it is gone, not leaving.
    await expect(toast).toHaveCount(0);

    const opener = page.getByTestId("open-dialog");
    await opener.click();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(opener).toBeFocused();
    await page.context().close();
  });
});

test.describe("with JavaScript off", () => {
  test("the headlines are in the page, visible and unmasked", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, { javaScriptEnabled: false });
    for (const path of ["/", "/how-it-works"]) {
      await page.goto(path);
      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toBeVisible();
      expect(((await h1.textContent()) ?? "").trim().length).toBeGreaterThan(
        10,
      );
      expect(await page.locator(".bk-mask-ready").count()).toBe(0);
      // Selectable: the words are real text in one heading.
      const selectable = await h1.evaluate(
        (el) => getComputedStyle(el).userSelect !== "none",
      );
      expect(selectable).toBe(true);
    }
    await page.context().close();
  });

  test("search, sort and a card link all work as plain navigation", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, { javaScriptEnabled: false });
    await page.goto("/schools");
    await expect(schoolLinks(page).first()).toBeVisible();
    await page.goto("/schools?sort=name");
    await expect(schoolLinks(page).first()).toBeVisible();
    const href = await schoolLinks(page).first().getAttribute("href");
    await page.goto(href!);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Nothing is named for a transition in server-rendered markup.
    expect((await leftovers(page)).names).toEqual([]);
    await page.context().close();
  });
});

test.describe("with motion", () => {
  test("a filter change cross-fades the results, then leaves no name behind", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await spyOnViewTransitions(page);
    await page.goto("/schools");
    await hydrated(page);
    const before = await resultsHeading(page).innerText();

    const panel = page.locator(".bk-filters-desktop");
    await panel.getByLabel("Destination country").selectOption({ index: 1 });
    await panel.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/country=/);
    await expect(resultsHeading(page)).not.toHaveText(before);

    const started = await transitionsStarted(page);
    expect(started.length).toBeGreaterThanOrEqual(1);
    expect(started[0]).toContain("bk-results");

    // Nothing is left named, and the root class is gone, once it is over.
    await expect.poll(async () => (await leftovers(page)).names).toEqual([]);
    expect((await leftovers(page)).rootClass).not.toContain("bk-vt");
    await page.context().close();
  });

  for (const delay of [0, 700]) {
    test(`the page can be clicked as soon as a transition is marked finished, with the server ${delay === 0 ? "fast" : "slower than the wait cap"}`, async ({
      browser,
      baseURL,
    }) => {
      // Found by CI: the cap timer used to clean the marker up while the browser
      // was still painting the transition's pictures, so a click made when the
      // marker went (which is what a script waits for) landed on <html>.
      const page = await openPage(browser, baseURL);
      await page.route(/_rsc=/, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, delay));
        await route.continue().catch(() => {});
      });
      await page.goto("/schools?country=au");
      await hydrated(page);
      // Every frame: if the browser has transition (pseudo-element) animations
      // playing, the marker must be on the root. It used to come off at the cap
      // while they were still playing.
      await page.evaluate(() => {
        const w = window as unknown as {
          __vtFrames: { marked: number; unmarked: number };
        };
        w.__vtFrames = { marked: 0, unmarked: 0 };
        const tick = () => {
          const playing = document.documentElement
            .getAnimations({ subtree: true })
            .some((a) =>
              Boolean((a.effect as KeyframeEffect | null)?.pseudoElement),
            );
          const marked = /\bbk-vt-/.test(document.documentElement.className);
          if (playing && marked) w.__vtFrames.marked += 1;
          if (playing && !marked) w.__vtFrames.unmarked += 1;
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page
        .getByRole("link", { name: /Remove filter/ })
        .first()
        .click();
      await expect(page).toHaveURL(/\/schools$/);
      await transitionsDone(page);
      const frames = await page.evaluate(
        () =>
          (
            window as unknown as {
              __vtFrames: { marked: number; unmarked: number };
            }
          ).__vtFrames,
      );
      expect(
        frames.marked,
        "the transition ran and was marked",
      ).toBeGreaterThan(0);
      expect(
        frames.unmarked,
        "frames with the transition playing but the root unmarked",
      ).toBe(0);
      // Everything under the pointer is the page, not the transition's pictures.
      for (let sample = 0; sample < 6; sample += 1) {
        const hit = await page.evaluate(() => {
          const logo =
            document.querySelector<HTMLElement>('header a[href="/"]')!;
          const box = logo.getBoundingClientRect();
          return document.elementFromPoint(
            box.x + box.width / 2,
            box.y + box.height / 2,
          )?.tagName;
        });
        expect(hit, `sample ${sample}`).not.toBe("HTML");
        await page.waitForTimeout(40);
      }
      await page.context().close();
    });
  }

  test("a chip link changes the search through a transition and is still a link", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await spyOnViewTransitions(page);
    await page.goto("/schools?country=au");
    await hydrated(page);
    const chip = page.getByRole("link", { name: /Remove filter/ }).first();
    // A real link, with a real address.
    expect(await chip.getAttribute("href")).toBe("/schools");
    await chip.click();
    await expect(page).toHaveURL(/\/schools$/);
    expect((await transitionsStarted(page)).length).toBe(1);
    await expect.poll(async () => (await leftovers(page)).names).toEqual([]);
    await page.context().close();
  });

  test("a modified click on a chip is left to the browser", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await spyOnViewTransitions(page);
    await page.goto("/schools?country=au");
    await hydrated(page);
    const popup = page.context().waitForEvent("page");
    await page
      .getByRole("link", { name: /Remove filter/ })
      .first()
      .click({ modifiers: ["ControlOrMeta"] });
    const opened = await popup;
    // The browser handled the click: the new tab goes to the chip's address.
    await opened.waitForURL(/\/schools$/);
    await opened.close();
    // This page did not navigate and no transition ran.
    await expect(page).toHaveURL(/country=au/);
    expect(await transitionsStarted(page)).toEqual([]);
    await page.context().close();
  });

  test("a second change mid-transition cancels the first and ends on the second", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await spyOnViewTransitions(page);
    await page.goto("/schools?country=au");
    await hydrated(page);
    // Two changes in the same tick: remove the filter, then sort.
    await page.evaluate(() => {
      const chip = document.querySelector<HTMLAnchorElement>(
        'a[aria-label^="Remove filter"]',
      );
      chip?.click();
      const select = document.querySelector<HTMLSelectElement>(
        'select[name="sort"]',
      );
      if (select) {
        select.value = "name";
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    await expect(page).toHaveURL(/\/schools(\?sort=name)?$/);
    await expect
      .poll(async () => (await leftovers(page)).names, { timeout: 10_000 })
      .toEqual([]);
    expect((await leftovers(page)).rootClass).not.toContain("bk-vt");
    // The page is usable: results are there.
    await expect(schoolLinks(page).first()).toBeVisible();
    await page.context().close();
  });

  test("a card morphs into its school: both sides are named for one transition, then cleared", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await spyOnViewTransitions(page);
    await page.goto("/schools");
    await hydrated(page);
    const name = (await schoolLinks(page).nth(1).innerText()).trim();
    await schoolLinks(page).nth(1).click();
    await page.waitForURL(/\/schools\/[a-z0-9-]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);

    const started = await transitionsStarted(page);
    expect(started).toHaveLength(1);
    // The card's picture and name, named from the school's id.
    expect(started[0]).toHaveLength(2);
    expect(started[0][0]).toMatch(/^bk-school-.+-media$/);
    expect(started[0][1]).toMatch(/^bk-school-.+-name$/);

    await expect.poll(async () => (await leftovers(page)).names).toEqual([]);
    await page.context().close();
  });

  test("opening a school in a new tab (modified click) is a plain link", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await spyOnViewTransitions(page);
    await page.goto("/schools");
    await hydrated(page);
    const popup = page.context().waitForEvent("page");
    await schoolLinks(page)
      .first()
      .click({ modifiers: ["ControlOrMeta"] });
    const opened = await popup;
    // A new tab starts at about:blank and navigates afterwards; reading its
    // address (or waiting for "load", which about:blank satisfies) straight
    // away races that navigation.
    await opened.waitForURL(/\/schools\/[a-z0-9-]+$/);
    await expect(page).toHaveURL(/\/schools$/);
    expect(await transitionsStarted(page)).toEqual([]);
    await page.context().close();
  });

  test("the homepage headline plays its mask once and ends where the page began", async ({
    browser,
    baseURL,
  }) => {
    // The size without the script is the size to keep: no layout shift.
    const plain = await openPage(browser, baseURL, {
      javaScriptEnabled: false,
    });
    await plain.goto("/");
    const plainBox = await plain
      .getByRole("heading", { level: 1 })
      .boundingBox();
    const plainText = await plain
      .getByRole("heading", { level: 1 })
      .innerText();
    await plain.context().close();

    const page = await openPage(browser, baseURL);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const h1 = page.getByRole("heading", { level: 1 });
    // The script is early on a local server, so the reveal plays; where it did
    // not (a slow machine), the heading is simply visible, which is also right.
    await expect
      .poll(() => page.locator(".bk-mask").evaluate((el) => el.className))
      .toMatch(/bk-mask(?!-)(?!.*bk-mask-ready)|bk-mask-in/);
    await expect(h1).toHaveText(plainText);
    const box = await h1.boundingBox();
    expect(box!.height).toBeCloseTo(plainBox!.height, 0);
    expect(box!.width).toBeCloseTo(plainBox!.width, 0);
    // After it plays, no word is displaced.
    await expect
      .poll(() =>
        page
          .locator(".bk-mask-word")
          .evaluateAll(
            (els) =>
              els.filter((el) => getComputedStyle(el).transform !== "none")
                .length,
          ),
      )
      .toBe(0);
    await page.context().close();
  });
});

test.describe("scroll reveals (D-0076)", () => {
  const hiddenOnes = (page: Page) =>
    page.locator("[data-reveal].bk-reveal-ready:not(.bk-reveal-in)");

  test("under reduced motion nothing is ever hidden", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, { reducedMotion: "reduce" });
    for (const path of ["/", "/how-it-works", "/schools"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await page.locator("[data-reveal]").count()).toBeGreaterThan(0);
      expect(await page.locator(".bk-reveal-ready").count()).toBe(0);
      const faded = await page
        .locator("[data-reveal]")
        .evaluateAll(
          (els) =>
            els.filter((el) => getComputedStyle(el).opacity !== "1").length,
        );
      expect(faded).toBe(0);
    }
    await page.context().close();
  });

  test("with JavaScript off every revealable element is there", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, { javaScriptEnabled: false });
    for (const path of ["/", "/schools"]) {
      await page.goto(path);
      expect(await page.locator(".bk-reveal-ready").count()).toBe(0);
      const faded = await page
        .locator("[data-reveal]")
        .evaluateAll(
          (els) =>
            els.filter((el) => getComputedStyle(el).opacity !== "1").length,
        );
      expect(faded).toBe(0);
    }
    await page.context().close();
  });

  test("a below-the-fold heading is hidden, then shows once scrolled to, and stays", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    // The page is long: something below the fold is waiting.
    await expect.poll(() => hiddenOnes(page).count()).toBeGreaterThan(0);
    // Nothing in view at load was hidden.
    const inViewHidden = await page
      .locator("[data-reveal].bk-reveal-ready")
      .evaluateAll(
        (els) =>
          els.filter((el) => el.getBoundingClientRect().top < innerHeight)
            .length,
      );
    expect(inViewHidden).toBe(0);

    const last = page.locator("[data-reveal]").last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toHaveClass(/bk-reveal-in/);
    await expect
      .poll(() => last.evaluate((el) => getComputedStyle(el).opacity))
      .toBe("1");
    // It plays once: scrolling away and back does not hide it again.
    await page.evaluate(() => window.scrollTo(0, 0));
    await last.scrollIntoViewIfNeeded();
    expect(await last.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await page.context().close();
  });

  test("no horizontal overflow from the lift or reveal, in Arabic at 390 and 1280", async ({
    browser,
    baseURL,
  }) => {
    for (const width of [390, 1280]) {
      const page = await openPage(browser, baseURL, {
        locale: "ar",
        viewport: { width, height: 844 },
      });
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      await page.waitForTimeout(500);
      expect(await overflow(page), `width ${width}`).toBeLessThanOrEqual(0);
      await page.context().close();
    }
  });
});

test.describe("late scripts", () => {
  test("a headline already on screen is never hidden and replayed when the script is late", async ({
    browser,
    baseURL,
  }) => {
    // Found in the browser review: with the script held back 900 ms the
    // server-painted headline was readable for 1.1 s, then hidden, then raised
    // again. A late script must leave it alone.
    test.setTimeout(60_000);
    for (const [locale, width] of [
      ["en", 1440],
      ["ar", 390],
    ] as const) {
      const page = await openPage(browser, baseURL, {
        locale,
        viewport: { width, height: 844 },
      });
      await page.route("**/_next/static/chunks/*.js", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 900));
        await route.continue().catch(() => {});
      });
      await page.addInitScript(() => {
        const w = window as unknown as { __mask: string[] };
        w.__mask = [];
        document.addEventListener("DOMContentLoaded", () => {
          const el = document.querySelector("h1 .bk-mask");
          if (!el) return;
          w.__mask.push(el.className);
          new MutationObserver(() => w.__mask.push(el.className)).observe(el, {
            attributes: true,
            attributeFilter: ["class"],
          });
        });
      });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      // Readable at once, from the server.
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Wait until the late script has run and React has taken the heading
      // over, then give the (skipped) reveal time it would have needed.
      await page.waitForFunction(
        () => {
          const h1 = document.querySelector("h1");
          return (
            h1 !== null &&
            Object.keys(h1).some((key) => key.startsWith("__reactFiber"))
          );
        },
        undefined,
        { timeout: 10_000 },
      );
      await page.waitForTimeout(800);
      const classes = await page.evaluate(
        () => (window as unknown as { __mask: string[] }).__mask,
      );
      expect(classes.length, "the headline was observed").toBeGreaterThan(0);
      for (const className of classes) {
        expect(className, `${locale}: ${classes.join(" | ")}`).not.toContain(
          "bk-mask-ready",
        );
        expect(className).not.toContain("bk-mask-in");
      }
      // And it is still there, with no word displaced.
      const displaced = await page
        .locator(".bk-mask-word")
        .evaluateAll(
          (els) =>
            els.filter((el) => getComputedStyle(el).transform !== "none")
              .length,
        );
      expect(displaced).toBe(0);
      await page.context().close();
    }
  });
});

test.describe("toasts, dialogs and sheets", () => {
  test("the withdraw toast is raised only once the confirm dialog has gone", async ({
    browser,
    baseURL,
  }) => {
    for (const locale of ["en", "ar"] as const) {
      // The registration helper fills English labels, so register in English
      // and then switch the language.
      const page = await openPage(browser, baseURL);
      await registerStudent(page, `Toast${locale}`);
      await page
        .context()
        .addCookies([{ name: "bk_locale", value: locale, url: baseURL! }]);
      await page.goto("/schools");
      await openSchool(page);
      await chooseFirstCourse(page);
      await page
        .getByRole("button", { name: /start application|قدّم طلبك/i })
        .click();
      await page.waitForURL(/\/applications\/[0-9a-f-]+/);
      await page
        .getByRole("button", { name: /^(Submit application|أرسل الطلب)$/ })
        .click();
      const withdraw = page.getByRole("button", {
        name: /^(Withdraw|اسحب الطلب)$/,
      });
      await expect(withdraw).toBeVisible();

      // Record, for every toast added, how many modal dialogs were open.
      await page.evaluate(() => {
        const w = window as unknown as { __toastOpen: number[] };
        w.__toastOpen = [];
        const region = document.querySelector("[data-toast-region]")!;
        new MutationObserver((records) => {
          for (const record of records) {
            if (record.addedNodes.length > 0) {
              w.__toastOpen.push(
                document.querySelectorAll("dialog[open]").length,
              );
            }
          }
        }).observe(region, { childList: true });
      });

      await withdraw.click();
      await page
        .getByRole("button", { name: /^(Yes, go ahead|نعم، تابع)$/ })
        .click();
      const region = page.locator("[data-toast-region]");
      await expect(region).toContainText(
        locale === "ar" ? "تم سحب الطلب" : "Application withdrawn",
      );
      const open = await page.evaluate(
        () => (window as unknown as { __toastOpen: number[] }).__toastOpen,
      );
      // Raised once, and with no modal dialog open when it was.
      expect(open, locale).toEqual([0]);
      await page.context().close();
    }
  });

  test("a toast pauses while hovered, leaves with an exit, and a repeat does not stack", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    const toasts = page.locator("[data-toast-region] > div");
    const success = page.getByRole("button", { name: "Success" });
    await success.scrollIntoViewIfNeeded();
    await success.click();
    await success.click();
    await success.click();
    await expect(toasts).toHaveCount(1);

    // Hover keeps it past its six seconds.
    await toasts.first().hover();
    await page.waitForTimeout(6600);
    await expect(toasts).toHaveCount(1);
    expect(await toasts.first().getAttribute("data-leaving")).toBeNull();

    // Leaving the toast resumes the countdown; it then goes through `leaving`.
    await page.mouse.move(5, 5);
    await expect(toasts).toHaveCount(0, { timeout: 10_000 });
    await page.context().close();
  });

  test("dismissing a toast marks it leaving before it is removed", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => {
      const region = document.querySelector("[data-toast-region]")!;
      (window as unknown as { __seen: boolean }).__seen = false;
      new MutationObserver(() => {
        if (region.querySelector("[data-leaving]")) {
          (window as unknown as { __seen: boolean }).__seen = true;
        }
      }).observe(region, { subtree: true, attributes: true, childList: true });
    });
    await page.getByRole("button", { name: "Danger" }).click();
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.locator("[data-toast-region] > div")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => (window as unknown as { __seen: boolean }).__seen,
      ),
    ).toBe(true);
    await page.context().close();
  });

  test("a dialog plays its exit (data-closing), then closes, and focus returns", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    const opener = page.getByTestId("open-dialog");
    await opener.click();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await page.evaluate(() => {
      (window as unknown as { __closing: boolean }).__closing = false;
      const dialog = document.querySelector("dialog")!;
      new MutationObserver(() => {
        if (dialog.hasAttribute("data-closing")) {
          (window as unknown as { __closing: boolean }).__closing = true;
        }
      }).observe(dialog, {
        attributes: true,
        attributeFilter: ["data-closing"],
      });
    });
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(
      await page.evaluate(
        () => (window as unknown as { __closing: boolean }).__closing,
      ),
    ).toBe(true);
    // No stuck scroll lock and no leftover marker.
    expect(
      await page.evaluate(() => document.documentElement.style.overflow),
    ).toBe("");
    expect(await page.locator("dialog[data-closing]").count()).toBe(0);
    await page.context().close();
  });

  test("a dialog reopened mid-exit stays open", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    const opener = page.getByTestId("open-dialog");
    await opener.click();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    // Close and reopen in the same turn: the exit is cancelled, not finished.
    await page.evaluate(() => {
      document
        .querySelector("dialog")!
        .dispatchEvent(new Event("cancel", { cancelable: true }));
      document
        .querySelector<HTMLButtonElement>('[data-testid="open-dialog"]')!
        .click();
    });
    await page.waitForTimeout(500);
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    expect(await page.locator("dialog[data-closing]").count()).toBe(0);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await page.context().close();
  });

  for (const locale of ["en", "ar"] as const) {
    test(`the filter sheet opens and closes on a phone and returns focus (${locale})`, async ({
      browser,
      baseURL,
    }) => {
      const page = await openPage(browser, baseURL, {
        locale,
        viewport: { width: 390, height: 844 },
      });
      await page.goto("/schools");
      await page.waitForLoadState("networkidle");
      const opener = page.getByRole("button", { name: /Filters|الفلاتر/ });
      await opener.click();
      await expect(page.locator("dialog[open]")).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await expect(opener).toBeFocused();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.context().close();
    });
  }

  test("the sheet's end-edge slide mirrors in Arabic", async ({
    browser,
    baseURL,
  }) => {
    for (const [locale, expected] of [
      ["en", "100%"],
      ["ar", "-100%"],
    ] as const) {
      const page = await openPage(browser, baseURL, { locale });
      await page.goto("/dev/design-system");
      await page.waitForLoadState("networkidle");
      // `--bk-flip` is what the slide's start and end offsets are made from
      // (`calc(100% * var(--bk-flip))`): 1 in English, -1 in Arabic.
      const flip = await page.evaluate(() =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--bk-flip")
          .trim(),
      );
      expect(flip).toBe(expected === "100%" ? "1" : "-1");
      await page.context().close();
    }
  });
});

test.describe("hover cues and press feedback", () => {
  test("a school card shows its cue on hover and on keyboard focus, not otherwise", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.goto("/schools");
    await page.waitForLoadState("networkidle");
    const card = page.locator("main article").first();
    const cue = card.locator(".bk-cue");
    const opacity = () => cue.evaluate((el) => getComputedStyle(el).opacity);

    await expect.poll(opacity).toBe("0");
    await card.hover();
    await expect.poll(opacity).toBe("1");

    await page.mouse.move(5, 5);
    await expect.poll(opacity).toBe("0");

    // Keyboard focus on the title link shows the same cue.
    await page.keyboard.press("Tab");
    await schoolLinks(page).first().focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(schoolLinks(page).first()).toBeFocused();
    await expect.poll(opacity).toBe("1");
    await page.context().close();
  });

  test("a touch screen is never shown a hover-only cue", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await page.goto("/schools");
    const cue = page.locator("main article .bk-cue").first();
    expect(await cue.evaluate((el) => getComputedStyle(el).display)).toBe(
      "none",
    );
    // The card's own information is all still there.
    await expect(schoolLinks(page).first()).toBeVisible();
    await page.context().close();
  });

  test("the header's Create account is outlined on the homepage and solid elsewhere", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    const background = async () =>
      page
        .locator("header")
        .getByRole("link", { name: "Create account" })
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.goto("/");
    const onHome = await background();
    await page.goto("/schools");
    const elsewhere = await background();
    expect(onHome).not.toBe(elsewhere);
    // Light scheme: the solid one is the oxblood accent, the outlined one is the surface.
    expect(elsewhere).toBe("rgb(143, 45, 58)");
    expect(onHome).toBe("rgb(255, 255, 255)");
    await page.context().close();
  });

  test("on a 390x844 phone the homepage Search button is inside the first screen", async ({
    browser,
    baseURL,
  }) => {
    for (const locale of ["en", "ar"] as const) {
      const page = await openPage(browser, baseURL, {
        locale,
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      });
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      const search = page.locator("main form button[type=submit]").first();
      const box = await search.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(844);
      await page.context().close();
    }
  });

  test("a button shrinks while pressed, by scale only", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL);
    await page.goto("/dev/design-system");
    await page.waitForLoadState("networkidle");
    const button = page.getByTestId("open-dialog");
    await button.scrollIntoViewIfNeeded();
    const box = (await button.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect
      .poll(() => button.evaluate((el) => getComputedStyle(el).scale))
      .toBe("0.97");
    // The properties that transition are the colours and `scale`.
    const properties = await button.evaluate(
      (el) => getComputedStyle(el).transitionProperty,
    );
    expect(properties).toContain("scale");
    expect(properties).not.toContain("all");
    await page.mouse.up();
    // Released outside the button so it does not also open the dialog.
    await page.context().close();
  });
});

test.describe("no sideways scroll", () => {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    for (const locale of ["en", "ar"] as const) {
      test(`the homepage, results and how-it-works fit at ${width} (${locale})`, async ({
        browser,
        baseURL,
      }) => {
        const page = await openPage(browser, baseURL, {
          locale,
          viewport: { width, height },
        });
        for (const path of ["/", "/schools", "/how-it-works"]) {
          await page.goto(path);
          await page.waitForLoadState("networkidle");
          expect(await overflow(page), path).toBeLessThanOrEqual(0);
        }
        await page.context().close();
      });
    }
  }
});

test.describe("scroll-linked movement (D-0045)", () => {
  test("the hero drifts and the journey lines draw as the page scrolls", async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(browser, baseURL, {});
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const drift = () =>
      page.evaluate(
        () =>
          getComputedStyle(document.querySelector("svg.bk-drift")!).transform,
      );
    expect(await drift()).toBe("matrix(1, 0, 0, 1, 0, 0)");
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect.poll(drift).not.toBe("matrix(1, 0, 0, 1, 0, 0)");

    // Content is never hidden: every stage is fully visible whatever is drawn.
    for (const item of await page.locator("li.bk-draw").all()) {
      expect(await item.evaluate((el) => getComputedStyle(el).opacity)).toBe(
        "1",
      );
    }
    await page.evaluate(() =>
      document.querySelector("li.bk-draw")?.scrollIntoView({ block: "center" }),
    );
    const line = () =>
      page.evaluate(
        () =>
          getComputedStyle(document.querySelector("li.bk-draw")!, "::after")
            .transform,
      );
    await expect.poll(line).not.toBe("none");
    await page.context().close();
  });

  test("with reduced motion nothing moves", async ({ browser, baseURL }) => {
    const page = await openPage(browser, baseURL, { reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo(0, 400));
    const state = await page.evaluate(() => ({
      drift: getComputedStyle(document.querySelector("svg.bk-drift")!)
        .animationName,
      line: getComputedStyle(document.querySelector("li.bk-draw")!, "::after")
        .animationName,
    }));
    expect(state).toEqual({ drift: "none", line: "none" });
    await page.context().close();
  });
});
