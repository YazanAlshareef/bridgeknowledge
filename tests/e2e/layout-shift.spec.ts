import { expect, test } from "@playwright/test";

/**
 * Layout shift on a slow phone (W9 review). The unthrottled sweep in
 * `homepage.spec.ts` cannot see a webfont that arrives after the first paint,
 * because on a fast connection it arrives before it. Here the page loads the
 * way a visitor on a slow phone loads it: 1.6 Mbps, 150 ms round trip, a CPU
 * four times slower, cold cache, at every phone width from 320 to 440px (the
 * home page every 8px, the course page and the search every 16px).
 *
 * The webfonts are `font-display: optional` (globals.css), so a face that is
 * late is not swapped in and nothing re-wraps. This is the test that keeps it
 * so: a change back to `swap`, or a fallback that changes a line break by
 * itself, fails it at the widths where a headline sits on a break.
 */

const MAX_CLS = 0.05;

const PAGES = [
  { name: "home", path: "/", step: 8 },
  {
    name: "course page",
    path: "/schools/bayfront-school-of-english/courses/general-english",
    step: 16,
  },
  { name: "search", path: "/schools", step: 16 },
];

for (const { name, path, step } of PAGES) {
  for (const locale of ["en", "ar"] as const) {
    test(`${name} does not shift on a slow phone, ${locale}, 320 to 440px`, async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(180_000);
      const bad: string[] = [];
      for (let width = 320; width <= 440; width += step) {
        const context = await browser.newContext({
          viewport: { width, height: 844 },
          isMobile: true,
          hasTouch: true,
          deviceScaleFactor: 2,
        });
        await context.addCookies([
          { name: "bk_locale", value: locale, url: baseURL! },
        ]);
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send("Network.enable");
        await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
        await cdp.send("Network.emulateNetworkConditions", {
          offline: false,
          downloadThroughput: (1.6 * 1024 * 1024) / 8,
          uploadThroughput: (750 * 1024) / 8,
          latency: 150,
        });
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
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
        await page.goto(path, { waitUntil: "load" });
        // The fonts (late or not) have been decided, and the page has had time
        // to move if it was going to.
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(1500);
        const cls = await page.evaluate(
          () => (window as unknown as { __cls: number }).__cls,
        );
        if (cls >= MAX_CLS) bad.push(`${width}px: ${cls.toFixed(3)}`);
        await context.close();
      }
      expect(bad, `CLS of ${MAX_CLS} or more at: ${bad.join(", ")}`).toEqual(
        [],
      );
    });
  }
}
