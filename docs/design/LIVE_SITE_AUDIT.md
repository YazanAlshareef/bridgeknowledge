# Local public-page audit

Automated, real-browser check of the public pages, run against a local
production build seeded with the catalogue. It is not an audit of the live
site.

## Method

- **Target:** a local `next build` served with `next start` and
  `SITE_ACCESS_GATE=off`, on a local PostgreSQL 16 database. The database was
  migrated and seeded with `pnpm db:seed` (20 schools, 60 courses). No live
  data was used.
- **Browser:** headless Chromium from `/opt/pw-browsers/chromium`, driven by
  Playwright from Node. Tracing off. Scratch scripts were kept in `/tmp/audit`,
  outside the repository.
- **Pages:** `/`, `/schools`, `/schools/bayfront-school-of-english` (the first
  slug from `/api/v1/schools`), `/compare`, `/photo-credits`.
- **Compare setup:** as in `tests/e2e/compare.spec.ts`, a student account was
  registered through `/register`, and two schools (`bayfront-school-of-english`,
  `castlerock-english-school`) were saved on their pages with the Save button.
  The `/compare` runs reuse that signed-in state.
- **Widths:** 320, 390, 768 and 1280 px. Viewport height 800 px.
- **Language:** English through the `bk_locale=en` cookie, and Arabic through
  `bk_locale=ar`. The locale is set by `src/server/domain/locale.ts`
  (cookie first, then `Accept-Language`), and `src/app/layout.tsx` sets
  `lang` and `dir` from it.
- **Colour scheme:** light and dark through Playwright's `colorScheme`
  emulation. The app has no manual theme toggle; it follows
  `prefers-color-scheme` in `src/app/globals.css`. Dark was confirmed to change
  the rendered background (`rgb(251, 246, 236)` light, `rgb(17, 13, 15)` dark).
- **Checks per combination (80 runs in total):** main-document HTTP status and
  final URL; `html` `dir` and `lang`; horizontal overflow
  (`scrollWidth > clientWidth`); `img` elements that finished loading with
  `naturalWidth` 0; text-bearing elements whose overflow is clipped (hidden or
  `clip` with content larger than the box), excluding visually hidden
  (`sr-only`) text and the skip link; console errors, uncaught page errors and
  failed requests. Each page was scrolled top to bottom before measuring, so
  lazy images loaded.
- **JavaScript disabled:** `/schools` was loaded in a context with
  `javaScriptEnabled: false` at 1280 px.

## Not checked

- Signed-in pages other than `/compare` (dashboard, applications, account,
  admin, advisor).
- Real devices, real touch input, and real mobile browsers. Only Chromium
  emulation was used.
- The live site, its CDN, its data, and its deployment settings.
- Keyboard and screen-reader behaviour, colour contrast and tap-target sizes.
  These are not measured here.
- Visual review: only two screenshots were viewed, both in `/tmp`, not in the
  repository.
- Arabic copy quality. The check confirmed only that Arabic text is present
  and that `dir` is `rtl`.
- The 320 px layout of the photo-credits table was not inspected visually. The
  automated overflow check passed there.

## Results

Each row covers all 16 combinations for that page: 4 widths, 2 languages and 2
colour schemes. Every combination gave the same result.

| Page                                  | HTTP | Final URL | Horizontal overflow | Images with naturalWidth 0 | Clipped text (non-sr-only) | Console and page errors | Failed requests | `dir` / `lang` (en) | `dir` / `lang` (ar) |
| ------------------------------------- | ---- | --------- | ------------------- | -------------------------- | -------------------------- | ----------------------- | --------------- | ------------------- | ------------------- |
| `/`                                   | 200  | same      | none                | 0                          | 0                          | 0                       | 0               | ltr / en            | rtl / ar            |
| `/schools`                            | 200  | same      | none                | 0                          | 0                          | 0                       | 0               | ltr / en            | rtl / ar            |
| `/schools/bayfront-school-of-english` | 200  | same      | none                | 0                          | 0                          | 0                       | 0               | ltr / en            | rtl / ar            |
| `/compare` (signed in, two schools)   | 200  | same      | none                | 0                          | 0                          | 0                       | 0               | ltr / en            | rtl / ar            |
| `/photo-credits`                      | 200  | same      | none                | 0                          | 0                          | 0                       | 0               | ltr / en            | rtl / ar            |

The largest scroll excess across all 80 runs was 0 px.

Two further checks:

- **`/schools` with JavaScript disabled:** HTTP 200, with all 20 school cards
  in the HTML (`main article h3 a`), and `lang="en"`. Content renders; it does
  not 404.
- **Arabic text:** the `main` text of each page in Arabic contains Arabic
  characters (for example, about 2,769 on `/`, 4,404 on `/schools`). The
  English run contains none.

Raw per-run data is in `/tmp/audit/results.json` (outside the repository).

## Findings

No functional or layout defect was found by these checks: no overflow, no
broken images, no clipped visible text, no console errors and no failed
requests, in any of the 80 runs. The items below are content or coverage
observations.

1. **Arabic school listing shows English school names.** `/schools`, Arabic,
   390 px: the card title reads "Bayfront School of English". The school record
   returned by `/api/v1/schools` has no Arabic name field, and
   `summaryAr` is `null` for `bayfront-school-of-english`. Suggested fix: add
   Arabic name and summary data to the catalogue, or show a deliberate
   "English name" label where no Arabic name exists.
2. **Dark mode is only reachable through the OS setting.** Every combination
   was checked with `prefers-color-scheme` emulated. The app has no manual
   toggle, so a visitor whose system is light cannot choose dark. This is a
   coverage note, not a defect. Suggested fix, if wanted: add a visible theme
   control.
3. **`/compare` content was not asserted in the audit run.** The 80-run
   matrix checked status, overflow, images, clipping and errors on `/compare`
   only. The two saved schools' names appear in the table in a separate probe
   with a fresh account, and that probe found no problem. Suggested fix: add a
   content assertion if this audit is repeated.

## Could not run

- Nothing in the planned matrix was skipped. All 80 combinations and the
  JavaScript-disabled check ran.
- Test data: the audit created two local student accounts (`audit-*` and
  `probe-*`, both `@example.test`) in the local database through the
  registration flow. They are local only.
