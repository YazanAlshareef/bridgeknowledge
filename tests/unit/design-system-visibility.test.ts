import { afterEach, describe, expect, it, vi } from "vitest";

import { designSystemHidden } from "@/app/dev/design-system/visibility";

afterEach(() => vi.unstubAllEnvs());

describe("/dev/design-system visibility", () => {
  it("is hidden on every Vercel deployment, previews included", () => {
    for (const env of ["production", "preview", "development"]) {
      vi.stubEnv("VERCEL_ENV", env);
      expect(designSystemHidden(), env).toBe(true);
    }
  });

  it("is served locally and by the e2e server (NODE_ENV=production, no VERCEL_ENV)", () => {
    for (const vercel of ["", undefined]) {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("VERCEL_ENV", vercel);
      expect(designSystemHidden(), String(vercel)).toBe(false);
    }
  });

  it("makes the page itself answer 404 on a preview", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const { default: DesignSystemPage } =
      await import("@/app/dev/design-system/page");
    await expect(DesignSystemPage()).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });
});
