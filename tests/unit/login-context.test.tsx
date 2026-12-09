import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LOGIN_CONTEXT } from "@/app/login/login-copy";
import LoginPage from "@/app/login/page";

import { checkString } from "./arabic-style-check";

const mocks = vi.hoisted(() => ({ locale: "en" as "en" | "ar" }));

vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("redirect");
  },
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));
vi.mock("@/lib/current-actor", () => ({
  currentActor: async () => ({ kind: "anonymous" }),
}));
vi.mock("@/lib/locale-server", () => ({
  currentLocale: async () => mocks.locale,
}));

const page = async (next?: string) =>
  renderToStaticMarkup(
    await LoginPage({ searchParams: Promise.resolve({ next }) }),
  );

beforeEach(() => {
  mocks.locale = "en";
});

describe("/login context line", () => {
  it("says why the sign-in is needed when the visitor came from /compare (EN)", async () => {
    const html = await page("/compare");
    expect(html).toContain(
      "Sign in to see the schools you saved and compare them.",
    );
  });

  it("says it in Arabic, in the project's voice (AR)", async () => {
    mocks.locale = "ar";
    const html = await page("/compare?ids=a,b");
    expect(html).toContain(LOGIN_CONTEXT.ar.compare);
    expect(
      checkString("src/app/login/login-copy.ts", LOGIN_CONTEXT.ar.compare),
    ).toBeNull();
    expect(LOGIN_CONTEXT.ar.compare).not.toMatch(/[A-Za-z0-9٠-٩]/);
  });

  it("shows no line for any other destination, or none", async () => {
    for (const next of [
      undefined,
      "/dashboard",
      "/comparison",
      "/compare-evil",
      "/schools?x=/compare",
      "//compare",
      "https://evil.example/compare",
    ]) {
      const html = await page(next);
      expect(html, String(next)).not.toContain(LOGIN_CONTEXT.en.compare);
    }
  });

  it("never reflects the raw next value into the page", async () => {
    const html = await page("/compare?x=<script>alert(1)</script>");
    expect(html).not.toContain("<script>alert");
    expect(html).toContain(LOGIN_CONTEXT.en.compare);
  });
});
