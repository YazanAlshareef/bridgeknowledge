import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Playwright specs live in tests/e2e and are run by Playwright, not Vitest.
    // `.tsx` as well as `.ts`: a component render test is a unit test, and a
    // pattern that quietly skips it produces a green run that proves nothing.
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/server/**/*.ts", "src/lib/**/*.ts"],
      exclude: ["src/server/db/schema/**"],
    },
  },
});
