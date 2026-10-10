import { expect, type Browser, type Page } from "@playwright/test";

/** Shared by the two accessibility specs. */

export const PASSWORD = "a long enough password";

export const stamp = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export type Call = (
  method: string,
  path: string,
  body?: object,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a response body is whatever the API sent; the specs read it by path
) => Promise<{ status: number; body: any }>;

/**
 * An API call made from inside the page: the session cookie is Secure, and an
 * API request context would not keep it.
 */
export function caller(page: Page): Call {
  return (method, path, body) =>
    page.evaluate(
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

export interface Viewport {
  width: number;
  height: number;
}

/** A page on the site's origin in a fresh context. */
export async function newPage(
  browser: Browser,
  viewport: Viewport = { width: 1440, height: 900 },
): Promise<Page> {
  // See bypassCSP in a11y.spec.ts: the audits inject their own measuring style.
  const context = await browser.newContext({ viewport, bypassCSP: true });
  const page = await context.newPage();
  await page.goto("/");
  return page;
}

/** A new student, signed in, with `saved` schools saved. */
export async function studentWithSaved(
  browser: Browser,
  saved: number,
  viewport?: Viewport,
): Promise<Page> {
  const page = await newPage(browser, viewport);
  const call = caller(page);
  const registered = await call("POST", "/api/v1/auth/register", {
    email: `e2e-a11y-s${saved}-${stamp()}@example.test`,
    password: PASSWORD,
    role: "student",
    firstName: "Saver",
    lastName: "Audit",
  });
  expect(registered.status).toBe(201);
  const listed = await call("GET", `/api/v1/schools?pageSize=${saved + 1}`);
  const schools = listed.body.data.data as Array<{ id: string }>;
  for (const school of schools.slice(0, saved)) {
    await call("POST", "/api/v1/shortlist", { schoolId: school.id });
  }
  return page;
}
