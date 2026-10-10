import { execFileSync } from "node:child_process";

import {
  expect,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

/** Shared by the AI feature specs: call the API from inside a page, and sign accounts in. */

export const PASSWORD = "a long enough password";
export const stamp = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export async function api(
  page: Page,
  method: string,
  path: string,
  body?: object,
) {
  return page.evaluate(
    async ([m, p, b]) => {
      const response = await fetch(p as string, {
        method: m as string,
        headers: { "content-type": "application/json" },
        body: b ? JSON.stringify(b) : undefined,
      });
      return {
        status: response.status,
        body: await response.json().catch(() => null),
      };
    },
    [method, path, body] as const,
  );
}

export async function account(
  browser: Browser,
  baseURL: string | undefined,
  options: {
    admin: boolean;
    width: number;
    height: number;
    locale: "en" | "ar";
  },
): Promise<{ page: Page; context: BrowserContext; email: string }> {
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
  });
  const page = await context.newPage();
  await page.goto("/");
  const email = `e2e-ai-${stamp()}@example.test`;
  const registered = await api(page, "POST", "/api/v1/auth/register", {
    email,
    password: PASSWORD,
    role: "student",
    firstName: "Ai",
    lastName: options.admin ? "Admin" : "Student",
  });
  expect(registered.status).toBe(201);
  if (options.admin) {
    await api(page, "POST", "/api/v1/auth/logout");
    execFileSync("pnpm", ["admin:promote", email], { stdio: "pipe" });
    const signedIn = await api(page, "POST", "/api/v1/auth/login", {
      email,
      password: PASSWORD,
    });
    expect(signedIn.status).toBe(200);
  }
  await context.addCookies([
    { name: "bk_locale", value: options.locale, url: baseURL! },
  ]);
  return { page, context, email };
}
