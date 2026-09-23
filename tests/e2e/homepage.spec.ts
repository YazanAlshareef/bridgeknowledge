import { expect, test } from "@playwright/test";

test.describe("public homepage", () => {
  test("renders the value proposition and journey stages", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Study English abroad",
    );

    const journey = page.getByRole("region", { name: /journey/i });
    await expect(journey.getByRole("listitem")).toHaveCount(9);
  });

  test("states plainly that the platform is not a government authority", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText(/not a government authority/i)).toBeVisible();
  });
});

test.describe("health endpoint", () => {
  test("reports database connectivity", async ({ request }) => {
    const response = await request.get("/api/v1/health");
    const body = await response.json();

    expect(body.data.checks.database.status).toBe("ok");
    expect(response.status()).toBe(200);
  });
});
