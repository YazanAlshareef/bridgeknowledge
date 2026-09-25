# Figma MCP integration rules

Last reviewed: 2026-09-25

Rules for a Claude Code session using the Figma MCP server (`mcp__Figma__*`)
to pull a design into this codebase, or push this codebase's design system
into Figma. Read this before the first `use_figma` / `get_design_context`
call in a session that touches this repo. `docs/DESIGN_SYSTEM.md` is the
narrative version of the same facts; this file is the structured index a
tool integration reads from.

---

## 1. Token definitions

**Location:** `src/app/globals.css`, and nowhere else.

**Structure:** two layers.

1. **Source values** — `--bk-*` custom properties under `:root`, redefined
   under `@media (prefers-color-scheme: dark) { :root { ... } }`. These are
   the actual colours/dimensions.
2. **Tailwind exposure** — a `@theme inline { }` block maps each `--bk-*`
   property to a `--color-*` / `--radius-*` / `--font-*` Tailwind theme key,
   which is what generates the utility classes (`bg-primary`, `rounded-token`,
   etc.).

```css
:root {
  --bk-primary: #0c5f57;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bk-primary: #3ecfbd; /* NOT an algorithmic inversion — chosen */
  }
}
@theme inline {
  --color-primary: var(--bk-primary); /* generates bg-primary, text-primary */
}
```

**No token transformation pipeline exists.** There is no Style Dictionary, no
build-time token generator, no `tokens.json` exported from Figma and consumed
by a script. A token arriving from Figma is translated **by hand** into this
two-layer CSS structure. Do not introduce a codegen pipeline without a
decision record (`docs/DECISIONS.md`) — the project has deliberately kept
this simple while the identity is still moving (D-0016).

**Every colour token must have both a light and dark value, chosen
deliberately.** A token that inherits its light value in dark mode fails a
structural test (`tests/unit/design-tokens-contrast.test.ts`) — this is not
a style preference, it is how a real accessibility bug shipped once
(D-0016 §"Consequences").

**When importing a palette from Figma:**

1. Map each Figma colour to an existing `--bk-*` name if it plays the same
   semantic role (primary, surface, danger, …). Do not invent a second
   "brand blue" token sitting beside `--bk-primary`.
2. If it's genuinely new, add `--bk-<name>` under `:root`, a **deliberately
   chosen** dark-mode value under the media query, and expose it via
   `@theme inline`.
3. Add every new foreground/background pairing the design actually uses to
   the `PAIRS` array in `tests/unit/design-tokens-contrast.test.ts`. Run
   `pnpm test tests/unit/design-tokens-contrast.test.ts` and fix anything
   under 4.5:1 (or 3:1 for large text) before shipping it.
4. Record the change in `docs/DECISIONS.md` as a new entry (never edit
   D-0016 in place) if it's a direction change rather than an addition.

**Spacing/radius:** `--bk-space-1` … `--bk-space-12` (0.25rem steps up to
1rem, then 1.5/2/3rem), `--bk-radius` / `--bk-radius-lg`. A Figma spacing
value that doesn't land on one of these steps should be rounded to the
nearest one, not imported as a one-off arbitrary value.

---

## 2. Component library

**Location:** `src/components/`, organised by feature area, each with a
barrel `index.ts` re-exporting its public surface:

```
src/components/
  ui/            cross-cutting primitives (Button, Container, SiteHeader)
  discovery/     the school catalogue (SchoolCard, SchoolFilterBar, ...)
  auth/          AuthForm
  journey/       JourneyTimeline, FlightBookingDemo
  visual/        Reveal, HeroVisual (WebGL hero)
```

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
- **No animation library.** Motion is CSS transitions plus a tiny hand-rolled
  `IntersectionObserver` wrapper (`Reveal`). If a Figma prototype specifies
  motion beyond what CSS transitions can express reasonably, that is a
  decision to evaluate (framer-motion, GSAP, …), not an assumption — record
  the trade-off (bundle cost vs. expressiveness) if one gets added.
- **No 3D/canvas library.** The one WebGL surface (`hero-canvas.tsx`) is
  hand-written GLSL, deliberately not three.js — see its file comment for
  the bundle-size reasoning. Do not add three.js for a second decorative
  panel without re-deriving that trade-off for the new case.

---

## 4. Asset management

- **Location:** `public/`, served at the site root. Currently just
  `public/seed/*.svg` — four placeholder illustrations used by the
  development seed data.
- **No CDN, no remote image host, no `next/image` remote-pattern
  allowlist configured.** Every asset ships in the repo. A Figma export
  should land as a file in `public/`, referenced by its root-relative path
  (`/seed/placeholder-campus.svg`), not fetched from `figma.com` or any
  other remote origin at runtime — D-0001 forbids a build/runtime network
  dependency for assets exactly as it does for fonts.
- **No image optimisation pipeline beyond Next's default `<Image>`
  handling**, and most images in this codebase currently use a plain
  `<img>` with an eslint-disable comment (see `SchoolCard.tsx`,
  `SchoolDetailHeader.tsx`) rather than `next/image`, because the
  aspect-ratio-wrapper technique those components use predates adopting
  `next/image` — check the file's own comment before copying the pattern
  forward; a genuinely new image use should default to `next/image`.
- **Every placeholder asset says it's a placeholder, inside the artwork
  itself** (`"PLACEHOLDER — not a real photograph"`), because a screenshot
  or an exported demo that escapes this repo must never be mistaken for a
  photograph of a real business. Any asset exported from Figma that stands
  in for something this product doesn't actually have yet (a real school
  campus, a real person) needs the same treatment — see `docs/SECURITY.md`
  and the seed script's own header comment for the exact rule.

---

## 5. Icon system

**No icon library or icon component exists yet.** This is a real gap, not an
oversight to route around silently — flag it in any handoff.

What exists today: two directional glyphs as plain Unicode text (`←`/`→`),
mirrored in RTL with the Tailwind utility `rtl:rotate-180`. No SVG icon
components, no `lucide-react` / `heroicons` / similar dependency installed.

**When a Figma design specifies icons**, and a real icon system is needed:

1. Prefer inline SVG (a small `<Icon* />` component per icon, or one
   component taking a `name` prop over a curated local set) over adding an
   icon-font or a large icon package as a dependency — consistent with this
   project's general bias against dependencies for things a few components
   can do directly (see the WebGL and motion decisions above).
2. Size off the type scale (`h-4 w-4`, `h-5 w-5`, matching adjacent text),
   colour with `currentColor` so an icon inherits `text-ink` /
   `text-primary` / `text-danger` rather than a baked-in fill — this is what
   lets one icon set work in both colour schemes with zero per-icon dark
   variants.
3. **No emoji as icons** — the `bridge-design` skill names this explicitly
   as the clearest "generated interface" tell, and emoji render
   inconsistently across platforms and get read aloud by their Unicode name
   to a screen reader.
4. Directional icons (arrows, chevrons, back buttons) mirror in RTL;
   non-directional ones (clock, magnifier, checkmark) never do. Get this
   wrong in either direction and it is the single most common way a layout
   that looked fine in an LTR review breaks for the Arabic half of the
   audience.
5. Naming convention once a set exists: match the Figma layer name's
   semantic intent (`icon-calendar`, not `icon-1`), kebab-case, exported
   from a single `src/components/ui/icons.ts` (or an `icons/` folder if the
   set grows past a handful) so every icon has one canonical import path.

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
  definitions, the `@theme inline` mapping, `body` base styles, the
  `:focus-visible` rule (never remove it), and the reduced-motion-gated
  `.bk-reveal` rules. No other global stylesheet exists or should be added.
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
    schools/, applications/, dashboard/, login/, register/   page routes
    globals.css          the ENTIRE design token system
  components/            see §2
  lib/                    client-safe utilities (format-money, locale, cn,
                          current-actor — the one place next/headers meets
                          the server-only auth service)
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
