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
<div className="bg-surface-muted text-ink-muted border-border-subtle">

// No
<div className="bg-[#f6f7f9] text-[#5a6472]">
<div style={{ backgroundColor: "#f6f7f9" }}>
```

The reason is not tidiness. The visual identity is genuinely undecided — the
teal primary is a placeholder chosen to be inoffensive. When the real identity
lands it has to be a one-file change. Every hard-coded colour is a place that
silently keeps the old brand, and you will not find it by looking at a
screenshot.

The current utilities: `bg-surface`, `bg-surface-muted`, `bg-surface-raised`,
`border-border-subtle`, `text-ink`, `text-ink-muted`, `text-ink-inverted`,
`bg-primary` / `text-primary`, `bg-primary-hover`, `bg-primary-subtle`,
`text-success`, `text-warning`, `text-danger`, `rounded-token`,
`rounded-token-lg`.

**If you need a value that does not exist, add a token — do not inline one.**
Add the `--bk-*` property under `:root`, give it a real dark-theme value under
`prefers-color-scheme: dark`, and expose it in `@theme inline`. Deriving the
dark value by inverting the light one produces muddy greys; pick it.

Spacing lives on `--bk-space-1` through `--bk-space-12`. Stay on those steps
rather than inventing intermediate values, so rhythm survives a redesign.

## 2. The Tailwind v4 radius trap

This one has already bitten this repo once, and nothing in the toolchain
catches it.

The Tailwind v3 shorthand `rounded-[--radius-token]` **compiles silently to
invalid CSS** in v4. You get `border-radius: --radius-token`, no error, no
rounded corners. `pnpm lint`, `pnpm typecheck` and `pnpm build` all pass.

Use the theme namespace instead. A token named `--radius-token` under
`@theme inline` generates the utility `rounded-token`:

```tsx
// Yes
<div className="rounded-token-lg">

// No — compiles to `border-radius: --bk-radius-lg`, which is invalid
<div className="rounded-[--bk-radius-lg]">

// Valid CSS, but still wrong here: it bypasses the theme namespace and
// couples the component to the raw --bk-* property name
<div className="rounded-[var(--bk-radius-lg)]">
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
bolted on later. `<html dir>` is currently hard-coded to `ltr` and will become
dynamic. Writing components correctly now costs nothing; retrofitting costs
weeks.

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
  static card means nothing. Use `border-border-subtle` and
  `bg-surface-raised` to separate surfaces.
- **No emoji as icons.** 🎓 📚 ✈️ ✅ render differently on every platform, are
  read aloud by screen readers as their Unicode names, and are usually a
  stand-in for not having chosen an icon set. Use SVG icons, or text.
  (Emoji as _content_ — inside a message a user actually typed — is fine.)
- **No filler marketing sections.** Do not add a features strip, a stats band,
  a "why choose us" row or an FAQ accordion that nobody asked for. Build the
  screen that was requested.
- **No invented numbers for visual balance.** "10,000+ students" to fill a
  space is a lie with a number in it. See §5.

### On the font stack

`globals.css` deliberately uses a system font stack. This is the one item on
the usual slop list that is **a considered decision here, not a default** — it
is documented in `docs/DESIGN_SYSTEM.md` for two reasons: the build must not
depend on a network fetch, and the stack must carry Arabic faces
(`"Noto Sans Arabic"`, `"Geeza Pro"`) for the GCC audience.

So the rule is not "add a webfont". The rule is:

- Do not swap in a generic webfont (Inter, Poppins, Montserrat) to make
  something look designed. That is the slop version of typography.
- Do not add a Google Fonts `<link>` or `next/font` network fetch.
- When a brand typeface is eventually chosen it must be **self-hosted** and
  must have **real Arabic coverage**. A Latin-only display face will look
  broken in half the product.
- Until then, get typographic quality from scale, weight, measure and rhythm
  rather than from a font swap. A system stack set well beats Poppins set
  badly.

Treat this as a deliberate placeholder with a stated replacement bar, and
change it through `docs/DECISIONS.md`, not in passing.

## 7. Visual direction — TODO

> **This section is intentionally empty. Do not fill it in.**
>
> The human developer is sourcing design references and will write this
> section. Until it exists, there is no agreed aesthetic direction for Bridge
> Knowledge beyond the neutral token scaffold and the constraints above.
>
> If you are building a screen now: stay neutral, stay on tokens, and solve the
> information problem. Do not invent a look, do not pick a "vibe", and do not
> propose a palette as though it were settled. Proposing token _values_ in a
> pull request is welcome; declaring a direction is not.
>
> When this section is written, it takes precedence over any aesthetic
> assumption elsewhere in this skill.

## 8. Before you call a UI change done

1. No hex values, no `rgb()`, no arbitrary colour utilities in the component.
2. Any new token exists under `:root`, has a chosen dark value, and is exposed
   in `@theme inline`.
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
