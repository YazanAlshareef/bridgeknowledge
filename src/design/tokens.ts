/**
 * Design tokens — Bridge Knowledge, "Ink & Paper" (docs/DECISIONS.md D-0030).
 *
 * This file is the TYPED SOURCE of the visual identity. `src/app/globals.css`
 * mirrors it as CSS custom properties, and tests/unit/design-tokens-sync.test.ts
 * fails the build if the two drift apart, so a value is changed in both places
 * in the same commit or not at all. Contrast between the colour pairs is
 * measured separately in tests/unit/design-tokens-contrast.test.ts.
 *
 * It is plain data with no imports, on purpose: the same values can later be
 * exported to Swift and Kotlin for the native apps without dragging a web
 * framework along. Colour keys become `--bk-<key>` in CSS.
 *
 * The focus ring colour, `--bk-focus`, is deliberately not a key here: it is a
 * reference, not a value. It is `--bk-accent` by default and `--bk-band-accent`
 * inside a band, and both of those are measured (see globals.css).
 */

/** Every colour has a deliberately chosen value in both modes. */
export const color = {
  // Surfaces
  paper: { light: "#F6F4EF", dark: "#0B0D11" }, // page background
  surface: { light: "#FFFFFF", dark: "#171B23" }, // cards
  "surface-sunken": { light: "#EFECE5", dark: "#10141A" },

  // Text
  ink: { light: "#0E1116", dark: "#F1EFEA" },
  "ink-muted": { light: "#5A606B", dark: "#A3A8B2" },

  // Hairlines. `line` and `line-strong` are DECORATIVE separators (a divider,
  // a card edge, a table rule) and are not measured. The boundary of a form
  // control is not decorative: it is the only thing that says "type here", so
  // it has its own token, `control-border`, held to 3:1 against paper, surface
  // and surface-sunken in both modes (WCAG 1.4.11).
  line: { light: "#E2DED5", dark: "#262A33" },
  "line-strong": { light: "#CFCAC0", dark: "#3A3F4A" },
  "control-border": { light: "#87837A", dark: "#6B7180" },

  // Cobalt: primary action, selection, focus and links. One per screen.
  accent: { light: "#2743E3", dark: "#8FA0FF" },
  "accent-hover": { light: "#1E36C4", dark: "#A9B6FF" },
  "accent-ink": { light: "#FFFFFF", dark: "#0B0D11" }, // text on accent
  "accent-subtle": { light: "#E8ECFF", dark: "#1A2150" },
  // Selected text (::selection): a mid cobalt tint, seen against paper, a card
  // and a sunken area, with `ink` text AA on it (D-0055). On an ink band the
  // selection is band-accent with band text, wired in globals.css.
  selection: { light: "#BFCBFF", dark: "#33428F" },
  "selection-ink": { light: "#0E1116", dark: "#F1EFEA" }, // text while selected
  // The accent at 18% alpha (0x2E): the flash of a tap on a phone. Not text.
  "tap-highlight": { light: "#2743E32E", dark: "#8FA0FF2E" },

  // Ink bands (hero, journey, footer) are dark in BOTH modes. In dark mode the
  // band is LIFTED above the page (1.37:1 against paper, D-0033): the page is
  // already near-black, and a band darker than it (1.04:1) vanished.
  band: { light: "#0E1116", dark: "#242B39" },
  "band-ink": { light: "#F6F4EF", dark: "#F1EFEA" }, // text on band
  "band-muted": { light: "#A3A8B2", dark: "#A3A8B2" },
  "band-line": { light: "#262A33", dark: "#333C4B" },
  "band-accent": { light: "#8FA0FF", dark: "#8FA0FF" }, // links and focus ring on a band

  // Status. The -subtle tints are backgrounds; `ink` must be AA on them.
  success: { light: "#157347", dark: "#5BD08F" },
  warning: { light: "#8A5A00", dark: "#F2C063" },
  danger: { light: "#B42318", dark: "#FF8A80" },
  "success-subtle": { light: "#E3F4EA", dark: "#12301F" },
  "warning-subtle": { light: "#FBEFD3", dark: "#33260A" },
  "danger-subtle": { light: "#FDE8E5", dark: "#3A1512" },
} as const;

export const radius = {
  control: "0.625rem", // 10px — inputs, buttons
  card: "1rem", // 16px
  panel: "1.5rem", // 24px — large surfaces
  pill: "9999px",
} as const;

export const space = {
  1: "0.25rem",
  2: "0.5rem",
  3: "0.75rem",
  4: "1rem",
  6: "1.5rem",
  8: "2rem",
  12: "3rem",
} as const;

/**
 * Only two shadows exist, and both mean "floats above the page": an overlay
 * (popover, dropdown, dialog) and a sheet (bottom sheet). Nothing static gets
 * one.
 */
export const shadow = {
  overlay: {
    light:
      "0 8px 24px -8px rgb(14 17 22 / 0.18), 0 2px 6px -2px rgb(14 17 22 / 0.1)",
    dark: "0 8px 24px -8px rgb(0 0 0 / 0.5), 0 2px 6px -2px rgb(0 0 0 / 0.35)",
  },
  sheet: {
    light: "0 -12px 40px -12px rgb(14 17 22 / 0.28)",
    dark: "0 -12px 40px -12px rgb(0 0 0 / 0.6)",
  },
} as const;

export const motion = {
  /** Milliseconds. */
  duration: { fast: 120, base: 200, slow: 320 },
  easing: {
    standard: "cubic-bezier(0.2, 0, 0, 1)",
    emphasised: "cubic-bezier(0.3, 0, 0, 1)",
  },
} as const;

export const type = {
  family: {
    sans: '"IBM Plex Sans", "IBM Plex Sans Arabic", "Plex Sans Fallback", "Plex Arabic Fallback", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", "Geeza Pro", Arial, sans-serif',
  },
  scale: {
    display: {
      size: "clamp(2.25rem, 6vw, 5.5rem)",
      lineHeight: "1.02",
      tracking: "-0.03em",
    },
    h1: {
      size: "clamp(2rem, 4vw, 2.5rem)",
      lineHeight: "1.1",
      tracking: "-0.02em",
    },
    h2: {
      size: "clamp(1.625rem, 3vw, 2rem)",
      lineHeight: "1.15",
      tracking: "-0.015em",
    },
    h3: { size: "1.375rem", lineHeight: "1.3" },
    body: { size: "1rem", lineHeight: "1.6" },
    small: { size: "0.875rem", lineHeight: "1.5" },
    eyebrow: {
      size: "0.75rem",
      lineHeight: "1rem",
      tracking: "0.08em",
      weight: 600,
    },
  },
  /** Regular, medium, semibold. No other weight is loaded. */
  weight: { regular: 400, medium: 500, semibold: 600 },
} as const;
