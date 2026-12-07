---
name: bridge-design
description: The Bridge Knowledge design and UI-copy standard — design tokens, the Tailwind v4 radius trap, money formatting, Arabic/RTL, compliance-bound copy, and what "AI slop" looks like here so it does not get shipped. Use this skill whenever you touch anything a user sees: a page or component under src/app/ or src/components/, a Tailwind class, src/app/globals.css, a colour, spacing or radius value, a price or currency, a school or accreditation listing, any user-facing string, or any layout/styling/visual-polish request. Use it even when the request sounds purely functional ("add a card", "make this look better", "show the price", "build the search results page") — those are exactly the changes that quietly break the token system, the RTL story, or the compliance rules.
---

# Bridge Knowledge design standard

This skill is the short, enforceable version of `docs/DESIGN_SYSTEM.md`. That
document is the reference and stays authoritative; read it when you need the
full token table or the accessibility detail. This skill is what you keep in
your head while writing a component.

Two supporting documents matter as much as the design system itself, because
several rules here are compliance requirements rather than taste:
`docs/PROJECT.md` ("Product principles") and `docs/SECURITY.md`
("Product-integrity rules").

## 1. Tokens, and the one rule

**Components reference tokens. Components never contain a raw hex value.**

Tokens are CSS custom properties in `src/app/globals.css`, exposed to Tailwind
through `@theme inline`. The `--bk-*` properties hold the values; the
`@theme inline` block turns them into utilities.

```tsx
// Yes
<div className="bg-surface-sunken text-ink-muted border-line">

// No
<div className="bg-[#f6f7f9] text-[#5a6472]">
<div style={{ backgroundColor: "#f6f7f9" }}>
```

The reason is not tidiness. The identity is set in one place
(`src/design/tokens.ts`, mirrored in `globals.css`), so a future change is a
one-file change. Every hard-coded colour is a place that silently keeps the
old brand, and you will not find it by looking at a screenshot.

The current utilities:

- Colour: `bg-paper`, `bg-surface`, `bg-surface-sunken`, `text-ink`,
  `text-ink-muted`, `border-line`, `border-line-strong`, `bg-accent` /
  `text-accent`, `bg-accent-hover`, `text-accent-ink`, `bg-accent-subtle`,
  `border-control-border`, `outline-focus`,
  `bg-band`, `text-band-ink`, `text-band-muted`, `border-band-line`,
  `text-band-accent`, and `success` / `warning` / `danger` plus their
  `-subtle` backgrounds.
- Shape: `rounded-control`, `rounded-card`, `rounded-panel`, `rounded-full`
  for pills.
- Elevation and motion: `shadow-overlay`, `shadow-sheet`, `ease-standard`,
  `ease-emphasised`.
- Type: `text-display`, `text-h1`, `text-h2`, `text-h3`, `text-eyebrow`.

**Legacy aliases are removed (D-0032).** The old names (`bg-surface-muted`,
`bg-surface-raised`, `border-border-subtle`, `text-ink-inverted`,
`bg-primary` / `text-primary` and their `-hover` / `-subtle`, `rounded-token`,
`rounded-token-lg`) no longer exist. A utility that names one compiles to
nothing and raises no error, so the element silently loses its colour or radius.
Use `bg-surface-sunken`, `bg-surface`, `border-line`, `text-accent-ink`,
`bg-accent` / `text-accent` (`-hover`, `-subtle`), `rounded-control` and
`rounded-card`. A unit test scans `src/` for them.

**If you need a value that does not exist, add a token — do not inline one.**
Add the `--bk-*` property under `:root`, give it a real dark-theme value under
`prefers-color-scheme: dark`, and expose it in `@theme inline`. Deriving the
dark value by inverting the light one produces muddy greys; pick it.

Spacing follows Tailwind's scale (`--bk-space-1`, `-2`, `-3`, `-4`, `-6`, `-8`
and `-12` mirror seven of its steps). Stay on the scale's steps rather than
inventing intermediate values, so rhythm survives a redesign.

## 2. The Tailwind v4 radius trap

This one has already bitten this repo once, and nothing in the toolchain
catches it.

The Tailwind v3 shorthand `rounded-[--radius-card]` **compiles silently to
invalid CSS** in v4. You get `border-radius: --radius-card`, no error, no
rounded corners. `pnpm lint`, `pnpm typecheck` and `pnpm build` all pass.

Use the theme namespace instead. A token named `--radius-card` under
`@theme inline` generates the utility `rounded-card`:

```tsx
// Yes
<div className="rounded-card">

// No — compiles to `border-radius: --bk-radius-card`, which is invalid
<div className="rounded-[--bk-radius-card]">

// Valid CSS, but still wrong here: it bypasses the theme namespace and
// couples the component to the raw --bk-* property name
<div className="rounded-[var(--bk-radius-card)]">
```

The trap is specifically a **bare custom property inside arbitrary-value
brackets**. Wrapping it in `var()` fixes the CSS but not the design problem, so
neither form belongs in a component. It is not limited to radius — `text-[--x]`
and `bg-[--x]` fail the same way.

**After adding a token, verify it in the compiled CSS rather than assuming.**
Build and grep `.next` for the generated utility. A visual check is not enough;
an un-rounded corner looks like a design choice.

## 3. Money

Money is an **integer in the currency's minor unit** plus an **ISO 4217 code**.
The schema already enforces this: `price_amount_minor` is an `integer`,
`price_currency` is a `char(3)`.

- Never a float, anywhere — not in the database, not in a service, not in a
  React prop, not in `JSON.parse`'d state. Binary floating point cannot
  represent `0.1`, and a rounding drift in a quoted tuition fee is the kind of
  bug a family notices before you do.
- Never render a minor-unit integer directly. `150000` is not a price. Divide
  by the currency's exponent and format with `Intl.NumberFormat`, passing the
  currency code and the active locale.
- **Never compare, sum or sort amounts across currencies.** `1000 SAR` and
  `1000 USD` are not comparable and there is no exchange rate in this system.
  If a screen sorts by price, it either filters to one currency first or it is
  wrong. Note that `courses_price_idx` is on `(price_currency, price_amount_minor)`
  — currency first, deliberately.
- A quoted price is captured on the application at submission
  (`quoted_total_minor` and `quoted_currency` on `applications`). Render the **quoted** figure
  on a submitted application, never today's catalogue price. A family was told
  a number; the screen must keep telling them that number.

Not every currency has two decimal places. Derive the exponent from the
currency code via `Intl.NumberFormat`; do not hard-code `/ 100`.

## 4. Arabic and RTL

Arabic is a first-class requirement for a GCC audience, not a translation pass
bolted on later. `<html lang dir>` is set from the visitor's `bk_locale` cookie
(D-0019) and every shipped page has English and Arabic copy, so a component that
hard-codes left or right is already wrong in production.

**Use logical properties. Never hard-code left or right.**

| Instead of                | Use                       |
| ------------------------- | ------------------------- |
| `ml-4` / `mr-4`           | `ms-4` / `me-4`           |
| `pl-4` / `pr-4`           | `ps-4` / `pe-4`           |
| `text-left`               | `text-start`              |
| `text-right`              | `text-end`                |
| `border-l` / `border-r`   | `border-s` / `border-e`   |
| `left-0` / `right-0`      | `start-0` / `end-0`       |
| `rounded-l` / `rounded-r` | `rounded-s` / `rounded-e` |

Symmetric utilities (`px-*`, `mx-*`) are fine — they mirror trivially.

Beyond spacing:

- **Directional icons mirror.** Arrows, chevrons, back buttons, progress
  steppers and carousel controls all point the other way in RTL. An
  unmirrored "next" arrow points backwards.
- **Non-directional icons do not mirror.** A clock, a magnifier, a checkmark
  stay as they are. Flipping the whole icon set is the other failure mode.
- **Format numbers, dates and currency through `Intl`**, with the active
  locale. Do not concatenate a currency symbol onto a string.
- Do not assume Arabic text is shorter or longer than English. Let containers
  grow; avoid fixed widths sized to an English string.
- **Never give a card a fixed height.** Use `flex flex-col justify-between` and
  let it size to its content. The same sentence in Arabic commonly runs wider
  than its English source, so a height tuned to English truncates or overflows
  in RTL. This is the single most common way a layout that looked fine in
  review breaks for half the audience.

## 4a. Two details that look like styling and are not

Both of these have been undone by accident before, because each looks like a
cosmetic choice a developer is free to tidy up. Neither is.

**Prices carry `tabular-nums`.** Proportional digits have different widths, so
a column of prices goes jagged and stops being scannable the moment the digits
differ — which is always. `tabular-nums` forces even advance widths and the
column lines up. It belongs on every rendered amount: cards, course rows,
accommodation rows and the comparison table. Removing it does not look broken
in a screenshot of one card; it looks broken in a list of ten.

**Metadata rows separate with a middot, not with pills.** "London · United
Kingdom · Est. 1998" is one scannable line. The same four facts as rounded
chips is four boxes competing with the school name, and it is the single
clearest visual tell of a generated interface — see section 7. Chips also
break the line badly in RTL, where the separator has to sit on the other side.
`MetaLine` exists for this; use it rather than hand-rolling a row. The
separators are `aria-hidden`, because a screen reader announcing "middot"
between every fact is worse than a pause.

## 5. Copy — these are compliance rules, not tone

Bridge Knowledge operates in a regulated space and much of its audience is
covered by Saudi Arabia's PDPL. The following are requirements from
`docs/SECURITY.md` and `docs/PROJECT.md`, and they bind generated copy,
placeholder text, seed data, empty states and marketing sections alike.

**Accreditations are claims, not verified facts.** School accreditations in
`schools.accreditations` are supplied by the school. The UI must not present
them as platform-verified unless the platform actually verified them.

```tsx
// Yes
<p>Accreditations listed by the school: British Council, English UK</p>
<Badge>Reported by the school</Badge>

// No
<Badge>✓ Verified by Bridge Knowledge</Badge>
<p>Accredited and verified.</p>
```

**Bridge Knowledge is not a government authority and grants nothing.** It does
not issue visas, residence permits or approvals. It helps people navigate
those processes.

```text
Yes
  "We'll guide you through the student visa application."
  "Documents you'll need for your visa appointment."

No
  "Get your visa through Bridge Knowledge."
  "Visa approval in 14 days."
  "We'll secure your student visa."
```

Be careful with the softer version of this too — "guaranteed placement",
"approved", "official" and "authorised" all imply an authority the platform
does not have.

**Never invent social proof.** No fabricated reviews, star ratings,
testimonials, student counts, success rates, partner logos or "trusted by"
figures — not as placeholder content, not as seed data, not in a design mock.
A fake rating is a false statement about a real school that the platform is
publishing. If a screen needs a ratings area, build the empty state and say the
data is not available yet.

**Do not claim a status the system cannot prove.** If nothing in the codebase
computes "fastest response time" or "most popular", the UI cannot say it.

When you need copy for something that does not exist yet, write the honest
empty state. That is genuinely more useful to the next person than lorem ipsum
dressed as a testimonial.

## 6. No AI slop

Every one of these is the default an assistant reaches for when it is
generating a screen rather than designing one. They are recognisable on sight,
and to the target audience — families spending real money on a child's
education abroad — they read as untrustworthy, which is the opposite of what
this product needs.

- **No purple/violet gradients.** `from-purple-500 to-indigo-600`, and the
  blue-to-violet variants, are the single clearest tell. Also no gradient
  text, no gradient borders, no gradient buttons.
- **No centred hero with a gradient blob.** The centred headline over a
  soft-focus radial glow, with two pill buttons underneath, belongs to a
  thousand other landing pages. If the homepage's job is to start a school
  search, lead with the search.
- **No cookie-cutter card grid.** Three equal rounded cards, each with a
  drop shadow, an icon at the top, a bold line and two grey lines, is
  furniture, not information design. Cards here should differ because the
  things inside them differ — a school listing and a status summary are not
  the same object.
- **No decorative drop shadows.** A shadow should mean elevation: something
  floats above the page (a popover, a dropdown, a modal). A shadow on a
  static card means nothing. Use `border-line` and `bg-surface` to separate
  surfaces. Only `shadow-overlay` and `shadow-sheet` exist.
- **No emoji as icons.** 🎓 📚 ✈️ ✅ render differently on every platform, are
  read aloud by screen readers as their Unicode names, and are usually a
  stand-in for not having chosen an icon set. Use SVG icons, or text.
  (Emoji as _content_ — inside a message a user actually typed — is fine.)
- **No filler marketing sections.** Do not add a features strip, a stats band,
  a "why choose us" row or an FAQ accordion that nobody asked for. Build the
  screen that was requested. Two exceptions, per D-0030: an FAQ is allowed on
  `/how-it-works` (never the homepage), and a catalogue strip of counts is
  allowed only when every number is computed from the database.
- **No invented numbers for visual balance.** "10,000+ students" to fill a
  space is a lie with a number in it. See §5.

### On the font

The typeface is **IBM Plex Sans with IBM Plex Sans Arabic**, self-hosted
through `@fontsource` at weights 400, 500 and 600 only (D-0030, which amends
the earlier system-font stance). It is a considered decision, not a default,
so the rules are:

- Do not swap in another webfont (Inter, Poppins, Montserrat) to make
  something look designed.
- Do not add a Google Fonts `<link>` or a `next/font` network fetch. Fonts are
  imported from `@fontsource` in `layout.tsx`.
- Do not load another weight. Hierarchy comes from scale, weight within
  400/500/600, measure and rhythm.
- Arabic uses Plex Sans Arabic, and `html[lang="ar"]` scales the root to
  106.25% for optical match. Do not undo that per component.
- Change the typeface through `docs/DECISIONS.md`, not in passing.

## 7. Visual direction: "Ink & Paper"

Set by D-0030 (`docs/DECISIONS.md`). This takes precedence over any earlier
aesthetic assumption. The values live in `src/design/tokens.ts`.

- **Roles.** `paper` is the page, `surface` is a card on it, `surface-sunken`
  is a recessed area. `ink` is text, `ink-muted` is secondary text. `line` is
  a hairline and `line-strong` a heavier decorative rule; **neither is a
  control border**. `control-border` (`border-control-border`) is the boundary
  of an input, select, textarea, range field, filter chip or segmented track:
  it is held to 3:1 against paper, surface and sunken.
- **One accent per screen.** Cobalt (`accent`) is the primary action,
  selection, focus and links. One primary action per view; everything else is
  ink, outline or link. Never use it as decoration, and never as a second
  brand colour.
- **Ink bands.** Hero, journey and footer sit on `band` with `band-ink`,
  `band-muted`, `band-line` and `band-accent`. They are dark in both modes.
  Do not use `text-ink` or `text-accent` on a band. **Focus on a band:** use
  `bg-band` (or `data-band` / `bk-band` on a dark wrapper that is not
  `bg-band`) and the focus ring switches to `band-accent` by itself
  (`--bk-focus`); cobalt on the band is only 2.7:1 in light mode. Never set
  `outline-accent` or a ring colour by hand there, and use `outline-focus`
  when a component draws the ring on a wrapper. Do not put `data-band` on a
  focusable element that draws its ring outside the band; put it on the dark
  child. A light surface nested inside a band (menu panel, dialog, white card)
  needs `data-surface`, which resets the ring to the accent; Menu, Dialog and
  Sheet already have it.
- **Links and controls.** A link in running text is underlined at rest
  (`TextLink`): cobalt is under 3:1 against ink, so colour is not enough. A
  fixed bottom bar (`StickyActionBar`) reserves its own room; do not add
  `pb-24`. Never toast while a Dialog or Sheet is open (the toast is inert
  behind it).
- **Type.** `text-display` for the one hero headline, `text-h1` to `text-h3`
  for headings, `text-eyebrow` (uppercase, tracked) for labels above a
  heading. Body is 1rem at 1.6. Weights 400, 500 and 600 only. `tabular-nums`
  stays per element (prices), never global.
- **Radius.** `rounded-control` for inputs and buttons, `rounded-card` for
  cards, `rounded-panel` for large surfaces, `rounded-full` for pills.
- **Shadows.** Only `shadow-overlay` (popover, dropdown, dialog) and
  `shadow-sheet` (bottom sheet). Never on a static card.
- **Motion.** 120, 200 or 320 ms with `ease-standard` or `ease-emphasised`,
  nothing else: `tests/unit/motion-tokens.test.ts` fails on a raw duration,
  easing or `transition-all` anywhere in `src/` (D-0034). Animate `transform`,
  `translate`, `scale` and `opacity` only. Content is visible with no script
  and under `prefers-reduced-motion`: a hidden state is added by script, never
  by the server or by CSS alone (`MaskedHeading`, `RevealObserver`). Scroll
  reveals are D-0076 only: section headings, tiles and cards below the fold
  ease in once (translate at most 12px + opacity, 320 ms); link cards lift 2px
  and zoom their photo to 1.03 on hover. Hover colour changes stay instant, no
  hover fades, no other scroll animation. Slide directions use
  `--bk-flip`, not `rtl:`. A `view-transition-name` is set from script for one
  transition and removed; never in a stylesheet or in markup.
- **Icons.** The local SVG set traced from Lucide (ISC), `currentColor`,
  consistent stroke width. Directional icons mirror in RTL. No icon
  dependency, no emoji.
- **Imagery.** No stock photography. Until real photos exist, use generated,
  labelled "city cards". When photographs arrive: natural light, real
  students, no posed stock, 3:2, no text inside the image.
  An address a school supplies reaches `<img src>`, a link or `og:image` only
  through `safeAssetUrl` (`http(s)` without credentials or a local path; never `data:`,
  `javascript:`, `//host`, or an address with a control character or a space).

## 8. Before you call a UI change done

1. No hex values, no `rgb()`, no arbitrary colour utilities in the component.
2. Any new token exists in `src/design/tokens.ts` and under `:root`, has a
   chosen dark value, is exposed in `@theme inline`, and is in the contrast
   test if it carries text.
3. No `rounded-[--...]` or other bare-custom-property arbitrary values, and no
   `var()` workaround either; new utilities confirmed in the compiled CSS.
4. Logical properties throughout; directional icons mirror.
5. Money is integer minor units, formatted through `Intl`, never mixed across
   currencies.
6. Copy claims nothing about verification, visas, authority or popularity that
   the system cannot back.
7. No invented reviews, ratings, testimonials or counts.
8. Contrast meets WCAG AA in **both** themes; focus rings intact; every control
   labelled; colour is never the only carrier of meaning.
9. It works at phone width first.
10. Nothing in §6 shipped.

## Related

- `docs/DESIGN_SYSTEM.md` — full token table, accessibility, component inventory
- `docs/PROJECT.md` — product principles
- `docs/SECURITY.md` — product-integrity rules
- `CLAUDE.md` — known traps in this codebase
- `AGENTS.md` — collaboration rules and agent lanes
