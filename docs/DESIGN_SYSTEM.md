# Design system

Last reviewed: 2026-09-25

**Status: a decided starting identity, not a finished brand.** D-0016
(`docs/DECISIONS.md`) records the current palette and the reasoning behind it.
Nothing here is locked — change the tokens, propose new values, do not work
around them.

## The one rule

**Components reference tokens. Components never contain raw hex values.**

Tokens are CSS custom properties in `src/app/globals.css`, exposed to Tailwind
through `@theme inline`. This is what makes a full visual redirection a
one-file change rather than a repo-wide find-and-replace — which matters
because the identity has already changed once (D-0016) and may again.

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

| Token                 | Utility                       | Light     | Dark      | Purpose                        |
| --------------------- | ----------------------------- | --------- | --------- | ------------------------------ |
| `--bk-surface`        | `bg-surface`                  | `#ffffff` | `#0c1413` | Page background                |
| `--bk-surface-muted`  | `bg-surface-muted`            | `#f4f6f6` | `#131d1c` | Secondary panels               |
| `--bk-surface-raised` | `bg-surface-raised`           | `#ffffff` | `#172322` | Cards                          |
| `--bk-border`         | `border-border-subtle`        | `#dfe4e4` | `#263433` | Dividers                       |
| `--bk-text`           | `text-ink`                    | `#10201e` | `#e9efee` | Body text                      |
| `--bk-text-muted`     | `text-ink-muted`              | `#54605e` | `#9aa8a6` | Secondary text                 |
| `--bk-text-inverted`  | `text-ink-inverted`           | `#ffffff` | `#04231f` | Text on `--bk-primary`         |
| `--bk-primary`        | `bg-primary` / `text-primary` | `#0c5f57` | `#3ecfbd` | Primary action                 |
| `--bk-primary-hover`  | `bg-primary-hover`            | `#08453f` | `#6fe0d2` | Primary action, hovered        |
| `--bk-primary-subtle` | `bg-primary-subtle`           | `#e2f0ee` | `#0f2e2b` | Tinted primary background      |
| `--bk-accent`         | `text-accent` / `bg-accent`   | `#8a5600` | `#e8b45e` | Emphasis away from the primary |
| `--bk-accent-subtle`  | `bg-accent-subtle`            | `#fbf0dc` | `#2a2013` | Tinted accent background       |
| `--bk-success`        | `text-success`                | `#197a4b` | `#4ade80` | Confirmed states               |
| `--bk-warning`        | `text-warning`                | `#8a5a07` | `#fbbf24` | Needs attention                |
| `--bk-danger`         | `text-danger`                 | `#b4232b` | `#f87171` | Rejection, destructive         |

The deep teal-green primary and the dark-gold accent are **decided** — see
D-0016 for the reasoning and what it took to get there (a first version read
as a generic gradient hero; contours replaced it). They are not a locked
brand: a real identity pass can still change them, but that is a new decision
record, not a quiet edit.

**`--bk-text-inverted` is the token that broke once.** In dark mode
`--bk-primary` flips to a LIGHT teal, so the label on a primary button has to
be dark, not white. Leaving it inheriting `#ffffff` from `:root` put a button
label at 1.86:1 contrast. Every colour token now needs a _deliberate_ dark
value — `tests/unit/design-tokens-contrast.test.ts` enforces this structurally
(a colour token that silently inherits its light value fails the build) and
measures every declared foreground/background pair against WCAG AA in both
modes. **Add a pairing to that test's `PAIRS` list whenever a component
introduces a new one** — an unmeasured pair is exactly how the button bug
shipped.

A dark theme is defined under `prefers-color-scheme: dark` with its own
values — never by algorithmically inverting the light ones, which produces
muddy results.

### Spacing

`--bk-space-1` through `--bk-space-12` (0.25rem to 3rem). Keep layout on these
steps rather than inventing intermediate values.

### Radius

`--bk-radius` (0.625rem) → `rounded-token`, for controls and inputs.
`--bk-radius-lg` (1rem) → `rounded-token-lg`, for cards and panels.

### Type

System font stack, deliberately **not** a webfont:

```
ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto,
"Helvetica Neue", "Noto Sans Arabic", "Geeza Pro", Arial, sans-serif
```

Two reasons, both load-bearing (D-0001): the build must not depend on a
network fetch, and the stack must include Arabic faces for the GCC audience.
If a brand typeface is chosen later, it must be **self-hosted** and must have
**real Arabic coverage** — a Latin-only display face looks broken in half the
product. Typographic quality until then comes from scale, weight, measure and
rhythm, not from a font swap.

### Motion

CSS-only, defined at the bottom of `globals.css`: `.bk-reveal` /
`.bk-reveal-in` transition opacity and a small `translateY`, gated entirely
inside `@media (prefers-reduced-motion: no-preference)`. The `Reveal`
component (`src/components/visual/Reveal.tsx`) applies the hidden class from
JavaScript, never from server-rendered markup — content is visible by
default and only becomes hideable once an `IntersectionObserver` exists to
bring it back. Hiding in CSS and revealing in JS was tried first and shipped
a real bug: nine journey steps rendered as permanently blank space for
anyone whose bundle failed to load. No animation library is a dependency;
none of the interaction this product needs costs more than that in CSS.

## Icons

**No icon library is installed yet.** The two directional glyphs in use today
(`←` `→`, mirrored with `rtl:rotate-180` for back/next affordances) are plain
text, not SVG — there has been no icon need beyond that. Per the
`bridge-design` skill: **no emoji as icons** (they render inconsistently
across platforms and are read aloud by their Unicode name). When a real icon
is needed, use inline SVG or a small self-hosted set with real stroke-width
consistency, sized off the type scale, coloured with `currentColor` so it
inherits `text-ink` / `text-primary` / etc. rather than a hard-coded fill.
Non-directional icons (a clock, a magnifier, a checkmark) never mirror in
RTL; directional ones always do.

## Components

`src/components/ui/` — cross-cutting primitives:

- `Container` — standard page gutter and max width.
- `Button` — `primary` / `secondary` variants.
- `SiteHeader` — server component; renders the signed-in state on first
  paint. Destinations and Courses menus built from `DestinationsService`, so
  they only offer what the catalogue has. Native `<details>` menus, enhanced
  by `NavMenus` (one open at a time, Escape and outside-click close).
- `SiteFooter` — site links and the compliance line, in both languages.
- `LocaleToggle` — a form POST to `/api/v1/preferences/locale`, so it works
  without JavaScript. Labelled in the language it switches to.
- `site-copy.ts` — header and footer strings, `Record<Locale, …>`.
- `field.ts` — `FIELD_CLASS` and `LABEL_CLASS` for every text input, select
  and textarea. 16px on phones, because iOS zooms on smaller fields.
- `SignOutButton` — a POST, deliberately not a link (signing out mutates
  state; a GET that mutates can be triggered by prefetch).

`src/components/discovery/` — the school catalogue:
`SchoolCard`, `SchoolList`, `SchoolFilterBar`, `SchoolDetailHeader`,
`CourseList`, `AccommodationList`, `ComparisonTable`, `PriceList`, `MetaLine`,
`SaveSchoolButton`, `StartApplicationPanel`, `EmptyState`, `ErrorState`,
`LoadingSkeleton`, plus `catalog-labels.ts` (exhaustive enum → label maps).

`src/components/auth/` — `AuthForm` (shared shape for register/login; never
sees a session token, since the server sets an httpOnly cookie).

`src/components/journey/` — the nine-stage application journey:
`JourneyTimeline` (orchestrator; every mutation replaces the whole
application from the server rather than patching local state — an optimistic
edit could drift from the audit trail in `application_status_events`),
`FlightBookingDemo` (a deterministic, clearly-labelled simulated flight
search — see its file comment before extending it), `journey-labels.ts`
(stage copy, and `APPLICATION_STATUS_LABEL` for both audiences).

`src/components/home/` — the homepage sections, each a server component
taking `locale`: `HeroSearch` (GET form, works without JavaScript),
`StatsRow` (counted, never rounded up), `CourseTypeGrid`,
`DestinationExplorer` (country tabs are links with `aria-current`),
`WhySection`, `HowItWorks`, `Faq` (native `<details>`), `ClosingCta`. All copy
is in `home-copy.ts`.

`src/components/journey/MessageThread` — the applicant ↔ school thread.
Times render on the client (the server cannot know the reader's time zone),
and applicants always see the payment-safety warning (D-0020).

`src/components/visual/` — `Reveal`, `HeroVisual` / `hero-canvas.tsx` (a
hand-written WebGL panel, dynamically imported, desktop and full-motion only,
`aria-hidden` with no text over it).

Still to build, when a real screen needs one — not speculatively: select,
checkbox/radio styled to match (currently plain native controls with
`accent-primary`), modal, tabs, table, toast, stepper. Build each in
`src/components/ui/` when the need is real.

## Accessibility — requirements, not aspirations

- **Focus is always visible.** `globals.css` sets a `:focus-visible` outline
  globally. Never remove it.
- Text contrast meets WCAG AA (4.5:1 body, 3:1 large text), enforced by
  `tests/unit/design-tokens-contrast.test.ts` in **both** colour schemes.
- Never use colour alone to carry meaning. An application status needs a
  label, not just a coloured dot (`JourneyTimeline`'s stage dots carry a text
  status label alongside the colour for exactly this reason).
- Every form control has an associated label. A placeholder is not a label.
- Semantic HTML first. A `<div onClick>` is not a button; signing out is a
  real `<button>` posting to an API route, not a styled `<a>`.
- Heading levels descend in order.
- Interactive targets are at least 44×44px on touch.

## Responsive behaviour

Mobile first. Tailwind defaults: `sm` 640, `md` 768, `lg` 1024, `xl` 1280.
Every shipped page is checked for horizontal overflow at 320/390/768/1440px
before merge — see the verification section of recent commits for the method
(a headless-browser scroll-width check, not a visual guess).

## RTL and Arabic

Arabic is a first-class requirement, not a translation pass.

- `<html dir>` is currently hard-coded to `ltr` and must become dynamic.
- Use logical CSS properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`,
  `text-end`) rather than left/right, so layouts mirror correctly.
- Directional icons/glyphs need mirroring in RTL (`rtl:rotate-180`).
- Numbers, dates and currency need locale-aware formatting — see
  `src/lib/format-money.ts` and `src/lib/locale.ts`.
- **Never give a card a fixed height.** The same sentence commonly runs wider
  in Arabic than in English; a height tuned to English truncates or overflows
  in RTL.

**Dynamic `dir` is not yet implemented.** Writing new components with logical
properties now costs nothing and avoids a painful retrofit.

## Money

Integer minor units + ISO 4217 code, always. Format through
`formatMoney()` / `Intl.NumberFormat`, never `amountMinor / 100` — several of
this product's core currencies (KWD, BHD, OMR) use 1000 minor units, not 100.
Prices get `tabular-nums` everywhere they render in a list, so a column of
prices lines up. Never compare, sum or sort an amount across currencies — see
D-0014.

## Interaction patterns

- Transitions are short (150–520ms) and apply to opacity, colour and
  transform only.
- Respect `prefers-reduced-motion` — see Motion above.
- Every destructive or state-changing action is a real mutation with a
  server response checked before the UI reflects success; nothing is
  optimistic on an application's status.
- Forms show errors next to the action (a `role="alert"` panel above the
  submit control), not only in a page-level summary.
- Long operations show progress (`pending` / `disabled` button states
  throughout `AuthForm`, `JourneyTimeline`, `StartApplicationPanel`).

## For a visual design pass (Figma, Gemini, or a human)

See `docs/FIGMA_INTEGRATION.md` for the structured rules a Figma MCP session
should follow. In short:

1. **Work in tokens.** Propose new token _values_ under the existing names
   rather than hard-coded colours in components. A palette expressed as
   tokens can be adopted in minutes; one baked into markup cannot.
2. **Do not restructure `src/server/`.** Visual work should not change the
   service layer, the schema, or the API contracts. If a design needs data
   the API does not expose, say so rather than reaching into the database
   from a component — ESLint blocks that (`src/server/**` may not import
   `next` or `react`).
3. Anything a real photograph would normally fill (school campuses, in this
   product) is placeholder artwork that says so inside the image, per
   `docs/SECURITY.md` — never stock photography standing in for a specific
   invented school.

See `AGENTS.md` for the full collaboration rules.
