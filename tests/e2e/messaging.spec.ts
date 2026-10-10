import { expect, test } from "@playwright/test";

import { openSchool, chooseFirstCourse } from "./helpers";

/**
 * A message's time is shown in the reader's time zone, on first load.
 *
 * Found in review: the server formatted times in its own zone (UTC), and
 * React kept that text on hydration, so a family in Riyadh saw existing
 * messages three hours early and new ones correctly, in the same thread.
 */
test.use({ timezoneId: "Asia/Riyadh" });

test("shows a message's time in the reader's own time zone", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByLabel("First name").fill("Time");
  await page.getByLabel("Last name").fill("Zone");
  await page
    .getByLabel("Email")
    .fill(
      `e2e-tz-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
    );
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/schools");
  await openSchool(page);
  await chooseFirstCourse(page);
  await page.getByRole("button", { name: /start application/i }).click();
  await page.waitForURL(/\/applications\/[0-9a-f-]+/);

  await page
    .getByRole("textbox", { name: /^Message / })
    .fill("What time is it there?");
  await page.getByRole("button", { name: "Send message" }).click();
  const thread = page.getByRole("list", { name: "Messages" });
  await expect(thread.getByText("What time is it there?")).toBeVisible();

  // A full load: the server renders the thread, the browser hydrates it.
  await page.reload();
  const time = thread.locator("time").first();
  const iso = await time.getAttribute("datetime");
  const expected = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Riyadh",
  }).format(new Date(iso!));
  await expect(time).toHaveText(expected);
});

test("shows Arabic message times on the Gregorian calendar", async ({
  page,
  context,
  baseURL,
}) => {
  // Chromium formats plain ar-SA dates on the Hijri calendar ("18 ربيع
  // الآخر"), beside Gregorian course dates and flight times on the same page.
  await page.goto("/register");
  await page.getByLabel("First name").fill("Calendar");
  await page.getByLabel("Last name").fill("Check");
  await page
    .getByLabel("Email")
    .fill(
      `e2e-cal-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
    );
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/schools");
  await openSchool(page);
  await chooseFirstCourse(page);
  await page.getByRole("button", { name: /start application/i }).click();
  await page.waitForURL(/\/applications\/[0-9a-f-]+/);
  await page.getByRole("textbox", { name: /^Message / }).fill("Hello");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByRole("list", { name: "Messages" }).getByText("Hello"),
  ).toBeVisible();

  await context.addCookies([{ name: "bk_locale", value: "ar", url: baseURL! }]);
  await page.reload();

  const time = page.getByRole("list", { name: "الرسائل" }).locator("time");
  await expect(time.first()).not.toBeEmpty();
  const text = await time.first().innerText();
  expect(text).not.toMatch(/محرم|صفر|ربيع|جمادى|رجب|شعبان|رمضان|شوال|ذو/);
  expect(text).toMatch(
    /يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر/,
  );
});
