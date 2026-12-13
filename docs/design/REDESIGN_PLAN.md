# Redesign plan: from "generated teal" to photo-led and calm

Status: proposal. Plan only; no source changed. Not a decision record. Anything marked **needs D-record** must be
written up as a new D-number before code lands.

## (a) The problem, in plain words

The owner says the site is green, looks AI-made, and feels flat. The audit agrees, and one fact matters: **the green is
palette A "Majlis", which the owner chose on 1 Nov** (`V2_DIRECTION.md`). So the complaint is less "wrong colour" than
"too much of one colour, laid on as gradients, with almost no real imagery." The fix is mostly less green surface and
more photography, not a hunt for a new hue. A palette swap is still on the table (section b) but is pending sign-off.

What makes it read as generated:

1. **Teal gradient bands.** `--bk-grad-hero` (`globals.css` ~1032-1075, `#0a2e2c` to `#0d514c`, 135deg) is the fill of the
   home hero, `SchoolDetailHeader` and `CourseDetailHeader` (`bg-band bg-grad-hero`). Three tile gradients
   (`--bk-grad-tile-1..3`) colour `CityCard` when no photo exists. A diagonal dark-green gradient is the default look of
   template output.
2. **The hero photo is hidden.** D-0070's `hero-scrim` at 80% opacity (needed for 4.5:1 over white) leaves a tinted smudge
   over a good Thames photo, then contour lines on top. The result is green with texture, not a place.
3. **One photo, 15 city webps, no campuses or people.** Pages are mostly text on cream and teal.
4. **Soft tinted shadow on every card** (`shadow-card`: teal-tinted blur) plus a hairline, plus 1rem radius: the uniform
   "SaaS card." Note `card.tsx` header comment still says "NO shadow", which contradicts the code; fix the comment.
5. **Rounded everything**: 10px controls, 16px cards, 24px panels, pill chips.
6. **One type voice.** IBM Plex Sans only, with no display contrast against body text.
7. **Same section rhythm repeated**: eyebrow, H2, three cards, repeat.
8. **Teal plus saffron chips** reads as a default two-tone palette.

## Sites compared (method and limits)

No browser tool and no WebFetch were available in this session. I fetched raw HTML with curl for educanada.ca, EF,
Kaplan International and University of Toronto (Study in the UK, Oxford and Study in Australia were blocked or
dropped by the proxy). So the notes below on **markup** (fonts, picture elements, reduced-motion use) are observed;
notes on **visual design** come from general familiarity and are **not verified in a browser this session**. Treat them as
hypotheses to check by eye before any phase starts.

| Site                  | Works                                                                                                                                | Does not                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| EF                    | Custom variable font (EF Circular VF, observed); full-bleed people photography; big type; honours reduced-motion (observed, 2 rules) | Heavy page (450 KB HTML, 94 jpg refs); busy; many CTAs competing |
| Kaplan International  | Hero image grid with a subtitle (observed `hero-image-grid`); `<picture>` with webp (16 elements, observed) for responsive photos    | Dense menus; brand blue cards are generic                        |
| educanada.ca          | Plain government content, strong hierarchy, fast (23 KB), serves the planning job first                                              | No imagery or personality; looks like a form                     |
| University of Toronto | Photo-led, one H1 hidden for screen readers with a visual brand hero (observed `screen-reader-only` H1)                              | Hero H1 is not visible text, a pattern to avoid                  |

Borrow: (1) a full-bleed real photo hero; (2) big tight display type over quiet body; (3) responsive `<picture>` webp,
so more photos cost little; (4) task-first content, as educanada; (5) a visible H1 and credit. Avoid: autoplay video,
carousels, many equal CTAs, hidden H1.

## (b) Palette options

Binding: tokens only (`src/design/tokens.ts` + `globals.css`, both modes chosen not inverted), 4.5:1 text and 3:1
control borders, measured by `design-tokens-contrast.test.ts`. **Swap needs owner sign-off: pending.**

- **A "Majlis" (default, current).** Teal `#0B6B64` on sand `#FBF6EC`: 5.91:1; white on teal 6.36:1; saffron-strong
  `#8A4B00` on paper 6.32:1. Keep the tokens, but cut the amount of teal surface (section c).
- **C "Ink and oxblood" (option).** Near-black ink band `#1E1A1D` (15.97:1 with paper text), oxblood action `#8F2D3A`
  on paper 7.49:1, white on oxblood 8.06:1. Warm, editorial, far from "AI green." Risk: red can read as error; keep
  `danger` clearly different (`#b42318` is close, so shift danger or add an icon always).
- **D "Ink and navy" (option).** Navy `#1F3A5F` on paper 10.66:1, white on navy 11.48:1, band `#101B2D` 16.02:1, saffron
  kept. Safe and academic; the risk is "bank or university template."

Contrast figures are my WCAG calculations, not yet the repo test; dark values for C and D are not chosen.
Recommendation: ship c to f on A first (most of the "AI" look goes with no palette risk), then let the owner view C or D
through the `?theme=` switch.

## (c) Component changes

- **Gradients.** Remove `bg-grad-hero` and `bg-grad-tile-*` from components; `bg-band` stays a flat colour. Keep
  `grad-warm/cool/soft` tokens unused until deleted in a final cleanup PR. Detail headers become flat band or photo.
- **Boxes (`Card`).** Border-led: 1px `line`, `rounded-card` reduced to a smaller radius token (suggest 0.5rem),
  no resting shadow (`shadow-card` only on hover lift and overlays). Tile with a photo gets no border; photo does the work.
- **Inputs.** Keep h-11 and 3:1 `control-border`; square-ish radius to match cards; label above, never floating; focus is a
  2px `outline-focus` plus offset (already required).
- **Buttons.** Primary: flat accent, no gradient, radius token reduced; keep `forced-colors:border` and `scale` press
  only (D-0043). Secondary: outline. One primary per view.
- **Shadows.** Resting: none. Overlay and sheet: existing tokens. Delete the teal tint from `--bk-shadow-card`.
- **Radius.** Smaller `--bk-radius-*` tokens; check compiled `.next` CSS (known trap).
- **Type.** A new display font only if licensed and self-hosted (D-0001 forbids build-time fetch); else Plex 600 with
  tighter tracking. Owner choice.

## (d) Scroll-linked background image (needs D-record; narrows D-0043/D-0045 further)

- **What.** A fixed full-viewport layer behind the home page. As sections scroll past, it cross-fades between 4 to 5
  city photographs (London, Toronto, Sydney, Dublin, Boston, from `public/photos/cities` which is already open-licence
  and credited on `/photo-credits`). Content sits on opaque `paper` panels, so text contrast never depends on the photo;
  the photo shows in the gaps and the hero.
- **How.** One client component; an `IntersectionObserver` on section markers sets `data-bg="london|toronto|..."` on the
  layer; the swap is `opacity` only, 320ms `ease-standard`. No scroll listeners, no parallax, no `background-attachment:
fixed` (breaks on iOS).
- **Fallbacks.** No JS: the server renders the first image (the hero photo) statically; nothing else. `prefers-reduced-motion`:
  no cross-fade; the layer stays on the first image. No `IntersectionObserver`: same.
- **Rules.** Real photographs only (D-0070 conditions 1 and 2); each visible label "Photo of X" and credit link
  remain on the layer or in the section it belongs to; the label must change with the image (a mismatch is a lie).
  Reuse existing webps; preload the first only.

## (e) Animation (restrained, D-0076)

Allowed: one-time reveal (12px and opacity), 2px card lift and 1.03 photo zoom on `(hover: hover)`, the headline mask,
the background cross-fade. Not allowed: counters, parallax, hover colour fades, autoplay, anything under reduced motion. 3D tilt and scroll-jacking from the
owner's brief are **declined here**: they conflict with D-0043/D-0076 and with the 4.5:1 and INP goals; reopening needs
a new D-record from the owner.

## (f) Photo placement

Hero: unscrimmed-as-possible photo (lighter scrim only if the measurement test still passes, or a darker photo).
Destination tiles: photos only, flat `placeholder-city.svg` fallback. School and course headers: the school's cover
photo, else a flat band. Country banner and closing CTA: one photo each. Add 6 to 10 open-licence (CC0, CC BY, CC BY-SA)
or owner-supplied photographs of campuses, classrooms and students, each listed in `/photo-credits`. No stock photography
for a named school (`SECURITY.md`).

## (g) Phased PRs

Each small and independently mergeable. After every PR run `pnpm verify:all`; run `pnpm test:e2e` for
any `src/app/` change (use `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium` if needed).

1. **Tokens: flatten.** Smaller radii, no resting shadow, delete teal shadow tint; fix `card.tsx` comment. Check compiled
   CSS. `pnpm verify`.
2. **Remove gradients.** Hero, detail headers, `CityCard` tiles go flat. `pnpm verify:all`, `pnpm test:e2e`.
3. **Hero photo up.** Re-measure scrim; keep `hero-photo.test.tsx` green; new hero photo if needed. `pnpm verify:all`.
4. **Photos.** New open-licence images plus credits page entries; `pnpm verify:all`.
5. **Scroll-linked background.** D-record first, then component and unit plus e2e (reduced-motion and no-JS cases).
   `pnpm verify:all`, `pnpm test:e2e`.
6. **Buttons and inputs polish.** `pnpm verify:all`, `pnpm test:e2e`.
7. **Type voice** (only if the owner picks a font). `pnpm verify:all`.
8. **Palette swap** (only after sign-off): tokens, both modes, contrast test updated, `?theme` switch cleanup.
   `pnpm verify:all`, `pnpm test:e2e`.
9. **Cleanup.** Delete unused gradient tokens and `theme-v2.css`.

## (h) Accessibility and RTL checks (every PR)

- Contrast: `design-tokens-contrast.test.ts` passes; text over any photo measured at the worst pixel.
- Focus visible 2px on every control; targets at least 24px (44px coarse); keyboard order unchanged.
- Reduced motion, no-JS and no-`IntersectionObserver` each render fully readable content.
- Forced-colors: buttons keep a border.
- RTL: view `/ar` at 360 and 1280 px; logical utilities only (`ps/pe/ms/me`, `start/end`); arrows mirrored via
  `--bk-flip`; Western digits; photo labels and credits in `<bdi>`; new Arabic strings carry the "awaiting native read"
  mark.
- Copy: no em dash; compliance-bound wording untouched; no raw hex in components.
