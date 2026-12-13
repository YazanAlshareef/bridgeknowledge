# Design v2 direction (branch `claude/design-v2`)

Status: **palette A "Majlis" (owner, 1 Nov) has been replaced by palette C "Ink and oxblood" on the co-owner's instruction (D-0077, owner sign-off pending), and the gradients are removed.** C is the base look in `globals.css` and `src/design/tokens.ts`, with its contrast measured by `design-tokens-contrast.test.ts`; B survives only behind `?theme=b` until the owner says they never want it.

Original status: proposal for the owner to choose by looking. Not a decision record;
once chosen, the winner is written up as a new D-number and the loser and the
switch are removed.

**Why.** The owner's words (27 Oct): the site and the Control Room "look pale and
normal"; add colour and life; real-looking photos; follow Masiratna for how a
school is explained and LSI for the application journey. D-0030 "Ink & Paper"
gave one accent (cobalt) on near-white. v2 keeps every accessibility rule and
the token mechanism, and adds warmth, a second accent, gradients and card depth.

## Look at the two options

Open any page with `?theme=b` (A is the default; `?theme=a` is ignored). The choice is kept in a cookie for
30 days. `?theme=off` returns to the current look. Light and dark both work
(they follow the device).

| Option          | Feel                                                   | Primary          | Second accent (warmth) | Paper (light)   | Ink band (hero, footer) |
| --------------- | ------------------------------------------------------ | ---------------- | ---------------------- | --------------- | ----------------------- |
| **A "Majlis"**  | Warm, calm, trustworthy; sand, teal and saffron        | teal `#0B6B64`   | saffron `#F2A93B`      | sand `#FBF6EC`  | deep teal `#0A2E2C`     |
| **B "Horizon"** | Youthful, energetic; indigo and coral on a lilac paper | indigo `#4C2FD6` | coral `#FF6B57`        | lilac `#F7F5FF` | deep indigo `#1B1442`   |

Full values (light and dark, every token) are in `src/app/theme-v2.css`. Every
text pair is measured at 4.5:1 or more and control borders at 3:1 in
`tests/unit/theme-v2-contrast.test.ts`; that test fails the build otherwise.

New tokens (also given defaults beside the current cobalt set in `globals.css`):
`accent-2`, `accent-2-ink`, `accent-2-strong` (second-accent text on light
surfaces), `accent-2-subtle`; gradients `bg-grad-hero`, `bg-grad-warm`,
`bg-grad-cool`, `bg-grad-soft`; elevation `shadow-card`.

## Shared rules for both options

- **Hero.** Full-width ink band with `bg-grad-hero`, one soft shape (circle arcs
  drawn as inline SVG using `currentColor` tints), headline, the search form as
  the single solid action. Photo of the city appears in destination tiles, not
  behind the headline (text contrast stays measurable).
  _Update, D-0070: the hero may now carry a photograph under a measured tint, with a visible label and credit; see
  `docs/DECISIONS.md` D-0070. The sentence above is kept as written._
- **Cards.** `rounded-card`, 1px `line` border plus `shadow-card` (a soft, tinted
  lift), replacing border-only. On hover (pointer devices only) the card lifts
  2px and the border takes the accent. Fees and verified marks use
  `accent-2-subtle` / `success-subtle` chips, never a bare colour.
- **Colour roles.** Primary = every action and link. Second accent = highlights
  that are not actions: "from" prices, intake chips, step numbers, section
  eyebrows. Status colours keep their meanings (success = verified).
- **Icons.** The existing local Lucide-traced set, 1.5px stroke, placed inside a
  40px tinted circle (`accent-subtle` or `accent-2-subtle`) so icons read as
  colour rather than line. No new icon dependency.
- **Illustration.** Flat geometric tiles: layered arcs, dots and a skyline
  silhouette drawn as inline SVG from tokens (tier 3 of the photo policy), used
  where no photo exists. Photos (tier 1, open-licence **city** images) always
  carry a visible "photo of the city" label and attribution.
- **Motion personality.** Unchanged rules (D-0034): calm and quick. v2 adds only
  `transform`/`opacity` lifts on cards and a stagger on the how-it-works steps;
  nothing under `prefers-reduced-motion`; no counters, nothing on load in the
  first viewport.
- **Arabic.** Mirrored with logical utilities; Western digits; same palette;
  new Arabic strings carry the "awaiting native read" mark.

## Differences between A and B (what you are choosing)

|                      | A "Majlis"                                      | B "Horizon"                                  |
| -------------------- | ----------------------------------------------- | -------------------------------------------- |
| Mood                 | Grounded, hospitable, familiar to Gulf students | Modern, app-like, playful                    |
| Risk                 | Teal can read "health / bank" if overused       | Violet is common in start-ups; less regional |
| Second accent        | Saffron gold: premium, warm on teal             | Coral: friendly, high energy                 |
| Dark mode            | Deep teal-black, saffron glints                 | Midnight indigo, lilac glints                |
| Photos sit best with | City sand, sea and skylines                     | Colourful campus / street scenes             |

Recommendation: **A**, for the audience and because the second accent separates
"price and dates" from "actions" without competing with them. Your eyes decide.

## How the switch works, and how to remove it

- `src/proxy.ts`: a request with `?theme=a|b|off` (pages only, never `/api`)
  sets or clears the `bk_theme` cookie and redirects to the same address
  without the parameter. After the access gate, so a locked site stays locked.
- `src/app/layout.tsx` reads the cookie and sets `<html data-bk-theme>`.
- `src/app/theme-v2.css` holds the two palettes, only under that attribute.
- `src/lib/theme-preview.ts` validates values; any other value is ignored.
- Without the cookie the page is exactly the base theme. The cookie is only
  ever written by the `?theme=` request.

**Removal (later cleanup commit, when the owner confirms B is never wanted):** the winner (A) is already in `globals.css` and `tokens.ts`; delete `theme-v2.css`, `theme-preview.ts`, the `theme` block in `proxy.ts` and
the cookie read in `layout.tsx`, and their two tests.
