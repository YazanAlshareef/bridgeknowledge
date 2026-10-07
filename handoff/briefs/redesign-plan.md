> Copy of the approved redesign plan, kept here because the original lived outside the repository. Its "Progress and resume point" section is stale (it stops at W5). Current wave status is in `handoff/HANDOFF.md`. Sections 6 to 9 (principles, direction, architecture, journey) and 11 (waves) are what W10 needs.

# Bridge Knowledge redesign: analysis, strategy and roadmap

## Context

Yazan wants a complete redesign, not a polish. The aim is a premium, product-quality student platform, built around the whole student journey and working equally well on mobile. It stays bilingual EN/AR with RTL, and remains fit for future iOS and Android apps.

Planning comes first; implementation waits for approval of this plan.

## Progress and resume point (2026-10-01)

**MERGED to `main`, each with Yazan's go-ahead:** W0 (PR #12), W1 (PR #13), W2 (PR #14), W3 (PR #15, merge at 053c743).

**UPDATE 2026-10-06:** W4 merged (PR #16, d80abd7). W5 (school page) fix pass DONE and pushed at 80f1f99 (645 unit, 336 integration, e2e 183/183 locally). **W5 PR #17 is OPEN, subscribed; unit/integration/secret checks green, e2e running in CI.** Safety-net check-in scheduled (trig_01CYnhxVbFdbvGZSouMM2Gi2, ~03:02Z). Next: when CI green, AskUserQuestion to Yazan before merging (full expectedHeadSha), merge, reset branch from origin/main, then W6, W7a, W7b, W8, W9, W10 (briefs for W6/W7a/W7b already written). Open for Yazan: native Arabic read of W5 strings ("اختر دورة", "اختر الدورة أول.", "اختر دورة عشان تبدأ الطلب.", "سجّل دخولك", "الأسعار بعملة").

**(old) W4 (/schools): PR #16 was open, CI green.** Head dba44f3.

- Checks: 585 unit, 324 integration, e2e 138/138. Both reviews (UI and backend) were fixed, and every item is fixed, did-not-reproduce, or deferred in `docs/TASKS.md`.
- Heads-up for the merge ask: migration `0008_remove_seed_placeholder_images` is data-only and idempotent. The deploy step applies it automatically. It nulls the seed's placeholder covers and deletes the placeholder gallery rows, so the cards show city tiles.

**Resume steps:**

1. Ask Yazan (AskUserQuestion) whether to merge PR #16, and mention the data migration. Then merge with `expectedHeadSha` (full 40 chars, run `git rev-parse HEAD` after fetching), reset the branch from `origin/main`, and unsubscribe from the PR.
2. **W5 school page**, then **W6 course page and apply sheet**. The briefs are written: `scratchpad/w5/task-1-brief.md` and `scratchpad/w6/task-1-brief.md`.
   - W5 can now assume cards use city tiles, the gallery has no seeded placeholders (so the school page shows a CityCard banner), and prices carry a unit.
   - W6 extracts the shared quote logic into `src/server/domain/quote.ts`.
   - Same loop for each: implementer, fresh review (an authz-focused one for service changes), fix pass through SendMessage, PR, CI, ask before merge.
3. **W7:** compare, `/how-it-works` (the FAQ moves there from the homepage), restyle dashboard, applications, school, admin and auth, and remove the legacy aliases. **W8** motion. **W9** accessibility and performance, plus the deferred minors in `docs/TASKS.md`. **W10** QA and the final before/after review.

**Process that has worked:** implementer from a brief file, TDD, pushes to the branch; fresh reviewer (browser for UI, an authz-focused one for service changes); fix pass through SendMessage; I open the PR; Yazan approves each merge.

**Decisions taken while building:**

- `loading.tsx` is NOT wired (Suspense streaming breaks no-JS and turns a 404 into a 200). Skeletons are unwired, with a guard test.
- The FAQ stays on the homepage until W7.
- `ageRange` and `minEntryLevel` are `null` when any published course leaves them open.
- Every displayed price carries a unit.

**Ledger:** `scratchpad/redesign-ledger.md`. **Open for Yazan:** a native Arabic read of the new strings from W0, W1, W3 and W4 (lists in the reports and `docs/TASKS.md`).

**Decisions already taken (answered 2026-09-30):**

- **Fonts:** IBM Plex Sans + IBM Plex Sans Arabic, self-hosted.
- **Colour:** "Ink & paper" with one saturated accent.
- **Replex reference:** replex.app.
- **Backend:** small service and API additions are allowed. No new tables.

**Evidence gathered:**

- Screenshots of the current build at 390 and 1440 px, EN and AR.
- A frontend audit, a data/API audit, and research into the reference sites.

---

## 1. The existing website

**Purpose and users.**

- An independent platform where Gulf students and their parents find English-language schools abroad, compare them, apply, and then follow the journey through to the first class.
- It also serves agents, school staff and admins.

**Routes.**

- Public: `/`, `/schools`, `/schools/[slug]`.
- Signed in: `/compare` and `/dashboard` (student, parent, agent), `/school` (school staff), `/admin/claims` (admin), `/applications/[id]`.
- Auth: `/login`, `/register`.
- There is no course page, no loading page and no custom 404.

**Stack.**

- Next.js 16 App Router with every route `force-dynamic`, Tailwind v4, and CSS custom-property tokens.
- About 45 components, all hand-built. No UI kit, no icon library, no motion library, no webfont.
- The backend is Actor-based services with a full REST API. Mobile-ready: bearer tokens and server-side filtering are in place.

**Current design.**

- Teal on white with the system font.
- Typography is timid: headings at `text-2xl`/`3xl`, plus a single `text-5xl` h1.
- Cards look the same everywhere, and every image is a grey "PLACEHOLDER" box that dominates each card and page.
- The homepage is a generic stack: hero with a form, stats band, course grid, destinations, why, how, FAQ, CTA. It reads like a template.

**Functional gaps.**

- Search exposes only name, country, city, course type, currency and sort. The API already supports price range and duration filters, but the UI doesn't use them.
- The result count shows only the current page's items, which is wrong.
- The school page's course and accommodation "Select" buttons are wired to nothing.
- `SaveSchoolButton` breaks when you save and then unsave.
- The error strings in `StartApplicationPanel` are English only.

**Accessibility and mobile.**

- No skip link.
- Heading levels skip.
- Touch targets under 44px: the locale toggle, nav summaries, save button and pagination.
- Unicode glyphs are used as icons (★ ✕ ↗).
- Plain `<a>` tags cause full page reloads.
- The compare table needs horizontal scrolling on phones.
- No loading or empty/error states are wired.

**Inconsistencies.**

- Button classes are inlined three times, and the label class is duplicated eight times.
- The spacing tokens are never used, and there are no shadow tokens.
- `bridge-design` still says `dir` is hard-coded, and it bans stats bands and FAQs that the homepage uses.
- `bridge-design` §7, "Visual direction", is still empty.

**Data reality. This limits what we can honestly show.**

- The catalogue is 20 invented schools in 7 countries and 20 cities.
- Each school has the same 3 courses (General, Intensive, IELTS) and 2 accommodation options.
- Every image is a placeholder, and descriptions are empty.
- Fields that exist: lessons per week, weeks min/max, minimum CEFR level (IELTS only), ages (empty), accommodation type and price, enrolment fee.
- **Not in the data:** start dates, class size, facilities, activities, reviews, visa details, contact details or maps, nationality mix, SAR prices.
- The design must look finished without photos, and must never imply data we don't have.

## 2. Masiratna (masiratna.com)

- **What it is:** a Saudi consultancy for Australian universities, not a directory. It is Arabic-first with correct RTL, built on WordPress/Elementor, and uses GSAP, Swiper and Lottie.
- **What works:**
  - It speaks natively to Gulf families.
  - WhatsApp is the main contact route.
  - "Free service" is stated upfront.
  - A clear five-step journey: consultation → assessment → admission → visa → travel and settling in.
  - It gives office locations.
- **What's weak:**
  - There is nothing to search or compare; the whole site ends in a consultation form.
  - The Arabic and English pages have different structures.
  - Its animated counters read "0+" without JavaScript.
  - It loads five fonts, still carries leftover template colours, and has a visible typo ("Shoe more").
- **To adapt:** Gulf-native tone, reassurance about the journey, and one content model shared by both languages.

## 3. LSI (lsi.edu)

- **What it is:** a chain of language schools.
  - Navigation groups Destinations by country, then city.
  - Courses are grouped by age band.
- **What works: centre pages are built on hard facts.**
  - Average class of 11 and maximum 16, 50-minute lessons, ages 16+.
  - A named residence, and the nationality mix (Saudi 7%).
  - Named staff.
  - An accreditation section.
- **Course pages** show lessons, clock hours, weeks, minimums and which centres offer them.
- **Quote flow:** a five-step progress bar (Tuition → Accommodation → Extras → Details → Payment), with the school already filled in.
- **What's weak:**
  - Prices are hidden until you enter the quote flow.
  - It covers only its own schools.
  - Dated jQuery code with several carousel libraries.
  - Long pages full of social filler.
  - No Arabic.
- **To adapt:** location-first structure, fact-first school pages, and a stepped apply flow with the choices already made. We improve on it by showing prices early.

## 4. Edvoy (edvoy.com)

- **What it is:** a Next.js and Tailwind aggregator.
- **What works:**
  - Search comes first ("Search for courses, universities…").
  - A guided matcher: "Get your best-fit options in 30 seconds".
  - Compare and filters.
  - Structured fee and currency data.
  - Institution pages use tabs: Overview / Courses / Highlights / Campuses / Required Documents / FAQs.
  - Skeleton loading, and consistent 16px radius and pill buttons.
- **What's weak:**
  - Unsourced claims, e.g. "Rated 4.7".
  - The homepage sells side products (Funds, Stays) before showing any results.
  - It renders mostly on the client.
  - It has broken course URLs.
  - A UK insolvency moratorium notice sits in the footer.
- **To adapt:** search first, a guided finder, tabs or anchored sections on school pages, and skeletons. Render on the server, and state only facts we can prove.

## 5. Godly and Replex, as visual references

- **Godly.** godly.website now redirects to recent.design, so the gallery could not be viewed. The following comes from the genre, not from direct observation:
  - Oversized display type with tight tracking, paired with small, restrained body text.
  - Asymmetric 12-column compositions with a lot of negative space.
  - Mostly monochrome, with one accent.
  - Numbered indexes (01/02) instead of icons.
  - Hairline dividers.
  - Motion that reacts to scroll or hover: masked headline reveals, sticky scroll sections, cards that show more on hover.
- **Replex (replex.app).**
  - Seen: a Saudi, Arabic-first product built in React.
  - Seen: Cairo font, indigo primary on dark navy, 1rem radius, backdrop blur.
  - Seen: stock fade-up-on-view motion (y 50 → 0, 0.8s, staggered).
  - To take: Arabic-first product confidence and polish.
  - To avoid: generic fade-up motion everywhere.

## 6. Design principles

1. **Search is the product.** Lead with discovery and make results the hero, not marketing.
2. **Show facts first.** Price, duration, lessons per week and level go on every card and page, and are easy to scan.
3. **Honest by construction.** No invented numbers, ratings or images. An empty state is designed, not hidden. Accreditations are always "reported by the school".
4. **One content model, two languages.** Same structure in both. Arabic is not a translation afterthought; RTL mirroring is exact.
5. **Show prices early.** "From" price per week in the school's currency, never converted, never compared across currencies.
6. **Choices carry forward.** Filters → school → course → apply keep what the student already chose (course, weeks, accommodation).
7. **Motion explains, never decorates.** Reveal structure, confirm actions, and keep context during page changes. Respect `prefers-reduced-motion`.
8. **Mobile is designed separately.** Bottom sheets for filters, a sticky action bar, thumb-reachable controls, targets of 44px or more.
9. **Built from the design system.** Tokens and primitives map one-to-one onto native iOS and Android later.

## 7. Design direction: "Ink & Paper"

Calm, editorial, precise. It should feel like a premium product, while staying easy for parents to read prices.

**Colour tokens** (semantic, with a real dark-theme value for each). WCAG AA contrast is checked by the extended unit test.

| Token                                 | Light                    | Dark    |
| ------------------------------------- | ------------------------ | ------- |
| paper (page background)               | #F6F4EF (warm off-white) | #0B0D11 |
| surface (cards)                       | #FFFFFF                  | #13161C |
| surface-sunken                        | #EFECE5                  | #0F1216 |
| ink (text and dark sections)          | #0E1116                  | #F1EFEA |
| ink-muted                             | #5A606B                  | #A3A8B2 |
| line (hairlines)                      | #E2DED5                  | #262A33 |
| accent (actions, focus, active state) | cobalt #2743E3           | #8FA0FF |
| accent-ink (text on accent)           | #FFFFFF                  | #0B0D11 |
| accent-subtle                         | #E8ECFF                  | #1A2150 |
| success / warning / danger            | kept as today, retuned   |         |

- **Ink bands:** the hero, the journey band and the footer use ink backgrounds with paper text. They create rhythm without gradients.
- **Accent:** used for exactly one thing on a screen at a time: the primary action, the selected state, focus and links.

**Typography.**

- **Families:** IBM Plex Sans with IBM Plex Sans Arabic, self-hosted through `@fontsource` (npm install, approved).
- **Weights:** 400, 500 and 600 only, with `font-display: swap`. Arabic runs slightly larger (1.06×) to match the x-height.
- **Scale:**
  - Display: `clamp(2.75rem, 6vw, 5.5rem)`, tracking -0.03em.
  - h1 2.5rem, h2 2rem, h3 1.375rem.
  - Body 1rem / 1.6.
  - Small 0.875rem.
  - Eyebrow: 0.75rem, uppercase in Latin (no case transform in Arabic).
- Numbers use `tabular-nums` everywhere prices or durations appear.

**Borders, radius, shadows.**

- **Borders:** 1px `line` hairlines, never heavy outlines.
- **Radius:** control 10px, card 16px, panel 24px, pill full (chips only).
- **Shadows:** two elevation tokens, `overlay` (popover or menu) and `sheet` (dialog or bottom sheet). Nothing that sits on the page has a shadow.

**Iconography.**

- A local `Icon` component with about 24 SVGs traced from Lucide paths (ISC licence, credited). No dependency.
- 1.5px stroke, 20px grid.
- Only directional icons mirror in RTL.
- Replaces ★ ✕ ↗.

**Illustration and imagery.**

- No stock photos of real buildings.
- Until real photos exist, each school gets a generated, clearly labelled "city card": the city name set large over a fine topographic contour pattern (reusing the hero shader idea as static SVG).
- This replaces the grey PLACEHOLDER boxes, is honest, and looks designed.
- **Photography guide for later:** natural light, real students in class or in the city, no posed stock, 3:2 crops, never text inside images.

**Components.** Flat surfaces with hairlines, generous padding, large type for key facts, and a sharp accent on selection. The overall feel is dense in information but calm.

This will be recorded as **D-0030**, which fills `bridge-design` §7. That is where the human decides the visual direction, and Yazan is deciding it here. D-0030 also amends the §6 bans that the new design deliberately handles differently. The FAQ moves to How it works, and the stats band stays static and truthful.

## 8. Website architecture

Every page has a stated job. Nothing is added for decoration.

| Route                                                                                 | Job                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/` Home                                                                              | Explain what Bridge Knowledge is and who it serves, and start discovery (search plus guided finder).                                                                                                                       |
| `/schools` Discover                                                                   | Search, filter, sort and browse. The URL holds all state, and results render on the server.                                                                                                                                |
| `/schools/[slug]` School                                                              | Understand one school: facts, courses, accommodation, photos, apply. Anchored tabs.                                                                                                                                        |
| `/schools/[slug]/courses/[courseSlug]` **new**                                        | Course page: structured facts, the price calculator (weeks × price + fee), the accommodation add-on (shown as "not in quote"), and apply.                                                                                  |
| `/compare` Saved & compare                                                            | Saved schools side by side, stacked cards on mobile, with a course row per school.                                                                                                                                         |
| `/how-it-works` **new**                                                               | The 9-stage journey, what we do and don't do (not a government authority, prices in the school's currency, accreditations self-reported), the FAQ, and parents and agents. It absorbs the homepage's how-it-works and FAQ. |
| `/dashboard`, `/applications/[id]`, `/school`, `/admin/claims`, `/login`, `/register` | Existing features, restyled with the new system. No logic changes.                                                                                                                                                         |
| `not-found`, `loading`, `error`                                                       | Designed states for every route group.                                                                                                                                                                                     |

**Deliberately not added:**

- **Destination landing pages:** there is no destination content to put on them. Revisit when city guides exist.
- **Contact and About:** there is no real contact channel yet. The footer keeps the independence statement.
- **Blog and reviews:** there is no data for them.

## 9. Student journey

Discover → Search → Filter → Compare → Understand → Shortlist → Apply → Continue

1. **Discover (home).**
   - The hero asks one question: "Where do you want to study English?" It offers a destination chip, a course-type chip and a Search button.
   - Or "Help me choose": a four-question guided finder covering goal (course type), destination, budget per week (in the currency of that destination) and length. It builds a `/schools` URL.
2. **Search and filter (`/schools`).**
   - Desktop has a sidebar of filters; mobile has a bottom-sheet "Filters (n)".
   - Active filters show as removable chips.
   - The results count is the true total.
   - Sort by name or price (price sorting needs a currency).
3. **Understand (school and course pages).** Key facts come first. A sticky "From €173/week · Apply" bar stays on screen on mobile.
4. **Shortlist.**
   - A save heart appears on every card and page, with an optimistic toggle that is fixed to work reliably.
   - A "Saved (n)" item in the header.
5. **Compare (`/compare`).** A side-by-side table on desktop; swipeable cards with pinned labels on mobile.
6. **Apply.**
   - From a course page: a sheet with course, weeks, start date and accommodation.
   - A live quote (tuition + fee). Accommodation is shown separately as "paid to the school, not in this quote", which is honest about what the system stores.
   - Sign in stays inside the flow and then returns.
7. **Continue.** The dashboard's next-step card, the application timeline and messages are all restyled. Unread badges appear in the header.

## 10. Design system (before any page)

- **Tokens.**
  - `src/design/tokens.ts` is the typed single source for colour, type, space, radius, elevation and motion.
  - `globals.css` defines matching CSS variables, and a unit test keeps the two in sync.
  - The same file can later be exported to Swift or Kotlin for the native apps.
- **Motion tokens:** durations of 120, 200 and 320 ms; easings `standard` (0.2, 0, 0, 1) and `emphasised` (0.3, 0, 0, 1).
- **Primitives** (`src/components/ui/`):
  - Button (primary, secondary, ghost, link; sm/md/lg; with an icon), IconButton, Link (a `next/link` wrapper).
  - Form controls: Input, Textarea, Select, Checkbox, Radio, SegmentedControl, FilterChip, RangeInputs.
  - Badge, Card, Divider, Icon, Tabs (anchored or controlled), Accordion (native `<details>`).
  - Overlays: Dialog (native `<dialog>`), Sheet (a bottom sheet on mobile, a side panel on desktop), Menu/Dropdown (the current `<details>` behaviour, extracted).
  - Structure: Breadcrumbs, Pagination (numbered), Stepper.
  - States: Skeleton, EmptyState, ErrorState, Toast (for save/unsave, `aria-live`).
- **Domain components:**
  - SchoolCard, the new CourseCard, PriceTag, FactList (a label/value grid), MetaLine, CityCard (the generated image), SaveButton.
  - FilterPanel, ActiveFilters, SearchBar, GuidedFinder, QuoteSummary, StickyActionBar, JourneyTimeline (restyled).
  - SiteHeader, SiteFooter, PageShell (with a skip link).
- **Rules:**
  - Logical properties only.
  - Every string has both `en` and `ar` copy.
  - No one-off colours.
  - Each primitive is documented in `docs/DESIGN_SYSTEM.md` with its native equivalent, e.g. Sheet → iOS sheet / Android BottomSheet.

## 11. Implementation roadmap

Each wave is:

- implemented by subagents on a mid-tier execution model (as requested);
- reviewed by fresh reviewers on the strongest available model (`rtl-a11y-reviewer` for the interface, `authz-reviewer` for any service change);
- gated by `pnpm verify:all` plus e2e, with screenshots at 390 and 1440 px in EN and AR;
- shipped as its own PR, merged when CI is green and the review is clean.

| Wave                     | Content                                                                                                                                                                                                                                                                                                                                                                                  | PR  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| W0                       | D-0030 plus `bridge-design` §7. Fonts via `@fontsource`. `tokens.ts` and the rewritten `globals.css`. Contrast and token-sync tests. Icon set. All primitives. A `/dev/design-system` reference page that shows only when not in production.                                                                                                                                             | 1   |
| W1                       | PageShell, skip link, the new SiteHeader (Saved count, account menu, mobile full-screen menu) and SiteFooter (an ink band). `not-found`, `loading` and `error`.                                                                                                                                                                                                                          | 2   |
| W2 (backend, test first) | Search result gains `courseTypes[]`, lessons per week (min/max), minimum entry level and age range. New filters: `level` (the student's current CEFR, which matches courses with no minimum or a minimum at or below it), plus price range and duration exposed in the UI. `getCourse(schoolSlug, courseSlug)` and `GET /api/v1/schools/[slug]/courses/[courseSlug]`. Integration tests. | 3   |
| W3                       | Homepage: ink hero with the search question and guided finder, a "how it works" teaser, a destinations explorer (city cards), course-type entry points, a static and truthful catalogue strip, and a closing CTA.                                                                                                                                                                        | 4   |
| W4                       | `/schools`: FilterPanel, mobile Sheet, ActiveFilters, true total, numbered pagination, a skeleton `loading.tsx`, and an empty state that offers a reset.                                                                                                                                                                                                                                 | 4   |
| W5                       | School page: hero fact band, anchored tabs, CourseCards, accommodation, gallery of city cards and photos, and a sticky apply bar.                                                                                                                                                                                                                                                        | 5   |
| W6                       | Course page plus the apply sheet with the quote summary. Also fixes SaveButton and the untranslated errors.                                                                                                                                                                                                                                                                              | 5   |
| W7                       | `/compare` (mobile cards), `/how-it-works`, and a restyle of dashboard, application, school, admin and auth pages.                                                                                                                                                                                                                                                                       | 6   |
| W8                       | Motion pass: same-document View Transitions for filter changes, card-to-school continuity where supported, masked headline reveals, hover previews and toasts. No motion library.                                                                                                                                                                                                        | 7   |
| W9                       | Accessibility (skip link, heading order, 44px targets, focus management in Sheet and Dialog), performance (fonts subset, images sized and lazy, no unnecessary client components) and final polish.                                                                                                                                                                                      | 7   |
| W10                      | QA as a product designer, UX designer, frontend engineer and first-time student. A final review comparing before and after and against the references. Update PROJECT_STATE, TASKS and DESIGN_SYSTEM.                                                                                                                                                                                    | 8   |

**e2e tests:** most look pages up by accessible names and headings, so they will be updated deliberately in each wave. They will not be deleted.

## 12. Risks and constraints

- **Placeholder content.** Premium quality has to come from type, layout and the city cards until real photos and descriptions exist. A content model for start dates, facilities, class size and nationality mix is a separate decision (listed in TASKS). This redesign does not invent those fields.
- **No SAR prices.** There is no exchange-rate source, so prices stay in the school's currency, labelled as such. Any conversion needs an FX decision first.
- **Font weight.** Plex Latin plus Arabic across 3 weights is about 250–350 KB of woff2. Mitigations: subset, `swap`, preload only the 400 weight.
- **Rule changes.** `bridge-design` §6 and §7 and D-0016 change. D-0030 records this explicitly rather than editing history.
- **Existing behaviour must not regress.** Auth, applications, messaging, links, claims and rate limits are covered by 182 unit, 207 integration and 38 e2e tests, and every wave keeps them green.
- **Browser verification in this container.**
  - The Playwright MCP can't find its browser. Verification uses the repo's Playwright with `/opt/pw-browsers/chromium` against a local production build.
  - The live Vercel URL isn't reachable from Chromium here, because the proxy's certificate authority is not trusted.
  - A follow-up could pass `--executable-path` to the MCP server.
- **Scope and time.** This is about 8 PRs. Each must stand on its own, so the site is never half-redesigned in production. Waves W0–W1 are invisible foundations, then page by page.
- **Accessibility of motion.** Everything degrades to no motion under `prefers-reduced-motion` and without JavaScript. Content is never hidden before JavaScript runs (the current Reveal approach is kept).

## Verification

**Per wave:**

- `pnpm verify:all` and `pnpm test:e2e` (updated tests).
- Screenshot script at 390 and 1440 px, EN and AR, checking there is no horizontal overflow.
- Accessibility checks: headings, 44px targets, focus, contrast test.
- The reviewer agents run.
- CI is green before merge.

**Final:** a before/after report covering what improved, what is still weak, next steps and technical debt.
