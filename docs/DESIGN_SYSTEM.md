# Design system

Last reviewed: 2026-10-07 (W10)

**Status: a decided direction, built and shipped: "Ink & Paper".** D-0030
(`docs/DECISIONS.md`) records the palette, typeface and reasoning; D-0031 to
D-0033 the dark surfaces and token cleanup, D-0034 the motion rules and D-0035
the accessibility and performance rules. The typed source of every value is
`src/design/tokens.ts`; `src/app/globals.css` mirrors it, and
`tests/unit/design-tokens-sync.test.ts` fails the build if they differ. Nothing
here is locked — change the tokens, propose new values, do not work around
them.

## The one rule

**Components reference tokens. Components never contain raw hex values.**

Tokens are CSS custom properties in `src/app/globals.css`, exposed to Tailwind
through `@theme inline`. This is what makes a full visual redirection a
one-file change rather than a repo-wide find-and-replace — which matters
because the identity has already changed once (D-0016 to D-0030) and may again.

```tsx
// Yes
<div className="bg-surface-sunken text-ink-muted">

// No
<div className="bg-[#f6f7f9] text-[#5a6472]">
```

### A Tailwind v4 trap worth knowing

The v3 shorthand `rounded-[--radius-card]` **compiles silently to invalid
CSS** in v4 — you get `border-radius:--radius-card`, no error, and no rounded
corners. Lint, typecheck and the build all pass.

Use the theme namespace. A token named `--radius-card` under `@theme inline`
generates the utility `rounded-card`:

```tsx
// Yes
<div className="rounded-card">

// No — silently produces invalid CSS in Tailwind v4
<div className="rounded-[--radius-card]">
```

After adding a token, confirm it in the compiled CSS rather than assuming.

## Current tokens

### Colour

| Token                 | Utility                     | Light     | Dark      | Purpose                         |
| --------------------- | --------------------------- | --------- | --------- | ------------------------------- |
| `--bk-paper`          | `bg-paper`                  | `#F6F4EF` | `#0B0D11` | Page background                 |
| `--bk-surface`        | `bg-surface`                | `#FFFFFF` | `#171B23` | Cards                           |
| `--bk-surface-sunken` | `bg-surface-sunken`         | `#EFECE5` | `#10141A` | Recessed areas                  |
| `--bk-ink`            | `text-ink`                  | `#0E1116` | `#F1EFEA` | Body text                       |
| `--bk-ink-muted`      | `text-ink-muted`            | `#5A606B` | `#A3A8B2` | Secondary text                  |
| `--bk-line`           | `border-line`               | `#E2DED5` | `#262A33` | Hairlines                       |
| `--bk-line-strong`    | `border-line-strong`        | `#CFCAC0` | `#3A3F4A` | Decorative rules (not measured) |
| `--bk-control-border` | `border-control-border`     | `#87837A` | `#6B7180` | Form control boundary (3:1)     |
| `--bk-accent`         | `bg-accent` / `text-accent` | `#2743E3` | `#8FA0FF` | Primary action, focus, links    |
| `--bk-accent-hover`   | `bg-accent-hover`           | `#1E36C4` | `#A9B6FF` | Accent, hovered                 |
| `--bk-accent-ink`     | `text-accent-ink`           | `#FFFFFF` | `#0B0D11` | Text on `--bk-accent`           |
| `--bk-accent-subtle`  | `bg-accent-subtle`          | `#E8ECFF` | `#1A2150` | Tinted accent background        |
| `--bk-band`           | `bg-band`                   | `#0E1116` | `#242B39` | Ink bands (dark in both modes)  |
| `--bk-band-ink`       | `text-band-ink`             | `#F6F4EF` | `#F1EFEA` | Text on a band                  |
| `--bk-band-muted`     | `text-band-muted`           | `#A3A8B2` | `#A3A8B2` | Secondary text on a band        |
| `--bk-band-line`      | `border-band-line`          | `#262A33` | `#333C4B` | Hairlines on a band             |
| `--bk-band-accent`    | `text-band-accent`          | `#8FA0FF` | `#8FA0FF` | Links and actions on a band     |
| `--bk-success`        | `text-success`              | `#157347` | `#5BD08F` | Confirmed states                |
| `--bk-warning`        | `text-warning`              | `#8A5A00` | `#F2C063` | Needs attention                 |
| `--bk-danger`         | `text-danger`               | `#B42318` | `#FF8A80` | Rejection, destructive          |
| `--bk-success-subtle` | `bg-success-subtle`         | `#E3F4EA` | `#12301F` | Success background              |
| `--bk-warning-subtle` | `bg-warning-subtle`         | `#FBEFD3` | `#33260A` | Warning background              |
| `--bk-danger-subtle`  | `bg-danger-subtle`          | `#FDE8E5` | `#3A1512` | Danger background               |

The palette is **decided** — see D-0030. Cobalt is the only accent: one primary
action per screen. Ink bands (hero, journey, footer) are dark in both colour
modes and use the `band-*` tokens, never `ink` or `accent`.

**`control-border` is the border of anything you type into or pick from.** A
field's fill is 1.1:1 against the page, so its border is the only thing that
says "type here", and WCAG 1.4.11 asks 3:1 for it. `control-border` is measured
against `paper`, `surface` and `surface-sunken` in both modes
(`#87837A`: 3.4, 3.8, 3.2 in light; `#6B7180`: 4.0, 3.7, 3.8 in dark). Use it
for `Input`, `Select`, `Textarea`, `RangeInputs`, `FilterChip` and the
`SegmentedControl` track (`FIELD_BASE_CLASS` already does). `line` and
`line-strong` stay **decorative**: a divider, a card edge, a table rule.
Native checkboxes and radios draw their own border in the browser; with
`color-scheme: light dark` on `:root` they follow the theme.

### Ink bands and the focus ring

**In dark mode a band is lifted above the page** (D-0031, lifted further in
D-0033): the page is near-black (`#0B0D11`), so a band at `#05070A` was 1.04:1
against it and vanished (the hero merged with the header, the auth panel was a
faint shadow). The dark band is `#242B39`: 1.37:1 against paper, 1.30:1 against
`surface-sunken` and 1.22:1 against a card; its hairline is `#333C4B`. Dark
`surface` (`#171B23`, 1.13:1 against paper) and `surface-sunken` (`#10141A`)
were lifted with it so a card reads as a card without its border. Text on a band
still passes AA (ink 12.4:1, muted 5.9:1, accent 5.8:1), and
`design-tokens-contrast.test.ts` holds the band to at least 1.3:1 against paper
and sunken, its line to 1.2:1 against it, and dark `surface` to 1.1:1 against
paper. A band that sits against paper in dark mode may also carry
`border border-band-line` (the auth panel and the how-it-works hero do).

The global `:focus-visible` ring is `2px solid var(--bk-focus)`, and
`--bk-focus` is `--bk-accent` (a reference, not a colour of its own; both
values are already measured). Cobalt on the ink band is only 2.7:1 in light
mode, so **inside a band `--bk-focus` becomes `--bk-band-accent`** (7.8:1). The
property inherits, so every link and button inside a band picks the light ring
up with no per-component work.

- A band is anything with `bg-band`, the `bk-band` class or a `data-band`
  attribute. All current bands use `bg-band` and need nothing more. Put
  `data-band` on the wrapper of anything dark that is not `bg-band` (Toast and
  CityCard carry it explicitly).
- W1's hero, journey and footer: use `bg-band` on the section and do not set
  focus colours yourself. Do not use `text-accent` or `outline-accent` on a
  band.
- If a component draws its ring on a wrapper (`has-focus-visible:`,
  `peer-focus-visible:`), use `outline-focus`, not `outline-accent`.
- Do **not** put `data-band` (or `bg-band` / `bk-band`) on a focusable element
  whose ring is drawn OUTSIDE the band (a card that is itself a link, on
  paper): the ring would be the light band colour on a light page. Put it on the
  dark child inside the link.
- The reverse holds too: a **light surface inside a band** (a Menu panel, a
  Dialog or Sheet rendered inside the hero, a white card in the journey band)
  inherits the light ring and gets 2.4:1 on white. Give it `data-surface` (or
  the `bk-surface` class), which resets `--bk-focus` to the accent. Menu, Dialog
  and Sheet already carry it.
- Contrast is tested: `tests/unit/design-tokens-contrast.test.ts` has a
  non-text (3:1) list for accent on paper, surface, sunken and accent-subtle,
  and band-accent on band, in both modes, plus checks that the stylesheet
  really wires `--bk-focus` that way.

**Legacy aliases are gone (D-0032).** The previous utility names no longer
exist, and a utility that names one compiles to nothing, with no error. Use the
new name:

| Removed                      | Use                        |
| ---------------------------- | -------------------------- |
| `bg-surface-muted`           | `bg-surface-sunken`        |
| `bg-surface-raised`          | `bg-surface`               |
| `border-border-subtle`       | `border-line`              |
| `text-ink-inverted`          | `text-accent-ink`          |
| `bg-primary`, `text-primary` | `bg-accent`, `text-accent` |
| `bg-primary-hover`           | `bg-accent-hover`          |
| `bg-primary-subtle`          | `bg-accent-subtle`         |
| `rounded-token`              | `rounded-control`          |
| `rounded-token-lg`           | `rounded-card`             |

`tests/unit/no-legacy-token-aliases.test.ts` scans all of `src/` (comments
included) and fails if any of them, or the `--color-primary` / `--radius-token`
custom properties behind them, comes back.

**The label on the accent is the token that broke once.** In dark mode the
accent flips to a LIGHT colour, so the label on a primary button has to be
dark, not white. Leaving it inheriting white from light mode once put a button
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

`--bk-space-1`, `-2`, `-3`, `-4`, `-6`, `-8` and `-12` (seven steps, 0.25rem to
3rem) are declared in `globals.css` and mirror Tailwind's own spacing scale (`p-4` is 1rem, the same
as `--bk-space-4`). Components use Tailwind's spacing utilities, so the
properties themselves are read nowhere today (listed as debt in `docs/TASKS.md`).
Stay on the scale's steps rather than inventing intermediate values.

### Radius

`--bk-radius-control` (0.375rem) → `rounded-control`, for inputs and buttons.
`--bk-radius-card` (0.625rem) → `rounded-card`, for cards.
`--bk-radius-panel` (0.875rem) → `rounded-panel`, for large surfaces.
Pills use `rounded-full`.

### Shadow

One resting shadow, `--bk-shadow-card` → `shadow-card` (`Card`, D-0079), and two for things that float above the page: `--bk-shadow-overlay` →
`shadow-overlay` (popover, dropdown, dialog) and `--bk-shadow-sheet` →
`shadow-sheet` (bottom sheet). Nothing else static gets one.

**v2 (proposal, `docs/design/V2_DIRECTION.md`):** `shadow-card` is a neutral lift (`--bk-shadow-card`) (now used by `Card` at rest, D-0079). The gradients were removed (D-0077); bands are flat `bg-band`. `accent-2` (a warm second accent) is for highlights that are not actions.

### Type

IBM Plex Sans with IBM Plex Sans Arabic, self-hosted through `@fontsource`
(weights 400, 500, 600; `font-display: swap`), imported in `src/app/layout.tsx`
— D-0030. The system faces follow as fallback and carry Arabic if the files
fail:

```
"IBM Plex Sans", "IBM Plex Sans Arabic", ui-sans-serif, system-ui,
-apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", "Geeza Pro", Arial,
sans-serif
```

Self-hosted, so the build never depends on a network fetch, and the face has
real Arabic coverage. Any future change of typeface must keep both properties.
`html[lang="ar"]` scales the root to 106.25% because Plex Sans Arabic sets
smaller than the Latin face.

| Utility        | Size                                | Line height | Tracking |
| -------------- | ----------------------------------- | ----------- | -------- |
| `text-display` | `clamp(2.25rem, 6vw, 5.5rem)`       | 1.02        | -0.03em  |
| `text-h1`      | `clamp(2rem, 4vw, 2.5rem)`          | 1.1         | -0.02em  |
| `text-h2`      | `clamp(1.625rem, 3vw, 2rem)`        | 1.15        | -0.015em |
| `text-h3`      | 1.375rem                            | 1.3         |          |
| body           | 1rem                                | 1.6         |          |
| `text-sm`      | 0.875rem                            | 1.5         |          |
| `text-eyebrow` | 0.875rem, weight 600, sentence case | 1.25rem     | 0        |

`tabular-nums` is applied per element (prices), not globally.

### Motion

Motion explains structure and confirms actions; it never decorates. D-0034 is
the record. Everything below degrades to no motion under
`prefers-reduced-motion` and without JavaScript, and content is never hidden
before JavaScript has run.

**Tokens.** Durations `--bk-duration-fast/base/slow` (120, 200, 320 ms, the
Tailwind classes `duration-120/200/320`) and easings `--bk-ease-standard` and
`--bk-ease-emphasised` (`ease-standard`, `ease-emphasised`). `fast` is press
and exit, `base` is a fade or a hover cue, `slow` is something that moves a
distance (a sheet, a reveal, a card morphing into a page). Every duration and
easing in `src/` comes from them: `tests/unit/motion-tokens.test.ts` scans all
of `src/` for a raw `cubic-bezier(`, a `duration-N` that is not a token, a
built-in `ease-*`, `transition-all`, a literal time in a `transition` or
`animation`, and any `animate-*` other than the spinner and skeleton pulse.
Only `transform`, `translate`, `scale`, `opacity` and (for the headline mask)
`clip-path` animate. No animation library is a dependency.

**Reduced motion** is two layers. CSS: motion rules sit inside
`prefers-reduced-motion: no-preference`, and a global `reduce` rule collapses
any other transition or animation (including `::backdrop` and the
view-transition pseudo-elements). Script: the helpers that add a hidden state or
start a transition check the preference first and do nothing.

**What moves, and why** (each is a state change or a place change, none is
ornament):

| Where                              | Motion                                                                                                                                                    | Purpose                     |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `/schools` filter and sort changes | Results cross-fade (View Transition `bk-results`, 120 ms, `standard`); the rest of the page swaps at once                                                 | Preventing a jarring change |
| School card to school page         | Card picture and name morph into the page's picture and heading (names from the school id, 320 ms, `emphasised`)                                          | Spatial consistency         |
| Homepage and how-it-works headline | Words rise out of a line mask once (320 ms, `emphasised`, stagger of `fast`/3 per word)                                                                   | The one first-time moment   |
| School card and course card        | Card cue and arrow, only under `(hover: hover)` and on keyboard focus; the cue is decoration                                                              | Feedback                    |
| Section headings, tiles, cards     | Below-fold ones ease up 12px and fade in once (320 ms, `emphasised`), script-applied, never under reduced motion (D-0076)                                 | Pacing a long page          |
| Link cards (school, city tile)     | Lift 2px and the photo grows to 1.03 on hover or keyboard focus, `(hover: hover)` only; colour changes stay instant                                       | Feedback                    |
| Buttons                            | Press: `scale` 97%, 120 ms, `standard`; none under reduced motion                                                                                         | Feedback                    |
| Toast                              | In from 8px below (200 ms), out the same way (120 ms); stays 6 s, pauses on hover and focus; a repeat restarts and moves to the end, never stacks         | State indication            |
| Dialog                             | Fades and scales from 95% (200 ms), out at 120 ms; the backdrop fades in over 200 ms and out in the same 120 ms as the panel                              | Spatial consistency         |
| Sheet                              | Slides from the bottom on a phone, from the inline end from `sm` (so from the left in Arabic), 320 ms in, 200 ms out; the backdrop fades 200 ms both ways | Spatial consistency         |

**Never animated:** anything opened by the keyboard many times a day, a
control in the first viewport on load, a price or a count (no counter ticks up),
and an error.

**The View Transition helper** (`src/lib/view-transition.ts`) is feature
tested, skipped for reduced motion, and has three rules: it never blocks (the
page is held on the old picture for at most 0.2 s, 0.6 s for a card opening a school,
then the new one shows with or without the animation), it is interruptible (a second change skips the
first and removes its names), and it leaves nothing behind
(`view-transition-name` is set from script on the elements being morphed and
removed when the transition ends; it is never in a stylesheet or in
server-rendered markup, and a test checks both). Cross-document transitions
(`@view-transition { navigation: auto }`) are not used: Next's App Router
navigates in the same document, so they would only apply to a full page load.
While a transition runs the browser paints pictures of the page in place of the
page, so the page cannot be clicked (no CSS gives that back, `pointer-events`
included); that is why the filter cross-fade is the `fast` 120 ms and why a
script that clicks straight after a results change waits for the transition's
`bk-vt-*` class to leave the root (`transitionsDone` in `tests/e2e/helpers.ts`).

**Hidden state is applied by script.** `MaskedHeading` adds its
hidden class from an effect, and only when an `IntersectionObserver` exists to
bring the content back. Hiding in CSS and revealing in JS was tried first and
shipped a real bug: nine journey steps rendered as permanently blank space for
anyone whose bundle failed to load. `MaskedHeading` additionally does nothing
if the script arrives more than 0.4 s into the page: a headline someone has
already started reading is not hidden and replayed (with the script held back
900 ms it used to be readable for 1.1 s and then vanish). It splits by WORD only
(Arabic letters join), and not at all for Arabic that mixes in Latin letters or
digits, where each word becoming an atomic box would reverse a Latin run. The
inline-block word wrappers are in the server-rendered markup, so the heading is
the same size before, during and after.

**RTL.** Slide directions use the `--bk-flip` property (`calc(100% *
var(--bk-flip))`, `calc(var(--bk-flip) * -4px)`), set by the nearest `dir`
attribute. Tailwind's `rtl:` variant is not used for motion.

**Dialog and Sheet exit.** `close()` on a native `<dialog>` removes it at once,
so `useModalDialog` sets `data-closing` when `open` goes false, waits for the
element's own computed `transition-duration` (0 under reduced motion, so it
closes at once), then calls `close()`, releases the scroll lock and returns
focus. Opening again mid-exit cancels the exit. `onClosed` says when it is
really gone: a caller that needs the page to stop being inert (move focus,
raise a toast) waits for it. The hook waits only for the panel, so the backdrop
must not be slower than its panel on the way out: `.bk-overlay` fades it over
`base` (a Sheet's own exit), and a Dialog, whose exit is `fast`, also has
`.bk-overlay-fast`, which sets the backdrop's closing duration to `fast`
(`globals.css`; it is unlayered, so a `duration-*` utility could not do it). A
dialog that its caller unmounts to close
(`{asking && <Dialog open />}`) closes at once and has no exit.

**One primary action per screen.** On `/` the header's "Create account" is
outlined, because the hero's Search is the page's solid cobalt action
(`HeaderCta`). On a phone the display headline starts at 2.25rem, so the search
button is inside a 390x844 first viewport. In Arabic it starts at 2.4375rem
(`html[lang="ar"] .text-display`): the Arabic files are preloaded (`layout.tsx`),
so a normal load has no font swap, but when they arrive late the title, close to
a line break at some width for every size, breaks differently in the fallback
face and the search form moves a line. 2.4375rem puts that width at 414 to
422px on the machine measured, where a late font matters least; `homepage.spec.ts`
sweeps 320 to 440px every 2px for the normal load.

## Icons

A local set, no dependency: `Icon` (`src/components/ui/icon.tsx`) draws the
paths in `icon-paths.ts`, 27 of them, traced from Lucide (ISC licence, credited
in `THIRD_PARTY_NOTICES.md`): search, x, check, plus, minus, the four chevrons,
two arrows, external-link, heart, sliders-horizontal, map-pin, calendar, clock,
book-open, graduation-cap, bed-double, user, menu, languages, message-square,
info, alert-triangle and loader. 1.5px stroke on a 24 grid, `currentColor`, so
an icon inherits `text-ink`, `text-accent` or a band's colour in both themes.
Only the directional ones (`DIRECTIONAL`: chevrons and arrows) mirror in RTL,
through the `bk-mirror` class; everything else (a clock, a magnifier, a tick)
never mirrors. **No emoji as icons** (they render differently per platform and
are read aloud by their Unicode name). To add one, add its path to
`icon-paths.ts` and, if it points, to `DIRECTIONAL`, and show it on
`/dev/design-system`.

## Components

### The reference page

`/dev/design-system` renders every primitive below, in English or Arabic
(follow the header toggle), with a forced right-to-left block at the bottom
for checking mirroring on any page. It is where a primitive is looked at in a
real browser at 390 and 1440 px, and where `tests/e2e/design-system.spec.ts`
drives the dialog, sheet, tabs, menu and toast by keyboard. It returns 404
on every Vercel deployment (production and preview), is served locally and by
the e2e server, and is `noindex`. When
you add or change a primitive, add it there.

### `src/components/ui/` — primitives

Server components need no JavaScript. Client components are marked "client";
those with a native equivalent below are the ones the Android and iOS apps
should mirror in behaviour, not in code.

| Component                        | File                                           | Runs   | Native equivalent                                         |
| -------------------------------- | ---------------------------------------------- | ------ | --------------------------------------------------------- |
| `Button`, `buttonClassName`      | `button.tsx`                                   | server | `Button` / `FilledButton`, `OutlinedButton`, `TextButton` |
| `IconButton`                     | `icon-button.tsx`                              | server | `Button` with an icon label / `IconButton`                |
| `TextLink`                       | `text-link.tsx`                                | server | `Link` / `ClickableText`                                  |
| `Icon`                           | `icon.tsx`, `icon-paths.ts`                    | server | SF Symbols / Material Symbols (`Icon`)                    |
| `Input`, `Textarea`              | `input.tsx`, `textarea.tsx`                    | server | `TextField` / `OutlinedTextField`                         |
| `Select`                         | `select.tsx`                                   | server | `Picker` / `ExposedDropdownMenuBox`                       |
| `FormField`, `field.ts`          | `form-field.tsx`, `field.ts`                   | server | (structure; label, hint and error text of a field)        |
| `Checkbox`, `Radio`              | `checkbox.tsx`, `radio.tsx`                    | server | `Toggle` / `Checkbox`, `RadioButton`                      |
| `SegmentedControl`               | `segmented-control.tsx`                        | server | `Picker(.segmented)` / `SegmentedButton`                  |
| `FilterChip`, `RemovableChip`    | `filter-chip.tsx`                              | server | custom toggle / `FilterChip`, `InputChip`                 |
| `RangeInputs`                    | `range-inputs.tsx`                             | server | two `TextField`s (or `Slider`) / `RangeSlider`            |
| `Badge`                          | `badge.tsx`                                    | server | custom label / `Badge`                                    |
| `Card`                           | `card.tsx`                                     | server | grouped `VStack` / `OutlinedCard`                         |
| `Divider`                        | `divider.tsx`                                  | server | `Divider` / `HorizontalDivider`                           |
| `Heading`, `Eyebrow`             | `heading.tsx`                                  | server | `Text` with a title style / `Text(style = ...)`           |
| `Breadcrumbs`                    | `breadcrumbs.tsx`                              | server | `NavigationStack` back stack / top app bar back           |
| `Pagination`                     | `pagination.tsx`                               | server | paged list, load on scroll / `Paging 3`                   |
| `Stepper`                        | `stepper.tsx`                                  | server | custom step list / custom step list                       |
| `Skeleton`, `SkeletonText`       | `skeleton.tsx`                                 | server | `.redacted(reason: .placeholder)` / shimmer placeholder   |
| `EmptyState`, `ErrorState`       | `empty-state.tsx`, `error-state.tsx`           | server | `ContentUnavailableView` / empty-state layout             |
| `VisuallyHidden`                 | `visually-hidden.tsx`                          | server | `accessibilityLabel` / `contentDescription`               |
| `Dialog`                         | `dialog.tsx`                                   | client | `.alert` / `.sheet` / `AlertDialog`                       |
| `Sheet`                          | `sheet.tsx`                                    | client | `.sheet` / `ModalBottomSheet`                             |
| `Menu`, `MenuLink`, `MenuButton` | `menu.tsx`                                     | client | `Menu` / `DropdownMenu`                                   |
| `Tabs`                           | `tabs.tsx` (re-export), `tabs-client.tsx`      | client | `TabView` / `TabRow`                                      |
| `AnchorTabs`                     | `tabs.tsx` (server), `AnchorTabsSpy` is client | server | `ScrollViewReader` section jump / `ScrollableTabRow`      |
| `Accordion`                      | `accordion.tsx`                                | server | `DisclosureGroup` / expandable `ListItem`                 |
| `ToastProvider`, `useToast`      | `toast.tsx`                                    | client | custom banner / `Snackbar`                                |
| `StickyActionBar`                | `sticky-action-bar.tsx`                        | server | `.safeAreaInset(edge: .bottom)` / `BottomAppBar`          |
| `PriceTag`                       | `price-tag.tsx`                                | server | `Text` with `FormatStyle.currency` / `NumberFormat`       |
| `FactList`                       | `fact-list.tsx`                                | server | `LabeledContent` / two-column `Row`                       |
| `CityCard`                       | `city-card.tsx`                                | server | generated `Canvas` illustration / `Canvas`                |
| `Container`                      | `container.tsx`                                | server | (page gutter and max width)                               |

Rules that hold across them:

- **Dialog, Sheet, Menu and Toast** are behaviour, not just looks. Dialog and
  Sheet share `use-modal-dialog.ts` (a native `<dialog>` with `showModal()`,
  controlled `open`, Escape and backdrop close, focus returned to the opener,
  `overflow: hidden` on `<html>` while open). Menu is a `<details>` that works
  without JavaScript. Toast owns an always-mounted polite live region; the
  provider is mounted once in the site layout, so any client component can
  call `useToast`. The region lifts itself above a `StickyActionBar`
  (`[data-toast-region]` in `globals.css`); `raised` still forces it. A
  `danger` toast does not auto-dismiss. **Never toast while a modal Dialog or
  Sheet is open**: `showModal()` makes everything outside it inert, so the
  toast would be unclickable and unannounced. Close the overlay first. Dialog
  and Sheet also report a close that did not come through Escape (a
  `<form method="dialog">`, the browser's own rule) to `onClose`, and decide a
  backdrop click from pointer coordinates, not from the event target, so the
  padding and handle strip of a sheet are inside it.
- **StickyActionBar** sets `data-action-bar`, and `globals.css` pads the
  bottom of `<body>` (5rem plus the safe area) while one is on the page, so the
  footer and its compliance sentence can scroll clear of it. Pages need no
  `pb-24`. The room is only claimed where the bar shows.
- **Fixed UI and focus.** `html` has `scroll-padding-top: 7rem` (header plus the
  section strip) and `scroll-padding-bottom: 5.5rem` (the action bar), so Tab
  and Shift+Tab never leave a focused control under either (WCAG 2.2 2.4.11).
  A new sticky element taller than that raises the numbers in `globals.css`.
- **Links are underlined at rest** (`TextLink`, `Button variant="link"`):
  cobalt against body text is 2.7:1, so colour alone cannot mark a link.
- **RangeInputs** accepts Arabic-Indic and Persian digits. Read the submitted
  value with `parseWholeNumber` from `src/lib/numerals.ts`. `disabled`,
  `invalid` and `describedBy` are for a range that means nothing yet or is
  wrong; say why in text beside it. `decimal` allows one decimal point (a
  price); convert with the currency's exponent, never a float.
- **Button `loading`** sets `aria-busy` and `aria-disabled`, NOT the native
  `disabled`: a focused button that becomes disabled drops keyboard focus to
  the page body. The mouse cannot press it; a keyboard still can, so a caller
  that must not run twice guards its own handler while busy (Button is a server
  component and has none).
- **FilterChip `type="radio"`** is one of an exclusive group (one `name`):
  announced as a radio, arrow keys move it. The default checkbox is for chips
  that combine.
- **Sheet** rules its title off with a hairline, so content scrolled under the
  title does not read as part of it.
- **Menu** opens toward the edge with room: `menu-edge.ts` flips it only when
  the other edge fits better and re-measures on resize.
- **Tabs** are the WAI-ARIA tabs pattern with a roving tabindex. In RTL
  ArrowLeft moves to the next tab. **AnchorTabs** are links, not ARIA tabs.
- **Directional icons** (`chevron-left/right`, `arrow-left/right`) mirror in
  RTL; nothing else does. `Icon` does it with the `bk-mirror` class (an
  inherited `--bk-flip` set by the nearest `dir` attribute), not with `rtl:`:
  the `rtl:` variant also matches inside a `dir="ltr"` island of an Arabic
  page, and rewriting it with `:dir()` does not help because the build's
  browser targets make Lightning CSS turn `:dir()` into `:lang()`. `Pagination` keeps only the current page and
  "of N" below `sm`, because nine 44 px targets do not fit a phone row.
- **PriceTag** formats through `src/lib/format-money.ts` and always shows the
  currency's full precision (`£240.00`, `¥1,500`) so a column aligns. It never
  converts currency.
- **CityCard** is a generated, labelled illustration ("Illustration" on its
  face and in its `aria-label`) until real photographs exist. Its contour
  pattern is a pure function of `seed` (use the city slug); there is no
  `Math.random`, so server and client markup match. `variant="card"` is one
  element that is a 21:9 strip on a phone and a 4:3 tile from `md`, for a card
  in a list (so the drawing is in the page once).
- **Focus ring.** The global `:focus-visible` rule lives in `@layer base`, so a
  component may move the ring to a wrapper with `outline-none` (RangeInputs
  does), coloured `outline-focus`. Do not otherwise remove it. See "Ink bands
  and the focus ring" above for bands.

### Site chrome

- `SkipLink` — first focusable element in the layout, "Skip to content",
  targeting `#main`. Every page's `<main>` carries `id="main"` and
  `tabIndex={-1}` (a page with no `<main>` gets one), and `globals.css` draws no
  ring on `#main` itself.
- `SiteHeader` (data) and `SiteHeaderView` (markup) — server components. The
  header is sticky, 64px, translucent paper with a hairline. The blur is drawn
  by a separate child layer, never by the header: `backdrop-filter` makes the
  header the containing block of the phone menu's `position: fixed` panel and
  collapses it to 64px. Desktop (`lg`+): Destinations and Courses `Menu`s built
  from `DestinationsService` (so they only offer what the catalogue has), Find a
  school, Saved (heart and count), `LocaleToggle`, and an account `Menu` or
  Sign in and Create account. Below `lg`: brand, Saved heart and `MobileNav`.
  Saved appears only for student, parent and agent accounts (the ones the Save
  button is for) and counts distinct schools, as the comparison page does. An
  accent dot on the account trigger (and on the phone menu button) marks
  unread messages, with a spoken "New messages". "How it works" (`/how-it-works`, W7a) follows
  Find a school in the desktop nav, the phone menu and the footer's Discover
  column.
- `HeaderCta` — client only to read the path: the header's "Create account" is
  outlined on `/` (the hero's Search is the page's one solid action) and solid
  elsewhere. Still a server-rendered link from the first paint.
- `MobileNav` — client. A native `<details>` (works with JavaScript off) whose
  panel is fixed under the header and fills the screen, with 48px rows. Adds
  Escape, close on navigation, close on tabbing out, close on resize to
  desktop, and a scroll lock on `<html>`.
- `SiteFooter` — an ink band (`bg-band`): brand and tagline, Discover, Account
  and Language columns, then the compliance line and the copyright year. The
  links are static; the band switches the focus ring to `band-accent` itself.
- `NotFoundView` — the 404 page behind `src/app/not-found.tsx`; renders its own
  `<main id="main">`.
- `PageSkeleton`, `ResultsSkeleton` — designed loading states (heading bar and
  cards; filter column and six cards), **deliberately not wired to any
  `loading.tsx`**. A `loading.tsx` makes Next stream the page behind a Suspense
  boundary, and React ships the real content inside `<div hidden>` for a script
  to swap in. With JavaScript off the visitor is left on the skeleton for good
  (`tests/e2e/homepage.spec.ts` "without JavaScript" fails), and a `notFound()`
  thrown inside the boundary answers 200 instead of 404. Both are regressions
  this product does not accept. If a route needs a loading state, put a
  `<Suspense>` around the slow part only after settling how it degrades without
  JavaScript; `tests/e2e/shell.spec.ts` fails if a boundary appears on `/` or
  `/schools`.
- `ErrorNotice` — the error page (`error.tsx`, `global-error.tsx`); always
  shows English and Arabic together, because the layout may be what failed.
- `LocaleToggle` — a form POST to `/api/v1/preferences/locale`, so it works
  without JavaScript. Labelled in the language it switches to; `onBand` draws it
  for the footer.
- `site-copy.ts` — chrome strings, `Record<Locale, …>`.
- `SignOutButton` — a POST, deliberately not a link (signing out mutates
  state; a GET that mutates can be triggered by prefetch). Wears the `Menu`
  row look unless given a `className`.
- `src/app/icon.svg` — the favicon: a bridge arch on the band colour. An SVG
  file cannot read CSS tokens, so it holds the two `band` / `band-ink` hex
  values as literals; change them with the tokens.

### Feature components

`src/components/discovery/` — the school catalogue:
`SchoolCard`, `SchoolList`, `SchoolDetailHeader`, `CourseList`,
`AccommodationList`, `ComparisonTable`, `PriceList`, `MetaLine`,
`SaveSchoolButton`, `ChooseCourse`, `CourseApply`, `CourseDetailHeader`,
`QuoteSummary`, plus `catalog-labels.ts`
(exhaustive enum → label maps).

`/schools` (W4) is built from: `FilterPanel` (client: a sticky sidebar from
`lg`, a "Filters (n)" button opening a bottom `Sheet` below it, each holding a
`FilterForm`), `FilterForm` (client; a real `<form method="get">` that works
without JavaScript, with JavaScript it validates and navigates without a page
load), `ActiveFilters` (removable chips, each a link to the same search without
it), `ResultsHeader` (the true total, the range showing, `SortControl`),
`SchoolCard` (one link, the title, stretched over the card; the save heart is a
separate `z-10` island) and `SchoolList`. All copy is in `search-copy.ts`
(en and ar). The pure rules are in `search-filters.ts`: parse a URL, write a
URL, convert price boxes between MAJOR units (the form) and MINOR units (the
URL), validate, and build the chips. **A price (or a price sort) needs a
currency:** the boxes and the price sorts are disabled until one is chosen, and
every price the UI sends carries `priceUnit=per_week`. A plain form post sends
the boxes as `minPriceMajor` / `maxPriceMajor`; the page converts them and
redirects to the clean address.

A school's page (W5, `/schools/[slug]`) is built from: `SchoolDetailHeader`
(an ink band: breadcrumb, name, middot meta line, "Reported by the school:",
the save button, and under a hairline a `FactList` of the price lines and the
facts `schoolFacts` derives, the same helper the card uses), `AnchorTabs`
(sticky at `top-16`, one tab per section that has content), `SchoolSection`
(a real `<section>` named by its `h2`), `SchoolGallery` (client: 3:2 crops, real
alt, thumbnails that are links) or, with no photograph, a `CityCard`
`variant="banner"`, `OverviewContent`, `CourseList` of `CourseCard`s (grouped by
type above six), `AccommodationList` of `AccommodationCard`s, `AboutContent`,
`ChooseCourse` (a sticky column from `lg`: each course by name and its own
price, a link to its page; a client component only to mark `data-hydrated`) and
`SchoolActionBar` (the phone's bar, "Choose a course", to `#courses`). The
school page has no application form: a `CourseCard`'s secondary "View course"
link is the way on (one primary action per view), and the application starts on
the course page. Copy is in `school-copy.ts`;
the pure rules (sections, gallery fallback, grouping, bar price, safe website
URL) are in `school-sections.ts`. `FactList`, `PriceTag`, `MetaLine`,
`Breadcrumbs` and `SaveSchoolButton` take a `tone="band"` / `onBand` for use on
an ink band (`cn` does not resolve class conflicts, so a band colour cannot be
passed as a `className` override). Sections carry no `scroll-mt`: the page's
`scroll-padding-top` already clears the header and strip, and a margin would
stack with it. `AnchorTabsSpy` marks the last section whose top has passed the
line under the strip, and the last section at the bottom of the page; it keeps
the current tab inside a strip that scrolls sideways on a phone, and returns the
strip to its start when no tab is current (W10).

A course's page (W6, `/schools/[slug]/courses/[courseSlug]`) is built from:
`CourseDetailHeader` (an ink band: breadcrumb through country, city and school,
the course-type `Badge`, the h1, "at {school}" and a middot meta line, the
school's save button, "Reported by the school" accreditations, and a `FactList`
of price with its unit, lessons, length, level, ages and the enrolment fee; six
facts sit in two rows of three), the description, a short accommodation section
(the "paid to the school" note and a link to the school's list), the school's
other courses as `CourseCard`s, and `CourseApply`.

`CourseApply` (client) is the whole apply surface and holds one state for it:
the weeks (a text field that reads Arabic-Indic digits, plus `FilterChip` radio
presets of the common lengths inside the course's limits; a course whose
minimum equals its maximum shows the fixed length instead), an optional
accommodation `Select`, and "Applying for" (the same linked-students rule as
before, now `src/lib/linked-students.ts`). From `lg` it is a card beside the page
(`section#apply`, at its natural height: it is not sticky and not a scroll
container, because a card taller than the screen with its button at the bottom
hid that button inside an inner scroll at laptop heights, and the left column
is shorter than the card so a sticky card has no travel anyway); below, a
`StickyActionBar hideFrom="lg"` shows "{total} total · {n} weeks" and an
"Apply" button that opens a `Sheet` holding the same controls with the primary
action in its footer. Only one set of controls is drawn at a time (the sheet's
are mounted while it is open), and ids and the preset group's `name` carry a
per-instance prefix. Before scripts run, a signed-out visitor's bar button is a
real sign-in link and a signed-in visitor has no bar (its button would do
nothing). Signed out, the primary action is a link to `/login?next=` carrying
the course path, `weeks`, `accommodation` and `apply=1`, which reopens the sheet
below `lg` (and is then removed from the address). No price is ever sent: the
request carries the course, the weeks, and the optional accommodation and
student.

In the sheet the total is pinned in the footer above the button (`QuoteTotal`,
the one `aria-live="polite"` region there; the body's `QuoteSummary` is drawn
with `showTotal={false}`), so tapping a length visibly changes something on a
phone, where the body scrolls the total out of sight. Editing the weeks, the
accommodation or the student clears an old error; a 409 "price changed" swaps in
the course's fresh prices, so the quote on screen is the new one, and asks the
visitor to confirm again. A course that cannot be quoted (or whose total cannot
be recorded) shows "a quote is not available" instead of a figure or a weeks
error, and offers no application. A request for the sheet made at `lg` or wider
is spent, and a sheet that opened itself after signing in hands focus to the
bar's Apply button when it closes. Desktop without JavaScript: the card's Start
is disabled and the sign-in link keeps its drawn defaults (see TASKS).

`QuoteSummary` draws a `computeQuote` result: tuition (`price × weeks`, or the
whole-course price), the enrolment fee when there is one, and the total, in the
course's own currency through `formatMoney`, all `tabular-nums`. Only the total
sits in an `aria-live="polite"` region. Accommodation is a separate block
beneath, named "Accommodation, not in this quote", priced in its own currency
and unit and saying it is paid to the school; it is never added to the total and
is only drawn when one is chosen. With no valid weeks it says what to enter
instead of a figure. Error messages come from `applicationErrorMessage`, by code,
in the page's language (it never prints the server's English on an Arabic page,
and for a rejected duration in Arabic names the course's allowed weeks).

`src/components/family/FamilyLinks`, `agents/AgentLinks` and
`admin/ClaimDecision` are the dashboard's family and agency link rows and the
administrator's claim decision (a `Dialog` that names the school and the
claimant). `FamilyLinks` and `AgentLinks` share `links/consent-ui.tsx`.

`src/components/auth/` — `AuthForm` (shared shape for register/login; never
sees a session token, since the server sets an httpOnly cookie), `AuthShell`
(W7a: the form on a `Card` and, from `lg`, a quiet ink panel with three plain
facts, `bg-band`, form first in the DOM so it stacks above the panel on a
phone), `SchoolPicker`, `auth-validation.ts` (the server's checks, run first so
each error sits beside its field with `aria-invalid`, focus on the first;
`noValidate`, because browser bubbles are in the browser's language; the
server's own errors still show in the `role="alert"` panel, and a duplicate
email is also marked on the email field) and `auth-copy.ts`. Roles are radio
cards (a native radio inside a bordered label, `has-checked:` border).

`src/components/how-it-works/` (W7a) — `HowItWorksView` (ink hero, the stages,
what we do and do not do, parents and agents, `Faq`, `ClosingCta`) and
`how-it-works-copy.ts`. The stage words are `journey/journey-stage-copy.ts`,
the ONE source the homepage band also reads. The copy is checked against the
code it describes and `tests/unit/how-it-works-render.test.tsx` keeps the
compliance statements in and banned claims out, in both languages.

`src/components/links/consent-ui.tsx` (W7a) — `ConsentLinkRow` (a `Card` with a
status `Badge`), `ConsentNotice`, `ConsentError`, shared by `FamilyLinks` and
`AgentLinks`.

`/compare` (W7a): `ComparisonTable` draws one list of rows twice: from `lg` a
fixed-layout table (sticky first column at the inline-start edge, a `CityCard`
tile, name link and remove `IconButton` per school, scrolling inside its own box
when there are many), below `lg` one `Card` per school with the same rows as a
`FactList`. Neither scrolls the page sideways. Prices are one line per currency
and unit, never ranked; accreditations are the row label "reported by the
school". `RemoveSchoolButton` is the one client piece.

`src/components/application/` (W7b) — what the dashboard, the school's queue and
the application page share. `ApplicationCard` is one link around the whole card
(reference, title, subtitle, a `StatusBadge`, an `UnreadBadge`, and a quote line)
so the link's name carries the status and the unread phrase; the page chooses
the title (the school for an applicant, the applicant for a school) and the
status wording for its audience. `StatusBadge` takes its tone from
`APPLICATION_STATUS_TONE`, typed over the enum, and the words from
`APPLICATION_STATUS_LABEL`; the tone is only a second cue. `QuotedTotalLine`
(cards) and `QuoteBlock` (the application page) draw the STORED quote
(`quoted_total_minor` and `quoted_currency`) through `formatMoney`, never the
catalogue; the label says "for N weeks" whenever the application kept its
weeks, and claims no unit when it did not. `QuoteBlock` adds the ISO code and
what the figure covers. Copy is in `application-copy.ts`.

`src/components/dashboard/` (W7b) — `nextStepFor` (pure; `next-step.ts`) names
ONE thing to do next from the applications' statuses, the unread counts and the
account's pending link requests: accept an offer, answer a request for
documents, read a message, answer a link request, submit a draft, continue the
journey, and then the quiet states (waiting, a conditional offer, enrolled) and
the two fallbacks for nothing open (link a student first, for a parent or agent
with nobody linked; otherwise find a school). `NextStepCard` draws it: an
eyebrow, the title, one sentence, and the page's one primary button, which is a
link. `SavedSchools` is a summary: the count of distinct schools, a link to
compare from two, one row per saved entry with its place and every price line in
its own currency and unit. The dashboard page is a main column (next step,
applications, family, representation) and a saved-schools aside from `lg`.
Copy is in `dashboard-copy.ts`; the card's wording never says "submitted" (the
list below names that status) and never says what Bridge Knowledge will do for
the family.

`src/components/journey/` — the nine-stage application journey:
`JourneyTimeline` (orchestrator; every mutation replaces the whole
application from the server rather than patching local state — an optimistic
edit could drift from the audit trail in `application_status_events`) draws the
steps as a numbered rail (W7b): a marker and a hairline down the logical start
edge, one card per step, "01" to "09" on the cards. The current step (the
server's `currentStage` while that step is open, else the first in progress,
else the first not started: `currentJourneyStage` in `journey-progress.ts`)
carries the accent border and `aria-current="step"`; a finished step is a tick
on an ink marker and says "Complete" visually hidden; a blocked step has the
danger border and the word; a step still `in_progress` in the data but BEFORE
the current one (the application step after an offer) reads "Earlier step" with
an ink ring and dot (`railStates`), so "In progress" appears once. User-supplied
text (names, notes) wraps with `wrap-anywhere`: a name with no break point
must not widen a card or run under the quote block. A withdraw, reject or rescind asks in the W0
`Dialog`, mounted only while it is asking (so the question is not in the page
the rest of the time): focus lands on the safe choice ("No, keep it" / "لا،
خلّه"), and Escape, Close and No hand focus back to the button that opened it.
It stays open while the request runs and shows a refusal inside itself, since
an error drawn on the page would be behind the modal. `FlightBookingDemo` (a
deterministic, clearly-labelled simulated flight search — a Demo badge, the
warning, "Illustrative" beside every figure — see its file comment before
extending it), `journey-labels.ts` (stage copy, and `APPLICATION_STATUS_LABEL`
for both audiences).

`src/components/home/` — the homepage sections (W3), each a server component
taking `locale` except the guided finder. In page order: `Hero` (ink band, the
one `h1`, a static `ContourPattern` backdrop) holding `HeroSearch` (a GET form
on a light `data-surface` panel, works without JavaScript); `FinderSection`
around `GuidedFinder` (the one client component: four questions, one at a time,
ending in a `/schools` link built by the pure `buildFinderUrl` in
`finder-url.ts`); `CatalogueStrip` (counted, static, `tabular-nums`, omitted
when there are no schools); `HowItWorks` (the nine stages on an ink band);
`DestinationExplorer` (country tabs are links with `aria-current`, city tiles
are `CityCard`s, school rows show each school's own currency); `CourseTypeList`
(an editorial list, not a card grid); `WhySection`; `ClosingCta`. (The FAQ is not on the
homepage: it moved to `/how-it-works` in W7a, D-0030.) Copy
is in `home-copy.ts`, and the finder's in `finder-copy.ts` so the client bundle
does not carry the rest.

`src/components/ui/contour-pattern.tsx` — the topographic contours as a
decorative SVG (`ContourPattern`), shared by `CityCard` and the hero. Pure in
`(seed, variant)`, mirrors in RTL, for a dark surface only.

`src/components/journey/MessageThread` — the applicant ↔ school thread.
Times render on the client (the server cannot know the reader's time zone),
and applicants always see the payment-safety warning (D-0020). The viewer's own
messages sit on the end edge in `accent-subtle` and the other side's on the
start edge in `surface-sunken`; both carry only `ink` and `ink-muted` text (the
measured pairs), and the sender's name says who it is, so the tint is never the
only cue. The composer is the W0 `Textarea` with the delivery note as its hint,
and a polite `role="status"` line, always in the page, says "Message sent."

`src/components/visual/` — `MaskedHeading` only (the scroll reveal was removed, D-0043). The WebGL hero panel is gone (W3).

Still to build, when a real screen needs one: a data table.

**Photographs, when they exist.** A school's cover and gallery are drawn from
`school_images` and `schools.cover_image_url` as plain `<img>` elements in a
fixed-ratio box, and only from an address `safeAssetUrl` accepts (`http(s)` without
credentials, or a path on this site; never `data:`, `javascript:`, `//host`, or
an address with a control character or a space in it), in the card, the
gallery and the `og:image`. Until then a `CityCard` stands in.

## Accessibility — requirements, not aspirations

- **Focus is always visible.** `globals.css` sets a `:focus-visible` outline
  globally (`--bk-focus`, 3:1 on every surface and on bands). Never remove it.
- **Form control borders are 3:1** (`control-border`), and `color-scheme` is
  `light dark` so native controls follow the theme.
- Text contrast meets WCAG AA (4.5:1 body, 3:1 large text), enforced by
  `tests/unit/design-tokens-contrast.test.ts` in **both** colour schemes.
- Never use colour alone to carry meaning. An application status needs a
  label, not just a coloured dot (`StatusBadge` and the timeline's state labels
  carry the words alongside the tone for exactly this reason).
- Every form control has an associated label. A placeholder is not a label.
- Semantic HTML first. A `<div onClick>` is not a button; signing out is a
  real `<button>` posting to an API route, not a styled `<a>`.
- Heading levels descend in order.
- Interactive targets are at least 44×44px on touch.
- **Target size under a mouse (W9, D-0035).** WCAG 2.2 AA asks 24px; the system
  does better, in two tiers. A _dense_ control (`sm`: a filter chip, a segment of
  a segmented control, a link in a toolbar or a card footer) is 36px under a
  fine pointer and 44px under a coarse one. A _primary action_ is 44px under
  every pointer: Close in a Sheet and a Dialog, the course's week presets
  (`FilterChip size="md"`), the compare table's remove button, and the header's
  language switch, Sign in and Create account. A primary action takes the `md`
  size (`IconButton`, `Button`, `FilterChip`), never `sm`. `tests/e2e/
a11y-behaviour.spec.ts` measures them with a mouse.
- The page behind the phone menu is `inert` while the menu is open (set by
  script on the header's siblings, so the no-JavaScript `<details>` is
  unchanged); the toast region and Next's route announcer stay live.
- Toasts: the words are spoken from one visually hidden polite live region that
  holds text only; the toasts (Dismiss buttons included) are drawn apart from
  it and are not live. At most three `danger` toasts show together.
- Webfonts are `font-display: optional` (declared in `globals.css`, preloaded in
  `layout.tsx`): a late face is never swapped in, so nothing re-wraps; the
  metric-matched fallback is what a slow first visit is drawn in. Gated by
  `tests/e2e/layout-shift.spec.ts` under CPU and network throttling.
- Standalone links (not inside a sentence) are at least 24px tall with any
  pointer, 44px on touch where they are the way to do something.
- Windows high contrast: a solid button keeps a border (`forced-colors:border`),
  a chip is told apart by its border and a tick, a segment by a thicker border
  (the inset ring is a shadow, which forced colours remove), not by fill.
- `tests/e2e/a11y.spec.ts` runs axe (WCAG 2.2 A and AA plus best practice) on
  every page and open state, in both languages and both themes, and a page that
  introduces a violation fails it.

## Responsive behaviour

Mobile first. Tailwind defaults: `sm` 640, `md` 768, `lg` 1024, `xl` 1280.
Every shipped page is checked for horizontal overflow at 320/390/768/1440px
before merge — see the verification section of recent commits for the method
(a headless-browser scroll-width check, not a visual guess).

## RTL and Arabic

Arabic is a first-class requirement, not a translation pass.

- `<html lang dir>` is set from the visitor's `bk_locale` cookie in
  `src/app/layout.tsx` (D-0019); a page's own `<main lang dir>` is only used by
  a page that is not yet translated (none is today). Every shipped page has
  English and Arabic copy, in a typed `Record<Locale, ...>`.
- Use logical CSS properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`,
  `text-end`, `start-*`, `end-*`) rather than left/right, so layouts mirror
  correctly. A unit test scans the redesigned pages for physical ones, and a
  W10 search of `src/` found none.
- Directional icons mirror; nothing else does (see Icons). Movement uses
  `--bk-flip`, not the `rtl:` variant (see Motion).
- Numbers, dates and currency go through `Intl` and `arabicCount`: see
  `src/lib/format-money.ts`, `src/lib/locale.ts`, `src/lib/arabic-count.ts`.
  Number fields accept Arabic-Indic digits (`src/lib/numerals.ts`).
- Text a school or a user wrote is isolated in `<bdi>`, so a full stop or a
  Latin name does not jump to the wrong end of an Arabic line.
- **Never give a card a fixed height.** The same sentence commonly runs wider
  in Arabic than in English; a height tuned to English truncates or overflows
  in RTL.
- Arabic pages scale the root to 106.25% (Plex Sans Arabic sets smaller), and
  the Arabic display headline has its own step (see "One primary action per
  screen").
- No string here has been read by a native speaker yet; the list is in
  `docs/TASKS.md` ("W10: final QA").

## Money

Integer minor units + ISO 4217 code, always. Format through
`formatMoney()` / `Intl.NumberFormat`, never `amountMinor / 100` — several of
this product's core currencies (KWD, BHD, OMR) use 1000 minor units, not 100.
Prices get `tabular-nums` everywhere they render in a list, so a column of
prices lines up. Never compare, sum or sort an amount across currencies — see
D-0014.

## Cursors, selection and form chrome (D-0055)

- **Cursors are one rule**, in `globals.css` (`@layer base`, inside `:where()`).
  Do not add `cursor-pointer` or `disabled:cursor-not-allowed` to a component: a
  unit test fails. Pointer: an enabled `button`, `[role=button]`, `[role=tab]`,
  `summary`, `select`, `a[href]`, `label[for]`, checkbox, radio, and a label that
  wraps a checkbox or radio. `not-allowed`: `:disabled` and `[aria-disabled=true]`.
  `progress`: `[aria-busy=true]`. A control that does something else on a wrapper
  (the range field's box) says so with its own `cursor-text`.
- **A loading Button is not `pointer-events: none`.** `BusyGuard` (root layout)
  swallows the click. Anything new that shows busy sets `aria-busy="true"` and
  gets the cursor and the ignored click for free.
- **A card whose title is the stretched link** keeps its facts selectable: put
  `CARD_TEXT_CLASS` (`src/components/ui/card.tsx`) on the text a person may want
  to copy (a price, a city, a reference). It raises the words above the link and
  sizes them to themselves; the rest of the card still opens it. A button on a
  card needs `relative z-10`.
- **Selection** is `--bk-sel` on `--bk-sel-ink` (tokens `selection`,
  `selection-ink`; AA in both modes). On an ink band it is band text on
  `band-accent`; a `data-surface` inside a band resets it. **Caret** is the
  accent. **Autofill** is held on `--bk-surface` and `--bk-ink`. **Tap
  highlight** is the `tap-highlight` token (the accent at 18%).
- **A disabled field** dims to 60% and takes the sunken fill (`FIELD_BASE_CLASS`).

## Interaction patterns

- Transitions are short (120–320ms) and apply to opacity, colour and
  transform only.
- Respect `prefers-reduced-motion` — see Motion above.
- Every destructive or state-changing action is a real mutation with a
  server response checked before the UI reflects success; nothing is
  optimistic on an application's status.
- Forms show errors next to the action (a `role="alert"` panel above the
  submit control), not only in a page-level summary.
- Long operations show progress (`pending` / `disabled` button states
  throughout `AuthForm`, `JourneyTimeline`, `CourseApply`).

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
