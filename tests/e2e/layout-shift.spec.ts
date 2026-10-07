import { expect, test } from "@playwright/test";

/**
 * Layout shift on a slow phone (W9 review). The unthrottled sweep in
 * `homepage.spec.ts` cannot see a webfont that arrives after the first paint,
 * because on a fast connection it arrives before it. Here the page loads the
 * way a visitor on a slow phone loads it: 1.6 Mbps, 150 ms round trip, a CPU
 * four times slower, cold cache, at the phone widths that have mattered: the
 * common phones (320, 360, 376, 390, 412, 440) and the widths where a headline
 * has sat on a line break (344, 416, 424). `CLS_SWEEP=full`
 * runs every 8px from 320 to 440 for a thorough local or nightly run.
 *
 * The webfonts are `font-display: optional` (globals.css), so a face that is
 * late is not swapped in and nothing re-wraps. This is the test that keeps it
 * so: a change back to `swap`, or a fallback that changes a line break by
 * itself, fails it at the widths where a headline sits on a break.
 */

const MAX_CLS = 0.05;

const SAMPLED = [320, 344, 360, 376, 390, 412, 416, 424, 440];
const SAMPLED_SEARCH = [320, 376, 416, 440];
const FULL = Array.from({ length: 16 }, (_, i) => 320 + i * 8);
const full = process.env.CLS_SWEEP === "full";

const PAGES = [
  { name: "home", path: "/", widths: SAMPLED },
  {
    name: "course page",
    path: "/schools/bayfront-school-of-english/courses/general-english",
    widths: SAMPLED,
  },
  { name: "search", path: "/schools", widths: SAMPLED_SEARCH },
];

/** Two halves of a list, so two workers can take one page each. */
const halves = <T>(list: T[]): T[][] => {
  const middle = Math.ceil(list.length / 2);
  return [list.slice(0, middle), list.slice(middle)];
};

for (const { name, path, widths } of PAGES) {
  for (const locale of ["en", "ar"] as const) {
    for (const [index, band] of halves(full ? FULL : widths).entries()) {
      test(`${name} does not shift on a slow phone, ${locale}, ${band[0]} to ${band[band.length - 1]}px (${index + 1}/2)`, async ({
        browser,
        baseURL,
      }) => {
        test.setTimeout(120_000);
        const bad: string[] = [];
        for (const width of band) {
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
          // The fonts (late or not) have been decided, and the page has had
          // time to move if it was going to.
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(800);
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
}
