import { expect, test, type Page } from "@playwright/test";

/**
 * The reference page is also the only place the interactive primitives (native
 * dialog, sheet, tabs) run in a real browser, so their keyboard behaviour is
 * asserted here rather than trusted.
 */
test.describe("/dev/design-system", () => {
  test("renders, and the dialog traps focus in and returns it on Escape", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    await expect(
      page.getByRole("heading", { level: 1, name: "Design system" }),
    ).toBeVisible();

    const trigger = page.getByTestId("open-dialog");
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("dialog", {
      name: "Remove from saved schools?",
    });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.evaluate((el) => el.contains(document.activeElement)),
    ).resolves.toBe(true);
    // The page behind must not scroll while it is open.
    await expect(
      page.evaluate(() => document.documentElement.style.overflow),
    ).resolves.toBe("hidden");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(
      page.evaluate(() => document.documentElement.style.overflow),
    ).resolves.toBe("");
  });

  test("the sheet opens, and a click on its backdrop closes it", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const trigger = page.getByTestId("open-sheet");
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();

    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(sheet).toBeVisible();
    await expect(
      sheet.getByRole("button", { name: "Show results" }),
    ).toBeVisible();

    // The sheet is at the bottom (phone) or the right edge (desktop), so the
    // top-left corner is always backdrop.
    await page.mouse.click(5, 5);
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("controlled tabs move with the arrow keys, Home and End", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const list = page.getByRole("tablist", { name: "Sample tabs" });
    await list.scrollIntoViewIfNeeded();

    const first = list.getByRole("tab", { name: "Overview" });
    const second = list.getByRole("tab", { name: "Courses" });
    const third = list.getByRole("tab", { name: "Accommodation" });

    await first.focus();
    await expect(first).toHaveAttribute("aria-selected", "true");

    await page.keyboard.press("ArrowRight");
    await expect(second).toHaveAttribute("aria-selected", "true");
    await expect(first).toHaveAttribute("aria-selected", "false");
    await expect(second).toBeFocused();
    await expect(page.getByTestId("tabs-value")).toContainText("tab-1");

    await page.keyboard.press("End");
    await expect(third).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(first).toHaveAttribute("aria-selected", "true");
  });

  test("in Arabic the arrow keys follow the reading direction", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    await context.addCookies([
      { name: "bk_locale", value: "ar", url: baseURL! },
    ]);
    const page = await context.newPage();
    await page.goto("/dev/design-system");

    const list = page.getByRole("tablist", { name: "تبويبات تجريبية" });
    await list.scrollIntoViewIfNeeded();
    const tabs = list.getByRole("tab");
    await tabs.first().focus();

    // ArrowLeft is "next" in right-to-left.
    await page.keyboard.press("ArrowLeft");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowRight");
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");

    await context.close();
  });

  test("the menu closes on Escape and returns focus to its trigger", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const summary = page.locator("#overlays summary").first();
    await summary.scrollIntoViewIfNeeded();
    await summary.click();
    await expect(page.locator("#overlays details[open]").first()).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.locator("#overlays details[open]")).toHaveCount(0);
    await expect(summary).toBeFocused();
  });

  test("a toast is announced in the live region and can be dismissed", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const success = page.getByRole("button", { name: "Success" });
    await success.scrollIntoViewIfNeeded();
    await success.click();

    // The words are spoken from the polite live region, which holds text and
    // nothing else; the toast, with its Dismiss button, is drawn apart from it.
    const announcer = page.locator(
      '[role="status"][aria-live="polite"][data-toast-announcer]',
    );
    const region = page.locator("[data-toast-region]");
    await expect(announcer).toContainText("School saved.");
    await expect(announcer.getByRole("button")).toHaveCount(0);
    await expect(region).toContainText("School saved.");
    await expect(region).not.toHaveAttribute("aria-live", /.*/);
    await region.getByRole("button", { name: "Dismiss" }).click();
    await expect(region).not.toContainText("School saved.");
    await expect(announcer).not.toContainText("School saved.");
  });

  test("never scrolls sideways on a phone, in either language", async ({
    browser,
    baseURL,
  }) => {
    for (const locale of ["en", "ar"]) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
      });
      await context.addCookies([
        { name: "bk_locale", value: locale, url: baseURL! },
      ]);
      const page = await context.newPage();
      await page.goto("/dev/design-system");

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(overflow, `horizontal overflow in ${locale}`).toBeLessThanOrEqual(
        0,
      );
      await context.close();
    }
  });

  test("is kept out of search engines", async ({ page }) => {
    await page.goto("/dev/design-system");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
  });

  test("a tap near the top of the phone sheet, beside the handle, keeps it open", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.goto("/dev/design-system");
    const trigger = page.getByTestId("open-sheet");
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(sheet).toBeVisible();
    // Let the slide-in finish so the box is where it will stay.
    await page.waitForTimeout(500);
    const box = (await sheet.boundingBox())!;

    // The 12px above the handle and the space either side of it belong to the
    // <dialog> element itself, not to a child, so an event-target check calls
    // them "backdrop". They are inside the sheet.
    for (const [dx, dy] of [
      [60, 6],
      [20, 2],
      [box.width - 30, 8],
      [box.width / 2 + 40, 10],
    ]) {
      await page.mouse.click(box.x + dx, box.y + dy);
      await expect(sheet, `click at +${dx},+${dy} closed it`).toBeVisible();
    }

    // Outside the box is the backdrop, and that does close it.
    await page.mouse.click(box.x + 60, box.y - 20);
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
    await context.close();
  });

  test("the desktop side panel ignores clicks on its own edge too", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const trigger = page.getByTestId("open-sheet");
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(500);
    const box = (await sheet.boundingBox())!;
    await page.mouse.click(box.x + 2, box.y + 2);
    await page.mouse.click(box.x + box.width - 2, box.y + 2);
    await expect(sheet).toBeVisible();
    await page.mouse.click(box.x - 30, box.y + 200);
    await expect(sheet).toBeHidden();
  });

  test("a dialog closed by the browser itself keeps the page in sync", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const trigger = page.getByTestId("open-dialog");
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const dialog = page.getByRole("dialog", {
      name: "Remove from saved schools?",
    });
    await expect(dialog).toBeVisible();

    // The paths that close a <dialog> without a cancelable `cancel` event: a
    // <form method="dialog">, or the browser's own second-Escape rule.
    await page.evaluate(() => {
      document.querySelector<HTMLDialogElement>("dialog[open]")!.close();
    });
    await expect(dialog).toBeHidden();
    await expect(
      page.evaluate(() => document.documentElement.style.overflow),
      "the scroll lock must be released",
    ).resolves.toBe("");
    await expect(trigger).toBeFocused();

    // And the controlled `open` prop followed: it opens again with one click.
    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("a dialog whose parent declines onClose opens again after a native close", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const trigger = page.getByTestId("open-stubborn");
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const dialog = page.getByRole("dialog", {
      name: "This dialog declines to close",
    });
    await expect(dialog).toBeVisible();

    // Escape asks the parent, which says no: it stays.
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();

    // A form with method=dialog closes the ELEMENT; the parent still declines,
    // so the hook opens it again instead of leaving a locked page with nothing
    // on it.
    await page.getByTestId("stubborn-close").click();
    await expect(dialog).toBeVisible();
    await expect(
      page.evaluate(() => document.documentElement.style.overflow),
    ).resolves.toBe("hidden");

    // The demo's own Cancel unmounts it, which closes at once.
    await page.getByTestId("stubborn-leave").click();
    await expect(dialog).toBeHidden();
    await expect(
      page.evaluate(() => document.documentElement.style.overflow),
    ).resolves.toBe("");
  });

  test("a danger toast stays until it is dismissed; a neutral one leaves", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const region = page.locator("[data-toast-region]");
    const danger = page.getByRole("button", { name: "Danger" });
    await danger.scrollIntoViewIfNeeded();
    await danger.click();
    await page.getByRole("button", { name: "Neutral" }).click();
    await expect(region).toContainText("Could not save. Try again.");
    await expect(region).toContainText("Preference saved.");

    // A confirmation leaves on its own after six seconds.
    await page.mouse.move(0, 0);
    await expect(region).not.toContainText("Preference saved.", {
      timeout: 10_000,
    });
    await expect(
      region,
      "an error toast must not vanish before it can be read and acted on",
    ).toContainText("Could not save. Try again.");

    await region.getByRole("button", { name: "Dismiss" }).click();
    await expect(region).not.toContainText("Could not save");
  });

  test("dismissing a toast from the keyboard puts focus back where it was", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const success = page.getByRole("button", { name: "Success" });
    await success.scrollIntoViewIfNeeded();
    await success.focus();
    await page.keyboard.press("Enter");
    const region = page.locator("[data-toast-region]");
    const dismiss = region.getByRole("button", { name: "Dismiss" });
    await expect(dismiss).toBeVisible();

    // Focus comes from the trigger, as it would for a keyboard user who tabs
    // to the toast; dismissing it must not drop focus onto <body>.
    await dismiss.focus();
    await page.keyboard.press("Enter");
    await expect(region).not.toContainText("School saved.");
    await expect(success).toBeFocused();
  });

  test("a directional icon inside an LTR island of an Arabic page does not mirror", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    await context.addCookies([
      { name: "bk_locale", value: "ar", url: baseURL! },
    ]);
    const page = await context.newPage();
    await page.goto("/dev/design-system");
    const scales = await page.evaluate(() => {
      const read = (dir: string) => {
        const row = [
          ...document.querySelectorAll<HTMLElement>(`[dir="${dir}"]`),
        ].find((el) => el.firstElementChild?.textContent === dir);
        // The chevron that points left in the source.
        const svg = row?.querySelector("svg");
        return svg ? getComputedStyle(svg).scale : "missing";
      };
      return { ltr: read("ltr"), rtl: read("rtl") };
    });
    // A dir="ltr" island is still left-to-right, whatever surrounds it.
    expect(["none", "1"]).toContain(scales.ltr);
    expect(scales.rtl).toBe("-1 1");
    await context.close();
  });

  test("RangeInputs: the whole 44px box, and its prefix and suffix, focus the field", async ({
    page,
  }) => {
    await page.goto("/dev/design-system");
    const min = page.locator('input[name="ds-min"]');
    await min.scrollIntoViewIfNeeded();
    const box = page.locator('label:has(input[name="ds-min"])');
    const size = (await box.boundingBox())!;
    expect(size.height).toBeGreaterThanOrEqual(44);

    // The edges of the box, outside the 24px input inside it: the strip above
    // it, the strip below it, and the padding at its start. (Not the very
    // corners: they are rounded, and a click there misses the box itself.)
    const clicks: Array<[string, number, number]> = [
      ["top edge", size.x + size.width / 2, size.y + 3],
      ["bottom edge", size.x + size.width / 2, size.y + size.height - 3],
      ["start padding", size.x + 6, size.y + size.height / 2],
    ];
    for (const [where, x, y] of clicks) {
      await page.evaluate(() => (document.activeElement as HTMLElement).blur());
      await page.mouse.click(x, y);
      await expect(min, `click on the ${where}`).toBeFocused();
    }

    // The "£" prefix.
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await box.getByText("£").click();
    await expect(min).toBeFocused();

    // The "wks" suffix, on the weeks pair.
    const weeks = page.locator('input[name="ds-wmin"]');
    await weeks.scrollIntoViewIfNeeded();
    await page
      .locator('label:has(input[name="ds-wmin"])')
      .getByText("wks")
      .click();
    await expect(weeks).toBeFocused();

    // The accessible name is still just "Min".
    await expect(
      page.getByRole("textbox", { name: "Min", exact: true }).first(),
    ).toBeVisible();
  });

  test("reaching the end of the page, the fixed bar does not cover the footer", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.goto("/dev/design-system");
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await page.waitForTimeout(200);
    const { footerBottom, barTop, viewport, lastLine } = await page.evaluate(
      () => {
        const footer = document.querySelector("footer")!;
        const bar = document.querySelector("[data-action-bar]")!;
        const text = footer.querySelectorAll("p");
        const last = text[text.length - 1]!;
        return {
          footerBottom: footer.getBoundingClientRect().bottom,
          barTop: bar.getBoundingClientRect().top,
          viewport: window.innerHeight,
          lastLine: last.getBoundingClientRect().bottom,
        };
      },
    );
    expect(barTop).toBeLessThan(viewport);
    // The whole footer, including the compliance sentence, is above the bar.
    expect(footerBottom).toBeLessThanOrEqual(barTop + 0.5);
    expect(lastLine).toBeLessThanOrEqual(barTop + 0.5);
    // ... without a big empty gap.
    expect(barTop - footerBottom).toBeLessThan(24);

    // Wider than a phone the bar is hidden, so the room goes back.
    await page.setViewportSize({ width: 1024, height: 800 });
    const bottomPadding = await page.evaluate(
      () => getComputedStyle(document.body).paddingBottom,
    );
    expect(bottomPadding).toBe("0px");
    await context.close();
  });

  test("the Menu panel stays inside a 320px screen, in both languages", async ({
    browser,
    baseURL,
  }) => {
    for (const locale of ["en", "ar"]) {
      const context = await browser.newContext({
        viewport: { width: 320, height: 640 },
      });
      await context.addCookies([
        { name: "bk_locale", value: locale, url: baseURL! },
      ]);
      const page = await context.newPage();
      await page.goto("/dev/design-system");
      const summary = page.locator("#overlays summary").first();
      await summary.scrollIntoViewIfNeeded();
      await summary.click();
      const panel = page.locator("#overlays details[open] > div").first();
      await expect(panel).toBeVisible();
      await page.waitForTimeout(150);
      const box = (await panel.boundingBox())!;
      expect(
        box.x,
        `${locale}: panel starts off-screen`,
      ).toBeGreaterThanOrEqual(0);
      expect(
        box.x + box.width,
        `${locale}: panel ends off-screen`,
      ).toBeLessThanOrEqual(320);
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(
        overflow,
        `${locale}: page scrolls sideways at 320`,
      ).toBeLessThanOrEqual(0);
      await context.close();
    }
  });

  test("the page never scrolls sideways at 320px, in either language", async ({
    browser,
    baseURL,
  }) => {
    for (const locale of ["en", "ar"]) {
      const context = await browser.newContext({
        viewport: { width: 320, height: 640 },
      });
      await context.addCookies([
        { name: "bk_locale", value: locale, url: baseURL! },
      ]);
      const page = await context.newPage();
      await page.goto("/dev/design-system");
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(overflow, `${locale} at 320`).toBeLessThanOrEqual(0);
      await context.close();
    }
  });

  test("keyboard focus is never hidden behind the sticky header, strip or bar", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      await page.goto("/dev/design-system");
      const forward = await walkTabStops(page, "Tab");
      // Now back the way we came, from the last stop to the first.
      const backward = await walkTabStops(page, "Shift+Tab");
      expect(forward.stops, `${viewport.width}px forward`).toBeGreaterThan(80);
      expect(backward.stops, `${viewport.width}px backward`).toBeGreaterThan(
        80,
      );
      expect(
        forward.obscured,
        `${viewport.width}px Tab: focused controls under fixed UI`,
      ).toEqual([]);
      expect(
        backward.obscured,
        `${viewport.width}px Shift+Tab: focused controls under fixed UI`,
      ).toEqual([]);
      await context.close();
    }
  });

  test("Latin pages do not download the Arabic font weights they never draw", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    await context.addCookies([
      { name: "bk_locale", value: "en", url: baseURL! },
    ]);
    const page = await context.newPage();
    const fonts: string[] = [];
    page.on("response", (response) => {
      if (response.request().resourceType() === "font") {
        fonts.push(new URL(response.url()).pathname);
      }
    });
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    const arabic = fonts.filter((f) => /arabic/i.test(f));
    // The header's "عربي" language toggle is the one Arabic string on an
    // English page; it is drawn at one weight, so at most one file.
    expect(
      arabic.length,
      `Arabic fonts fetched: ${arabic.join(", ")}`,
    ).toBeLessThanOrEqual(1);
    await context.close();
  });
});

/**
 * Tab (or Shift+Tab) through every stop on the page and report the ones whose
 * centre or any corner is not actually on the control: something fixed sits on top of it.
 * The hidden checkbox / radio inside a chip or segment is judged by the label
 * that draws it.
 */
async function walkTabStops(page: Page, key: "Tab" | "Shift+Tab") {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    delete (window as unknown as { __seen?: unknown }).__seen;
  });
  if (key === "Shift+Tab") {
    // Start from the very end so the backward walk covers the whole page.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
  } else {
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  const obscured: string[] = [];
  let stops = 0;
  const seen = new Set<string>();
  for (let i = 0; i < 400; i++) {
    await page.keyboard.press(key);
    const result = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return { body: true } as const;
      let mark = el.getAttribute("data-walk-id");
      if (!mark) {
        mark = String(Math.random());
        el.setAttribute("data-walk-id", mark);
      }
      // A checkbox or radio is invisible and covers (or hides inside) the
      // label that draws it: judge the label.
      const tiny =
        el.getBoundingClientRect().width <= 2 ||
        (el instanceof HTMLInputElement &&
          (el.type === "checkbox" || el.type === "radio"));
      const target = tiny
        ? (el.closest("label") ?? el.parentElement ?? el)
        : el;
      const r = target.getBoundingClientRect();
      const left = Math.max(r.left, 0);
      const right = Math.min(r.right, window.innerWidth);
      const top = Math.max(r.top, 0);
      const bottom = Math.min(r.bottom, window.innerHeight);
      // The centre AND the four corners (inset a little, since a corner is
      // rounded): a control with its top half under the sticky header has a
      // fine centre and fails here, which is what WCAG 2.4.11 is about.
      const inset = Math.min(4, (right - left) / 4, (bottom - top) / 4);
      const points: Array<[number, number]> = [
        [(left + right) / 2, (top + bottom) / 2],
        [left + inset, top + inset],
        [right - inset, top + inset],
        [left + inset, bottom - inset],
        [right - inset, bottom - inset],
      ];
      const visible =
        r.bottom > 0 && r.top < window.innerHeight && bottom > top;
      const ok =
        visible &&
        points.every(([x, y]) => {
          const hit = document.elementFromPoint(x, y);
          return hit !== null && (target.contains(hit) || hit.contains(el));
        });
      const name =
        el.getAttribute("aria-label") ||
        el.getAttribute("name") ||
        el.textContent?.trim().slice(0, 30) ||
        el.tagName;
      return { body: false, mark, ok, name, top: Math.round(r.top) } as const;
    });
    if (result.body) break;
    if (seen.has(result.mark)) break;
    seen.add(result.mark);
    stops += 1;
    if (!result.ok) obscured.push(`${result.name} (top ${result.top})`);
  }
  return { stops, obscured };
}
