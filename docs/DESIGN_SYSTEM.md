# Design system

Last reviewed: 2026-09-23

**Status: intentionally unfinished.** The visual identity is a live
collaboration between the human developer, Claude Code and Google AI Studio.
What exists today is a neutral token scaffold, not a brand.

Nothing here is locked. Change the tokens; do not work around them.

## The one rule

**Components reference tokens. Components never contain raw hex values.**

Tokens are CSS custom properties in `src/app/globals.css`, exposed to Tailwind
through `@theme inline`. This is what makes a full visual redirection a
one-file change rather than a repo-wide find-and-replace — which matters
because the identity _will_ change.

```tsx
// Yes
<div className="bg-surface-muted text-ink-muted">

// No
<div className="bg-[#f6f7f9] text-[#5a6472]">
```

### A Tailwind v4 trap worth knowing

The v3 shorthand `rounded-[--radius-token]` **compiles silently to invalid
CSS** in v4 — you get `border-radius:--radius-token`, no error, and no rounded
corners. Lint, typecheck and the build all pass.

Use the theme namespace. A token named `--radius-token` under `@theme inline`
generates the utility `rounded-token`:

```tsx
// Yes
<div className="rounded-token">

// No — silently produces invalid CSS in Tailwind v4
<div className="rounded-[--radius-token]">
```

After adding a token, confirm it in the compiled CSS rather than assuming.

## Current tokens

### Colour

| Token                 | Utility                       | Light     | Purpose                |
| --------------------- | ----------------------------- | --------- | ---------------------- |
| `--bk-surface`        | `bg-surface`                  | `#ffffff` | Page background        |
| `--bk-surface-muted`  | `bg-surface-muted`            | `#f6f7f9` | Secondary panels       |
| `--bk-surface-raised` | `bg-surface-raised`           | `#ffffff` | Cards                  |
| `--bk-border`         | `border-border-subtle`        | `#e3e6ea` | Dividers               |
| `--bk-text`           | `text-ink`                    | `#14181f` | Body text              |
| `--bk-text-muted`     | `text-ink-muted`              | `#5a6472` | Secondary text         |
| `--bk-primary`        | `bg-primary` / `text-primary` | `#0f766e` | Primary action         |
| `--bk-success`        | `text-success`                | `#197a4b` | Confirmed states       |
| `--bk-warning`        | `text-warning`                | `#9a6207` | Needs attention        |
| `--bk-danger`         | `text-danger`                 | `#b4232b` | Rejection, destructive |

The teal primary is a **placeholder**, chosen to be inoffensive and legible. It
carries no brand meaning yet.

A dark theme is defined under `prefers-color-scheme: dark` with its own values
— not by algorithmically inverting the light ones, which produces muddy
results.

### Spacing

`--bk-space-1` through `--bk-space-12` (0.25rem to 3rem). Keep layout on these
steps rather than inventing intermediate values.

### Radius

`--bk-radius` (0.625rem) for controls and inputs, `--bk-radius-lg` (1rem) for
cards and panels.

### Type

System font stack, deliberately **not** a webfont:

```
ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto,
"Helvetica Neue", "Noto Sans Arabic", "Geeza Pro", Arial, sans-serif
```

Two reasons: the build must not depend on a network fetch, and the stack must
include Arabic faces for the GCC audience. If a brand typeface is chosen later,
it must be self-hosted and must have real Arabic coverage — a Latin-only
display face will look broken in half the product.

## Components

`src/components/ui/` currently holds only what the placeholder homepage needed:

- `Container` — standard page gutter and max width. Use this instead of ad-hoc
  `mx-auto px-*`.
- `Button` — `primary` and `secondary` variants.

Components still to build: input, select, checkbox, radio, card, badge, status
pill, modal, tabs, table, pagination, empty state, toast, file upload, stepper,
skeleton.

Do not build these speculatively. Build each when a real screen needs it, and
put it here rather than inlining it.

## Accessibility — requirements, not aspirations

- **Focus is always visible.** `globals.css` sets a `:focus-visible` outline
  globally. Never remove it. Keyboard users cannot navigate without it.
- Text contrast meets WCAG AA (4.5:1 body, 3:1 large text). Check the dark
  theme too — it is easy to get right in light and wrong in dark.
- Never use colour alone to carry meaning. An application status needs a label,
  not just a coloured dot.
- Every form control has an associated label. A placeholder is not a label.
- Semantic HTML first. A `<div onClick>` is not a button.
- Heading levels descend in order.
- Interactive targets are at least 44×44px on touch.

## Responsive behaviour

Mobile first. A large share of this audience will arrive on a phone.

Tailwind defaults: `sm` 640, `md` 768, `lg` 1024, `xl` 1280.

Design the phone layout first and let it widen. Retrofitting a desktop design
onto a phone produces the worse result.

## RTL and Arabic

Arabic is a first-class requirement, not a translation pass.

- `<html dir>` is currently hard-coded to `ltr` and must become dynamic.
- Use logical CSS properties (`ms-*`, `me-*`, `ps-*`, `pe-*`) rather than
  left/right, so layouts mirror correctly.
- Directional icons (arrows, chevrons) need mirroring in RTL.
- Numbers, dates and currency need locale-aware formatting.

**None of this is implemented.** Writing new components with logical properties
now costs nothing and avoids a painful retrofit.

## Interaction patterns

- Transitions are short (150–200ms) and apply to colour and transform only.
- Respect `prefers-reduced-motion`.
- Every destructive action requires confirmation.
- Forms show errors next to the field, not only in a summary.
- Long operations show progress. Applications, uploads and searches all need
  loading and empty states designed, not defaulted.

## For Google AI Studio / Gemini

Visual exploration is genuinely wanted here. Two things make it land cleanly:

1. **Work in tokens.** Propose new token _values_ rather than hard-coded
   colours in components. A palette expressed as tokens can be adopted in
   minutes.
2. **Do not restructure `src/server/`.** Frontend work should not change the
   service layer, the schema, or the API contracts. If a design needs data the
   API does not expose, say so in the pull request rather than reaching into
   the database from a component — ESLint will block that anyway.

See `AGENTS.md` for the full collaboration rules.
