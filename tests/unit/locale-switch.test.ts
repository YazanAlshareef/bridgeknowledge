import { describe, expect, it, vi } from "vitest";

import {
  FONT_WAIT_MS,
  fontsFor,
  switchLocale,
  warmFonts,
  type LocaleSwitchEnv,
} from "@/components/ui/locale-switch";

/**
 * The language switch loads the new language's fonts first, then changes the
 * language in place, and falls back to the plain form post when anything fails.
 */

function env(overrides: Partial<LocaleSwitchEnv> = {}) {
  const calls: string[] = [];
  const base: LocaleSwitchEnv = {
    fonts: {
      load: vi.fn(async (font: string) => {
        calls.push(`load ${font}`);
      }),
    },
    post: vi.fn(async (locale) => {
      calls.push(`post ${locale}`);
      return true;
    }),
    navigate: vi.fn(() => {
      calls.push("navigate");
    }),
    submitForm: vi.fn(() => {
      calls.push("form");
    }),
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
  return { env: { ...base, ...overrides }, calls };
}

describe("fontsFor", () => {
  it("asks for the three Arabic weights, and the Latin ones Arabic pages use", () => {
    const faces = fontsFor("ar").map((f) => `${f.family} ${f.weight}`);
    expect(faces).toEqual([
      "IBM Plex Sans Arabic 400",
      "IBM Plex Sans Arabic 500",
      "IBM Plex Sans Arabic 600",
      "IBM Plex Sans 400",
      "IBM Plex Sans 600",
    ]);
  });

  it("asks for the three Latin weights for English", () => {
    expect(fontsFor("en").map((f) => f.weight)).toEqual([400, 500, 600]);
    expect(new Set(fontsFor("en").map((f) => f.family))).toEqual(
      new Set(["IBM Plex Sans"]),
    );
  });

  it("gives each face a character inside its own unicode-range", () => {
    for (const face of fontsFor("ar")) {
      const isArabic = face.family.includes("Arabic");
      expect(/[؀-ۿ]/.test(face.sample)).toBe(isArabic);
    }
  });
});

describe("warmFonts", () => {
  it("never rejects, even when a face fails to load", async () => {
    const fonts = { load: vi.fn().mockRejectedValue(new Error("offline")) };
    await expect(warmFonts("ar", fonts)).resolves.toBeUndefined();
    expect(fonts.load).toHaveBeenCalledTimes(5);
  });

  it("does nothing where there is no font set (the server, an old browser)", async () => {
    await expect(warmFonts("ar", null)).resolves.toBeUndefined();
  });
});

describe("switchLocale", () => {
  it("loads the fonts, tells the server, then navigates in place", async () => {
    const { env: e, calls } = env();
    expect(await switchLocale("ar", e)).toBe("switched");
    expect(calls.at(-1)).toBe("navigate");
    expect(calls).toContain("post ar");
    expect(calls.filter((c) => c.startsWith("load")).length).toBe(5);
    expect(e.submitForm).not.toHaveBeenCalled();
  });

  it("does not navigate until the server has accepted", async () => {
    let accept: (ok: boolean) => void = () => {};
    const { env: e } = env({
      post: () => new Promise<boolean>((resolve) => (accept = resolve)),
    });
    const done = switchLocale("ar", e);
    await Promise.resolve();
    expect(e.navigate).not.toHaveBeenCalled();
    accept(true);
    await done;
    expect(e.navigate).toHaveBeenCalledTimes(1);
  });

  it("stops waiting for slow fonts after the cap and carries on", async () => {
    vi.useFakeTimers();
    try {
      const { env: e } = env({
        fonts: { load: () => new Promise(() => {}) },
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      });
      const done = switchLocale("ar", e);
      await vi.advanceTimersByTimeAsync(FONT_WAIT_MS + 1);
      expect(await done).toBe("switched");
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back to the form post when the server refuses", async () => {
    const { env: e } = env({ post: async () => false });
    expect(await switchLocale("ar", e)).toBe("form");
    expect(e.submitForm).toHaveBeenCalledTimes(1);
    expect(e.navigate).not.toHaveBeenCalled();
  });

  it("falls back to the form post when the network throws", async () => {
    const { env: e } = env({
      post: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    expect(await switchLocale("en", e)).toBe("form");
    expect(e.submitForm).toHaveBeenCalledTimes(1);
  });
});
