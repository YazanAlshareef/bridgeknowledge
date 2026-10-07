# Figma MCP integration rules

Last reviewed: 2026-10-07 (W10)

Rules for a Claude Code session using the Figma MCP server (`mcp__Figma__*`)
to pull a design into this codebase, or push this codebase's design system
into Figma. Read this before the first `use_figma` / `get_design_context`
call in a session that touches this repo. `docs/DESIGN_SYSTEM.md` is the
narrative version of the same facts; this file is the structured index a
tool integration reads from.

---

## 1. Token definitions

**Location:** `src/design/tokens.ts` is the typed source and
`src/app/globals.css` mirrors it; a unit test
(`tests/unit/design-tokens-sync.test.ts`) fails if they differ. A token is added
in both. Nothing else defines one.

**Structure:** two layers in the CSS.

1. **Source values** — `--bk-*` custom properties under `:root`, redefined
   under `@media (prefers-color-scheme: dark) { :root { ... } }`. These are
   the actual colours/dimensions.
2. **Tailwind exposure** — a `@theme inline { }` block maps each `--bk-*`
   property to a `--color-*` / `--radius-*` / `--font-*` Tailwind theme key,
   which is what generates the utility classes (`bg-accent`, `rounded-card`,
   etc.).

```css
:root {
  --bk-accent: #2743e3;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bk-accent: #8fa0ff; /* NOT an algorithmic inversion — chosen */
  }
}
@theme inline {
  --color-accent: var(--bk-accent); /* generates bg-accent, text-accent */
}
```

**No token transformation pipeline exists.** There is no Style Dictionary, no
build-time token generator, no `tokens.json` exported from Figma and consumed
by a script. A token arriving from Figma is translated **by hand** into this
two-layer CSS structure. Do not introduce a codegen pipeline without a
decision record (`docs/DECISIONS.md`) — the project has deliberately kept
this simple (D-0030 chose the current identity; `tokens.ts` has no imports so
it can later be exported to Swift and Kotlin).

**Every colour token must have both a light and dark value, chosen
deliberately.** A token that inherits its light value in dark mode fails a
structural test (`tests/unit/design-tokens-contrast.test.ts`) — this is not
a style preference, it is how a real accessibility bug shipped once
(D-0016 §"Consequences").

**When importing a palette from Figma:**

1. Map each Figma colour to an existing `--bk-*` name if it plays the same
   semantic role (accent, surface, danger, …). Do not invent a second
   "brand blue" token sitting beside `--bk-accent`.
2. If it's genuinely new, add `--bk-<name>` under `:root`, a **deliberately
   chosen** dark-mode value under the media query, and expose it via
   `@theme inline`.
3. Add every new foreground/background pairing the design actually uses to
   the `PAIRS` array in `tests/unit/design-tokens-contrast.test.ts`. Run
   `pnpm test tests/unit/design-tokens-contrast.test.ts` and fix anything
   under 4.5:1 (or 3:1 for large text) before shipping it.
4. Record the change in `docs/DECISIONS.md` as a new entry (never edit
   D-0016 in place) if it's a direction change rather than an addition.

**Spacing/radius/shadow:** spacing follows Tailwind's scale (0.25rem steps;
seven `--bk-space-N` steps, 1, 2, 3, 4, 6, 8 and 12, mirror it). Radius is `--bk-radius-control`
(10px), `--bk-radius-card` (16px), `--bk-radius-panel` (24px) and `rounded-full`
for pills, as the utilities `rounded-control`, `rounded-card`, `rounded-panel`.
Only two shadows exist, `shadow-overlay` and `shadow-sheet`, for things that
float. A Figma value that doesn't land on one of these should be rounded to the
nearest one, not imported as a one-off arbitrary value. Never write
`rounded-[--radius-card]` (Tailwind v4 compiles it to invalid CSS).

---

## 2. Component library

**Location:** `src/components/`, organised by feature area. Only `discovery/`
has a barrel `index.ts`; elsewhere import from the file.

```
src/components/
  ui/            primitives and site chrome (Button, Input, Sheet, Dialog, Menu,
                 Toast, Icon, CityCard, SiteHeader, SiteFooter, ...)
  home/          the homepage sections and the guided finder
  discovery/     the catalogue: school and course pages, filters, quote, compare
  how-it-works/  the how-it-works page
  auth/          AuthForm, AuthShell
  application/   the application card, status badge and quote block
  dashboard/     the next-step card and saved schools
  journey/       the nine-stage rail, message thread, FlightBookingDemo
  family/, agents/, links/, admin/   the dashboard's link rows and the claim decision
  visual/        Reveal, MaskedHeading
```

The inventory, with each primitive's native equivalent, is in
`docs/DESIGN_SYSTEM.md`, and every primitive is shown at `/dev/design-system`.

**Architecture:** plain React function components, no class components, no
component-generation framework. Named exports (`export function Button()`),
not default exports — greppable, and consistent with everything else in the
codebase. Props are typed with an exported `interface` named `<Component>Props`.

```tsx
export interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
  variant?: "primary" | "secondary";
}
export function Button({ variant = "primary", ...rest }: ButtonProps) { ... }
```

**No documentation/Storybook tool is installed.** Component documentation is
the JSDoc comment above the component (this codebase writes unusually full
ones — read a few in `src/components/discovery/` for the house voice before
adding more) plus its render test in `tests/unit/`. If Storybook or a
similar tool is ever added, that is a `docs/DECISIONS.md` entry, not a quiet
addition — check before installing one.

**Server vs. client:** presentational, data-driven components are Server
Components by default (no `"use client"`); anything with local state, an
event handler, or a browser API gets `"use client"` at the top of the file.
`SiteHeader` is a Server Component that awaits `currentActor()`; `AuthForm`,
`JourneyTimeline`, `SaveSchoolButton` are client components that call the API
routes under `/api/v1/`.

**Where a Figma component lands:** match it to the existing folder by what
data it's driven by, not by visual similarity to an existing component. A
new card that shows a _different_ kind of record is a new component, not a
copy-pasted `SchoolCard` — see the "no cookie-cutter card grid" rule in
§6 of the `bridge-design` skill: things that differ should look different.

---

## 3. Frameworks & libraries

- **UI framework:** React 19.2, Next.js 16.3 **App Router** (not Pages
  Router). Server Components are the default rendering mode.
- **Styling:** Tailwind CSS **v4** (not v3 — the syntax differs; see the
  radius trap in `docs/DESIGN_SYSTEM.md`), via `@tailwindcss/postcss`. No
  CSS-in-JS, no CSS Modules, no styled-components. Utility classes plus the
  token layer above.
- **Build system:** Next.js's own bundler (Turbopack in this version), no
  separate Webpack/Vite config for the app itself. `vitest` for unit tests
  (config at repo root, aliasing `@/*` to `src/*`), Playwright for e2e.
- **Language:** TypeScript, strict mode, throughout — including build
  scripts and tests.
- **No animation library.** Motion is CSS on three duration tokens and two
  easings, plus two small hand-rolled script helpers (`Reveal`/`MaskedHeading`
  with an `IntersectionObserver`, and `view-transition.ts`). The rules, and why a
  prototype's motion may be refused, are D-0034 and the Motion section of
  `docs/DESIGN_SYSTEM.md`; `tests/unit/motion-tokens.test.ts` enforces them. If
  a Figma prototype needs more, that is a decision to record, not an assumption.
- **No 3D/canvas library.** The homepage hero's WebGL panel was removed in
  W3 and replaced by a static SVG contour drawing (`ContourPattern`). Do not
  add three.js or a canvas for a decorative panel without recording the
  bundle-size trade-off as a decision.

---

## 4. Asset management

- **Location:** `public/`, served at the site root. It holds only four
  development placeholder SVGs (`public/seed/*.svg`) that no page loads any more
  (the seed has no images, migration 0008). The favicon and the apple icon are
  `src/app/icon.svg`, `favicon.ico` and `apple-icon.png`.
- **No CDN, no remote image host, no `next/image` remote-pattern
  allowlist configured.** Every asset ships in the repo. A Figma export
  should land as a file in `public/`, referenced by its root-relative path, not
  fetched from `figma.com` or any other remote origin at runtime — D-0001 forbids a build/runtime network
  dependency for assets exactly as it does for fonts.
- **School photographs are plain `<img>` elements** (`SchoolCard`,
  `SchoolGallery`), in a fixed-ratio box, because they are third-party URLs on
  hosts not known ahead of time; read the component's own comment before copying
  the pattern. Their addresses go through `safeAssetUrl` first (`http(s)` without
  credentials, or a local path, and no control characters). A school with no photograph shows a generated `CityCard`.
  A genuinely new image use should default to `next/image`.
- **Every stand-in says it is one, inside the artwork itself** (the city card
  carries the word "Illustration"), because a screenshot
  or an exported demo that escapes this repo must never be mistaken for a
  photograph of a real business. Any asset exported from Figma that stands
  in for something this product doesn't actually have yet (a real school
  campus, a real person) needs the same treatment — see `docs/SECURITY.md`
  and the seed script's own header comment for the exact rule.

---

## 5. Icon system

**A local icon set exists** and is the only one: `Icon`
(`src/components/ui/icon.tsx`) with 27 paths in `icon-paths.ts`, traced from
Lucide (ISC, credited in `THIRD_PARTY_NOTICES.md`), 1.5px stroke on a 24 grid,
`currentColor`. No icon dependency, and no emoji as icons (the `bridge-design`
skill names this as the clearest "generated interface" tell).

**When a Figma design specifies an icon the set does not have:**

1. Add its path to `icon-paths.ts` (a kebab-case name that says what it is, not
   `icon-1`); do not install an icon package or an icon font.
2. Colour with `currentColor` so it inherits `text-ink` / `text-accent` / a
   band's colour in both themes.
3. If it points (arrow, chevron), add it to `DIRECTIONAL` so it mirrors in RTL;
   a clock, magnifier or tick never mirrors. Getting this wrong in either
   direction is the commonest way a layout that looked right in LTR breaks for
   the Arabic half of the audience.
4. Show it on `/dev/design-system`.

---

## 6. Styling approach

- **Methodology:** Tailwind utility classes directly in JSX
  `className` strings. No CSS Modules, no styled-components/Emotion, no
  BEM. A small `cn()` helper (`src/lib/cn.ts`) joins class names and
  drops falsy values — a few lines with no dependency, not a
  `clsx`/`tailwind-merge` wrapper, so it does not deduplicate or merge
  conflicting Tailwind classes. Keep conditional `className` composition
  simple enough that this is not needed.
- **Global styles:** exactly one file, `src/app/globals.css` — the token
  definitions, the `@theme inline` mapping, the font faces, `body` base styles,
  the `:focus-visible` rule (never remove it), and the reduced-motion-gated
  motion rules. No other global stylesheet exists or should be added.
- **Responsive design:** mobile-first, Tailwind's default breakpoints
  (`sm` 640 / `md` 768 / `lg` 1024 / `xl` 1280), no custom breakpoints
  configured. Every shipped page is checked for horizontal scroll at
  320/390/768/1440px before merge (a headless-browser
  `document.documentElement.scrollWidth` check — see recent commit messages
  for the exact method) — do this for anything imported from a Figma frame,
  since a fixed-width Figma frame is the single most common source of a
  responsive regression.
- **Dark mode:** `prefers-color-scheme`, not a class-based toggle — there is
  no light/dark switch in the UI, and no `data-theme` attribute mechanism.
  A Figma file with separate light/dark frames maps directly to the two
  halves of `globals.css`'s token definitions; there is nothing else to wire
  up.
- **Logical properties over physical ones** for anything horizontal
  (`ms-*`/`me-*` not `ml-*`/`mr-*`, `text-start`/`text-end` not
  `text-left`/`text-right`) — see §RTL in `docs/DESIGN_SYSTEM.md`. A Figma
  frame is implicitly LTR; when translating its spacing into Tailwind
  classes, use the logical form even though the frame itself doesn't show
  what happens in RTL.

---

## 7. Project structure

```
src/
  app/                  Next.js App Router — pages, layouts, API routes
    api/v1/             REST endpoints (thin adapters over src/server/services)
    page routes: /, schools/, compare/, how-it-works/, dashboard/, school/,
                 applications/, login/, register/, admin/claims/, dev/design-system/
    globals.css          the CSS side of the design token system
  components/            see §2
  design/tokens.ts        the typed token source (no imports)
  lib/                    utilities (format-money, locale, numerals, cn,
                          view-transition, current-actor — the one place
                          next/headers meets the server-only auth service)
  server/                 business logic. MAY NOT import "next" or "react"
                          (ESLint-enforced) — this is what lets the same
                          services back a web route, a job, or a future
                          mobile API
    auth/                 Actor model, session/password primitives
    db/schema/             Drizzle table definitions
    domain/                 pure domain logic (enums, state machines)
    services/               one class per bounded capability, Actor-first
    http/                    the ONLY place that maps AppError -> status code
docs/                     architecture, decisions, design system (this tree)
tests/
  unit/                   no database required
  integration/            requires Postgres
  e2e/                    Playwright, drives the production build
```

**Feature organisation:** by bounded capability (`school-search`,
`destinations`, `auth`, `application`, `shortlist`), each with a
`*.service.ts` and, where the shape is shared with the UI, a `*.types.ts` the
service re-exports from — never two independent copies of the same response
shape (this broke once: the search service and a UI component each defined
`SchoolSearchResult` slightly differently, typechecked fine on both sides,
and every price rendered blank in production).

**A capability only reachable by rendering a page is unfinished** — the
project's own standing rule (`CLAUDE.md` review checklist, item 7: "Could an
Android app call this?"). A Figma flow that implies new data or a new
mutation needs a real `/api/v1/...` route backed by a service method, not
just a page that queries the database directly from a Server Component.
