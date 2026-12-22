import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

const eslintConfig = defineConfig([
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "drizzle/**",
    "playwright-report/**",
    "test-results/**",
    "tools/command-center/**",
    "next-env.d.ts",
  ]),

  ...nextVitals,
  ...nextTs,

  {
    rules: {
      // Unused variables are usually a leftover or a bug; `_` opts out.
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },

  /**
   * PORTABILITY BOUNDARY.
   *
   * `src/server/**` holds the business logic that the future Android and iOS
   * apps must be able to reuse. It therefore may not depend on Next.js, React,
   * or any UI module. Breaking this rule is what would quietly make the
   * backend web-only — so it fails the build rather than being a convention.
   */
  {
    files: ["src/server/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "next",
              message:
                "src/server must stay framework-agnostic so mobile clients can reuse it. Put Next-specific code in src/app.",
            },
            {
              name: "react",
              message: "src/server must not depend on React.",
            },
            {
              name: "react-dom",
              message: "src/server must not depend on React DOM.",
            },
            {
              name: "server-only",
              message:
                "`server-only` is a Next.js marker; it does not belong in the portable layer.",
            },
          ],
          patterns: [
            {
              group: ["next/*", "next/**"],
              message:
                "src/server must stay framework-agnostic. Move Next.js usage into src/app.",
            },
            {
              group: ["@/components/*", "@/app/*"],
              message: "src/server must not import UI modules.",
            },
          ],
        },
      ],
    },
  },

  /**
   * ENVIRONMENT DISCIPLINE.
   *
   * `process.env` is read in exactly one place so that every variable is
   * validated and no secret can be pulled into a client bundle by accident.
   */
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/env.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message:
            "Read environment variables through `serverEnv()` / `publicEnv` in src/lib/env.ts so they are validated.",
        },
      ],
    },
  },

  /** UI components must not open database connections. */
  {
    files: ["src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/server/db/*", "@/server/db"],
              message:
                "Components must not query the database directly. Call a service from a route or page instead.",
            },
          ],
        },
      ],
    },
  },

  // Must come last so formatting rules never conflict with Prettier.
  prettier,
]);

export default eslintConfig;
