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
  paper: { light: "#FBF6EC", dark: "#110d0f" }, // page background
  surface: { light: "#FFFFFF", dark: "#2a2024" }, // cards
  "surface-sunken": { light: "#F3EBDA", dark: "#1B1517" },

  // Text
  ink: { light: "#1C1618", dark: "#F3EEE2" },
  "ink-muted": { light: "#5A4F53", dark: "#B5A9AC" },

  // Hairlines. `line` and `line-strong` are DECORATIVE separators (a divider,
  // a card edge, a table rule) and are not measured. The boundary of a form
  // control is not decorative: it is the only thing that says "type here", so
  // it has its own token, `control-border`, held to 3:1 against paper, surface
  // and surface-sunken in both modes (WCAG 1.4.11).
  line: { light: "#E6DCC6", dark: "#3a2d32" },
  "line-strong": { light: "#D3C6A8", dark: "#4a3a40" },
  "control-border": { light: "#7A7074", dark: "#9A8A8F" },

  // Oxblood: primary action, selection, focus and links. One per screen.
  accent: { light: "#8F2D3A", dark: "#E8909C" },
  "accent-hover": { light: "#741F2C", dark: "#F2A9B2" },
  "accent-ink": { light: "#FFFFFF", dark: "#1A0A0D" }, // text on accent
  "accent-subtle": { light: "#F6E4E4", dark: "#3A1A20" },
  // Selected text (::selection): a mid oxblood tint, seen against paper, a card
  // and a sunken area, with `ink` text AA on it (D-0055). On an ink band the
  // selection is band-accent with band text, wired in globals.css.
  selection: { light: "#E8B9BD", dark: "#5A2630" },
  "selection-ink": { light: "#1C1618", dark: "#F3EEE2" }, // text while selected
  // The accent at 18% alpha (0x2E): the flash of a tap on a phone. Not text.
  "tap-highlight": { light: "#8F2D3A2E", dark: "#E8909C2E" },

  // Ink bands (hero, journey, footer) are dark in BOTH modes. In dark mode the
  // band is LIFTED above the page (1.37:1 against paper, D-0033): the page is
  // already near-black, and a band darker than it (1.04:1) vanished.
  band: { light: "#1A1416", dark: "#3f2f35" },
  "band-ink": { light: "#FBF6EC", dark: "#F3EEE2" }, // text on band
  "band-muted": { light: "#C9BDBF", dark: "#C9BDBF" },
  "band-line": { light: "#3A2E31", dark: "#54424a" },
  "band-accent": { light: "#F2B84B", dark: "#F2B84B" }, // links and focus ring on a band
  // The tint over the hero photograph (D-0070): darker than the band, so a
  // modest opacity keeps band text at 4.5:1 over a white pixel
  // (tests/unit/hero-photo.test.tsx).
  "hero-scrim": { light: "#120D0F", dark: "#0E0A0C" },

  // Status. The -subtle tints are backgrounds; `ink` must be AA on them.
  success: { light: "#157347", dark: "#5BD08F" },
  warning: { light: "#8A5A00", dark: "#F2C063" },
  danger: { light: "#B3380A", dark: "#FF8A4D" },
  "success-subtle": { light: "#E3F4EA", dark: "#12301F" },
  "warning-subtle": { light: "#FBEFD3", dark: "#33260A" },
  "danger-subtle": { light: "#FDECE4", dark: "#3A1A10" },
} as const;

export const radius = {
  control: "0.375rem", // 6px — inputs, buttons, chips
  card: "0.625rem", // 10px
  panel: "0.875rem", // 14px — large surfaces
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
 * One resting shadow exists (card), and two more that mean "floats above the page": an overlay
 * (popover, dropdown, dialog) and a sheet (bottom sheet). Nothing static gets
 * one.
 */
export const shadow = {
  card: {
    light: "0 1px 2px rgb(28 22 24 / 0.06)",
    dark: "0 1px 2px rgb(0 0 0 / 0.35)",
  },
  overlay: {
    light:
      "0 8px 24px -8px rgb(18 32 31 / 0.18), 0 2px 6px -2px rgb(18 32 31 / 0.1)",
    dark: "0 8px 24px -8px rgb(0 0 0 / 0.5), 0 2px 6px -2px rgb(0 0 0 / 0.35)",
  },
  sheet: {
    light: "0 -12px 40px -12px rgb(18 32 31 / 0.28)",
    dark: "0 -12px 40px -12px rgb(0 0 0 / 0.6)",
  },
} as const;

/** The grain over an ink band (`.bk-grain::after`): opacity of white, 0 to 1. */
export const grain = { opacity: 0.05 } as const;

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
      lineHeight: "1",
      tracking: "-0.035em",
    },
    h1: {
      size: "clamp(2rem, 4vw, 2.5rem)",
      lineHeight: "1.08",
      tracking: "-0.025em",
    },
    h2: {
      size: "clamp(1.625rem, 3vw, 2rem)",
      lineHeight: "1.12",
      tracking: "-0.02em",
    },
    h3: { size: "1.375rem", lineHeight: "1.25", tracking: "-0.01em" },
    body: { size: "1rem", lineHeight: "1.6" },
    small: { size: "0.875rem", lineHeight: "1.5" },
    eyebrow: {
      size: "0.875rem",
      lineHeight: "1.25rem",
      tracking: "0em",
      weight: 600,
    },
  },
  /** Regular, medium, semibold. No other weight is loaded. */
  weight: { regular: 400, medium: 500, semibold: 600 },
} as const;
