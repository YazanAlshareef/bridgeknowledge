# Decisions

Architectural and product decisions, newest first. Each records what was
decided, why, when, and what it costs.

A decision recorded here is not permanent. If you supersede one, add a new
entry that says so rather than editing history.

---

## D-0084 — The agent command center is a standalone local tool, not part of the site

**Status:** Accepted, 2026-12-22, on the co-owner's request for a central dashboard of the whole AI agent ecosystem.

**Context.** The request covers Claude agents, skills, MCP servers and sessions. The site already has a Control Room
(`/admin/agents`), but it shows the marketplace product's own agents behind admin auth and Postgres, and cannot see Claude
sessions, connectors or scheduled runs. Those are reachable only from inside a Claude session.

**Decided.** Build `tools/command-center/` as its own Next.js app with its own dependencies, excluded from the site's
lint, typecheck, format and build. It reads real files and git through adapters, and reads session data only from
validated snapshots a Claude session exports. Missing sources are shown as "not connected". It binds to 127.0.0.1 and has
no sign-in. D-0010 is unchanged for the site. Details: `docs/COMMAND_CENTER.md`.

**Costs.** A second `pnpm install` (`--ignore-workspace`). No live agent status until the session exporter and an
executor exist. A separate admin address for the site (ADMIN_HOST.md) is a different thing and is not touched.

---

## D-0083 — Visa, flight and arrival steps open once the offer is accepted

**Status:** Accepted on the co-owner's instruction, 2026-12-17 ("visa, flight, and arrival steps should wait until an
offer is accepted").

**Context.** The signed-in audit (`docs/design/SIGNED_IN_AUDIT.md`) found the visa, flight and arrival actions on an
application that was only submitted, or in review. They read as promises the platform had not made, and the flight step
is a simulation.

**Decided.** The applicant's own steps (visa, accommodation, flight, pre-departure, arrival, study) open when an
application reaches `offer_accepted` and stay open through `payment_pending`, `confirmed` and `enrolled`. Before that
the server refuses them with a conflict (`setJourneyStep`, rule in `src/server/domain/application-status.ts`), and the
page shows a note in English and Arabic instead of buttons. An ended application (withdrawn, cancelled, rejected)
refuses them too. All six steps are covered, not only the three named, because the others follow the visa.

**Cost.** A family cannot pre-record a visa appointment or a flight before the offer. The new Arabic line awaits the
native read. End-to-end tests no longer reach the flight demo (that needs a school and an administrator to accept an
offer); the demo's "simulated" wording is covered by unit tests.

---

## D-0082 — No review gate: the lead merges when a unit of work is finished

**Status:** Accepted on the co-owner's instruction, 2026-12-15 (their own words: "I don't want a merge gate. I want
you to merge whenever you finish a new feature or something"). Supersedes D-0081 item 2 and `AGENTS.md` section 13
steps 2 to 4. D-0081 items 1, 3 and 4 (models, Monitor agent, cycle branch) stand.

**Context.** D-0081 bound the 5-hourly cycle to the four-step gate. The co-owner, who is the human developer the gate
names in step 4, decided the gate costs more than it protects at this stage and asked for it to go.

**Decided.**

1. **Merge when finished.** When a unit of work (a feature, a fix, a doc change) is done, the lead merges its pull
   request without asking and without waiting for a fresh-session review, Quinn's review or a human tap.
2. **What still has to be true to merge** (these are not a review gate; merging red or stale code only breaks
   Production): the checks `pnpm verify:all` (and `pnpm test:e2e` when `src/app/` changed) passed locally and were
   reported honestly, CI is green on the exact head commit, and the base is current. A PR is still opened so CI
   runs; no direct push to `main`.
3. **Reviews become advisory.** A fresh review is still worth running for security, authorisation, migrations, money
   and data loads (Sonnet alone does these, per D-0081 item 1). It is recorded in `docs/reviews/` when it is run, and
   a finding is fixed or listed as a follow-up, but it does not block the merge.
4. **Unchanged hard limits.** Never weaken or bypass authentication, authorisation, tests, CI or branch protection;
   no force-push, no `reset --hard`; no secrets in chat, files or commits; and the owner-only items stay owner-only
   (spending money, contacting schools or customers, legal and company decisions, owner-only Vercel or domain
   settings).

**Cost.** A bad change can reach Production without a second pair of eyes. Rollback is a revert PR; CI and the local
gate are now the only automatic checks, so the lead must still read its own diff before merging.

---

## D-0081 — Models, the merge gate for scheduled cycles, and the Monitor agent

**Status:** Accepted on the co-owner's instruction, 2026-12-14. Replaces the earlier "Opus plans" rule everywhere it
was written (project memory of 2026-12-06, the 5-hourly cycle prompt of 2026-12-09).

**Context.** `docs/` and the scheduled prompts disagreed: the project instructions said Sonnet leads and Haiku works,
the 5-hourly cycle prompt said Opus plans, and nothing said whether `AGENTS.md` section 13 bound the cycle's own PRs.
A verification of 2026-12-14 also found no Monitor agent and a cycle prompt that named a branch that does not exist.

**Decided.**

1. **Models.** Sonnet 5.5 (high effort) plans, leads, decides what merges, reviews and reports. Haiku 5.5 (medium
   effort, started with the Agent tool) does the hands-on work: edits, tests, lint and format, docs, copy, evidence.
   Sonnet alone does work that touches security, authorisation, migrations, money, data loads or code review. A
   worker never reviews its own work. A worker task names the exact files, the exact change, the test to write first
   and the command that proves it; if Haiku gets a task wrong twice, Sonnet takes it over.
2. **The gate applies to the cycle, in full.** `AGENTS.md` section 13 is unchanged and binds the 5-hourly cycle and
   the daily run like any other builder: builder, fresh-session review, Quinn's findings, human decision. D-0081 only
   adds what the cycle must also show: the review is recorded in `docs/reviews/`, no High or Medium finding is open,
   CI is green on the exact head commit (a `[skip ci]` head does not count), and the base is current. The co-owner's
   standing approval stands in for step 4 (the human decision), as they gave it; it does not stand in for steps 2
   and 3. Where Quinn's review has not happened, the PR is left ready and the blocker is reported, not merged.
3. **Monitor agent.** For every large task the lead starts one Monitor (Sonnet, high effort, read-only; definition in
   `.claude/agents/monitor.md`, procedure in `docs/agents/MONITOR.md`). It reports to the lead and, after each cycle,
   the lead records one lesson and one workflow improvement in `docs/IMPROVEMENT_LOG.md`.
4. **Cycle branch.** The cycle works from the latest `origin/main` on a branch the session itself creates; no prompt
   may name a fixed branch. The daily run's instructions live in `docs/agents/DAILY_RUN_PROMPT.md`, not in a
   separate stored scheduled task.

**Cost.** More reviews and more log writing per cycle; fewer merges per day. That is the intended trade.

## D-0080 — A dependency-free visual pass on the home page; no motion library yet

**Status:** Accepted on the coordinator's note of 2026-12-14 (the owner's sign-off is pending). Extends D-0034, D-0076 and
D-0078; reverses none of them.

**Context.** The co-owner asked for a more human, animated and interactive look that stays restrained, fast, legal and
accessible. The coordinator's direction for this round was to add no runtime dependency.

**Decided.**

1. **No motion library is added.** GSAP, Motion (Framer Motion), Lenis, Lottie, Rive and Three.js were considered and
   deferred. The reason is bundle and supply-chain cost: each is third-party code on every visitor's page for effects
   that CSS and inline SVG already give. They can be reconsidered by a new record that names a specific effect CSS
   cannot do.
2. **Three touches on the home page only**, each with a reduced-motion and a no-script exit:
   - A static SVG grain (`feTurbulence`, a data URI in `globals.css`) on the hero band, at `--bk-grain-opacity` (5%).
     It sits under the text (z-index -5, above the photograph and its scrim), so it changes the ground by at most 5%
     of white and never touches a glyph. It does not animate; forced-colours mode drops it.
   - A one-time underline under the headline's fifth word ("guessing", "فاهم"), an inline SVG with no text, drawn by
     `scale` and `opacity` after the word has risen, from the reading-start side. It is drawn and static in the markup
     and is hidden only once script adds `bk-mask-ready`, which it never does under reduced motion or when late.
     `stroke-dashoffset` was not used: D-0034 and `tests/unit/motion-scan.ts` allow `transform`, `scale` and `opacity`
     only. The duration is the `slow` token (320 ms, after the word's own stagger plus 320 ms), not 600 ms, because the
     motion tokens are three durations and a fourth needs its own record.
   - A pointer-only magnetic offset on the hero's primary button, at most 4px toward the pointer, only under
     `(hover: hover)`, `(pointer: fine)` and `prefers-reduced-motion: no-preference`, and only for a mouse. It sets
     two CSS variables; the button's focus, click, type and accessible name are untouched.
3. **Licence check for every asset.** A file added to the repository (image, font, SVG, icon, texture) needs its
   licence and source in the credits list before it merges, and a licence that allows commercial use without a fee, a
   key or an account. Nothing with unclear terms, no stock of people and no paid asset. An inline SVG written for this
   project is original work and needs no credit. This pass added no file that needs one.
4. **A guard test.** `tests/unit/visual-pass.test.tsx` fails if `package.json` gains a package not on its list, so a
   dependency cannot arrive inside a design change.

**Contrast with the grain** (worst case: the grain at its full opacity as white over the ground). Plain band, light:
ink 16.87 to 14.92, muted 9.96 to 8.81. Plain band, dark: ink 10.87 to 9.32, muted 6.90 to 5.92. Brightest photo pixel
under the scrim, light: ink 9.87 to 8.49, muted 5.83 to 5.01. Dark: ink 9.56 to 8.21, muted 6.07 to 5.21. All stay
above 4.5:1, and the test recomputes them.

**Consequences.** No new package, script or file. The headline wrapper gains one optional prop (`accentWord`) and the
hero's search button gains a wrapper `div`.

---

## D-0079 — A human UI pass: buttons, fields, cards and type

**Status:** Accepted on the co-owner's instruction, 2026-12-13 (the owner's sign-off is pending). Partly supersedes
item 4 of D-0077 (cards are flat) and the radius values in `docs/DESIGN_SYSTEM.md`. No palette value changes.

**Context.** The co-owner said the boxes, the text box and the button all still look generated. The cause was
uniformity: one 16 to 24px radius everywhere, every pill the same, every section opened by the same uppercase tracked
eyebrow, and a display scale that was loose for its size.

**Decided.**

1. **Radii.** `control` 10px to 6px, `card` 16px to 10px, `panel` 24px to 14px. Status badges stay pills; interactive
   filter chips become `rounded-control`, so a status and a control no longer share one shape.
2. **One resting shadow.** `--bk-shadow-card` (`0 1px 2px`, ink at 6%; 35% black in dark) is used by `Card`. An
   interactive card lifts to `shadow-overlay` on hover. No other static surface has a shadow.
3. **Buttons.** Primary and secondary are semibold. Secondary has an ink border (was `line-strong`, 1.5:1), so it
   reads as a button without a fill. Link buttons are medium weight. Sizes and 44px targets are unchanged.
4. **Fields.** Labels are semibold with more room above the field; padding is 14px; an invalid field gets a second
   inner danger line (a shadow, so the box does not change size) as well as the danger border, the icon and the text.
   The 2px focus ring is unchanged.
5. **Type.** Display, h1, h2 and h3 get tighter line height and tracking. The eyebrow is sentence case at 14px with no
   tracking, so it reads as a caption and not as a template label. Arabic needs no override.
6. **Font kept.** IBM Plex Sans and IBM Plex Sans Arabic (both SIL OFL, self-hosted) stay: they carry Arabic and
   changing them would invalidate the measured fallback metrics.

**Not decided.** Motion (D-0076) and the hero and scroll background are separate.

**Consequences.** Every surface changes shape at once through tokens, with no component carrying a literal. Tests that
named the old secondary border were updated to the new one.

---

## D-0078 — A scroll-linked background image on the home page (partly extends D-0076)

**Status:** Accepted on the co-owner's instruction (2026-12-13), owner sign-off pending. Branch
`design/scroll-background`, not yet reviewed (AGENTS.md section 13). Extends D-0076; it does not reverse it.

**Context.** The co-owner asked: "Have a background picture that changes when you scroll down. Add animations." D-0076
allowed restrained, one-time reveals and card lift but nothing that follows the scroll position.

**Decided.**

1. **One band, three photographs.** The journey band on the home page ("What happens after you choose") has three city
   photographs behind it (Oxford, Toronto, Sydney, from `CITY_PHOTOS`, already credited on `/photo-credits`). As the
   visitor scrolls through the band the active photograph changes, in three equal slices of the band's scroll.
2. **A crossfade, nothing else.** The change is `opacity` only, three times `--bk-duration-slow`, `--bk-ease-standard`.
   No parallax, no scale, no scroll-jacking, no autoplay, no 3D (D-0034 stands). The scroll listener is passive, runs in
   `requestAnimationFrame` and sets one attribute.
3. **Always a complete page.** The server renders every photograph with the first showing. With no script, or under
   `prefers-reduced-motion: reduce`, nothing is attached and the first photograph is simply there.
4. **Readable.** A `bg-hero-scrim` token layer (opacity 90%) sits over the stack; `tests/unit/scroll-backdrop.test.tsx`
   measures band text over the brightest possible pixel in both colour modes, at least 4.5:1. No gradient (D-0077).
5. **Fast.** The photographs are lazy, `sizes="100vw"`, already webp, below the fold; the hero keeps the one
   high-priority image. The images are decorative (`alt=""`, hidden from assistive technology) and the band carries a
   credit link.
6. **Reveals.** The city tiles and school rows already carry the D-0076 reveal; no new reveal is added.

**Consequences.** One small client component (`ScrollBackdrop`) and one pure module (`scroll-backdrop.ts`). Extra
photographs must be CC0, CC BY or CC BY-SA and credited. If the owner rejects this, delete `JourneyBackdrop` and its
CSS; nothing else depends on it.

---

## D-0077 — Palette C "Ink and oxblood" replaces the teal palette; gradients removed

**Status:** Accepted on the co-owner's instruction, 2026-12-12 (the owner's sign-off is pending and may change the
palette). Partly supersedes the palette parts of D-0001 and D-0016, and the palette record near D-0030 (the cobalt
accent and its ink bands), which are replaced for palette purposes only; their typography, structure and rules stand.
The teal and gradient tokens are removed. No other part of D-0030 changes.

**Context.** The co-owner said the site is green and looks generated. The audit in `docs/design/REDESIGN_PLAN.md`
traced it to palette A "Majlis" (teal `#0B6B64` on sand) laid on as diagonal teal gradients (`--bk-grad-hero`, the
three tile gradients) over a hero with one photo. Palette C was option C in that plan.

**Decided.**

1. **Palette C.** Light: accent oxblood `#8F2D3A` (7.49:1 on paper, 8.06:1 white on it), ink band `#1A1416`,
   warm paper `#FBF6EC` kept, saffron `band-accent` kept. Dark values are chosen, not inverted: accent `#E8909C`
   (6.69:1 on the dark surface), paper `#110D0F`, band lifted to `#3F2F35` (1.53:1 above paper, D-0033).
2. **Danger stays distinct from the accent.** Danger moves from red `#B42318` to burnt orange `#B3380A` (dark
   `#FF8A4D`). Danger is also never colour alone: it always has an icon or a word.
3. **Gradients removed.** `--bk-grad-hero`, `-warm`, `-cool`, `-soft` and `-tile-1..3`, and their `bg-grad-*`
   utilities, are deleted from `globals.css`. The home hero, the school and course headers become a flat `bg-band`;
   `CityCard` is a flat band with its photo, or the flat band alone when there is none. No gradient is added in their
   place. `theme-v2.css` (the `?theme=b` preview) is untouched and is deleted in the cleanup PR.
4. **Cards are flat.** The resting `shadow-card` is dropped from `Card` (the comment said no shadow; the code used
   one) and `--bk-shadow-card` is a neutral ink shadow, not teal-tinted.

**Not decided.** The photo-led hero, scroll-linked background and animation proposals in the redesign plan are separate
records. The department colour dots are unchanged.

**Consequences.** Every surface changes colour at once; no component carries a hex. Contrast is measured in both modes
by `design-tokens-contrast.test.ts`. If the owner rejects C, a new record replaces it; this one is not edited.

---

## D-0076 — Restrained scroll reveals and card hover lift (partly replaces D-0043)

**Status:** Accepted. Decided by the co-owner on 2026-12-06 in the project thread: "Yes, restrained scroll reveals:
photos and section headings ease in once as you scroll, plus card hover lift and photo zoom." Partly supersedes
D-0043 (items 1 and 2, as set out below); D-0043's body is not edited. Branch `wt/motion`, not yet reviewed (AGENTS.md
section 13). Numbered 0076 because open PRs on `claude/project-thread-6t6dwo` and `claude/project-thread-amfg1m` already
use D-0074 and D-0075; renumber whichever merges later.

**Context.** D-0043 (the owner, Oct 2026) deleted the `Reveal` scroll fade and banned hover fades. The co-owner has now
asked for a small, restrained version of both. D-0045 had already narrowed D-0043 for two scroll-linked effects; this
record narrows it further.

**Decided.**

1. **One-time reveal.** Section headings (`SectionHeading`), the home city tiles, the home school rows and the `/schools`
   result cards carry `data-reveal`. Each eases in once as it scrolls into view: `translate` of at most 12px plus
   `opacity`, 320 ms, `ease-emphasised`. It never replays, and never leaves.
2. **Never hides what it should not.** The hidden state (`bk-reveal-ready`) is added by script only
   (`src/components/visual/RevealObserver.tsx`, `reveal.ts`), never by the server or by CSS alone. So with no script, no
   `IntersectionObserver`, or `prefers-reduced-motion: reduce`, everything is simply there. Only an element wholly below
   the viewport at scan time is hidden: what is in view at load, or scrolled past, is left alone. The page is scanned
   again on a path or query change. The hero, forms, admin and the headline mask (D-0034) are not part of this.
3. **Hover and keyboard-focus lift.** A link card (`.bk-lift`: the school card, the home city tile) rises about 2px
   (`translate`), and its photo (`.bk-zoom`) scales to about 1.03, 320 ms, `ease-emphasised`, only under
   `(hover: hover) and (pointer: fine)` and `no-preference`. An arrow icon that ends a link card may nudge 3px along the
   inline axis (mirrored by `--bk-flip`, 200 ms). Transform only; no shadow is added.
4. **What stands from D-0043.** A hover colour or border change is still instant (item 2 for colour); no fade on hover.
   Items 3 (solid header) and 4 (no em dash) are untouched. Item 1 (no `Reveal`) is replaced by this record's rule 1 and
   2: the old component and its `bk-reveal` CSS stay deleted.
5. All of D-0034 stands: tokens only, `transform`/`translate`/`scale`/`opacity` only, slide directions through
   `--bk-flip`. `tests/unit/motion-tokens.test.ts` still scans for raw values.

**Costs.** One small client component and about 40 lines of CSS. A reveal is a script-applied hidden state, which is the
risk D-0034 guarded against; the position test and the reduced-motion and no-IntersectionObserver exits are covered by
`tests/unit/reveal.test.ts` and `tests/e2e/motion.spec.ts`.

---

## D-0075 — The admin area gets its own address; the public address does not serve it

**Status:** Proposed on 6 Dec 2026 by Claude Code, branch `claude/project-thread-amfg1m`. The owner asked for "two separate
links, one for the admins ... and one for the public interface" (also an earlier ask for two Vercel links, customers vs
staff). Builds on D-0052 (admin sign-in) and D-0053 (access gate); changes neither.

**Decided.**

- One deployment, two host names. `ADMIN_HOST` (server-only, comma-separated, a bare host) names the admin address.
- On any other host, `/admin` and below render the site's 404 page, and `/api/v1/admin/...` and `/api/v1/admin-auth/...`
  answer `404 {"error":{"code":"not_found"}}`. Matched on the percent-decoded path.
- On the admin host: `/` redirects to `/admin/claims`; admin pages, every `/api/` route, build files and files with an
  extension are served; any other page redirects (307) to the same path on `NEXT_PUBLIC_APP_URL`. Every response is
  `X-Robots-Tag: noindex, nofollow` and `robots.txt` disallows everything.
- Unset `ADMIN_HOST` means no split: local, tests and previews behave as before.
- The public sign-in form hides its "administrator? sign in here" link when the site is split.
- Applied in `src/proxy.ts` after the access gate and before the CSP and cross-site checks, which still apply on both
  hosts. The rule itself is pure, in `src/server/http/admin-host.ts`.

**Why not two Vercel projects.** Two projects mean two builds, two sets of secrets and two deploys to keep in step, for
one codebase and one database. A host rule in the proxy gives the same two links with none of that.

**Not a security boundary.** Both names reach the same deployment, and anyone can send any `Host` header. Admin access is
still decided by the administrator's session, password and second factor on the server (D-0052, `Actor` checks). The
split removes the admin sign-in from the public site and keeps it out of search; it does not replace either.

**Consequences.** Admin sessions are host-only cookies, so an admin signs in once more on the new address. A native app
that calls an admin API must use the admin host. Emails or jobs that link to `/admin/...` must build the link on the admin
host (none do today).

---

## D-0074 — One agent watch verdict, and a watchdog address for an uptime monitor

**Status:** Proposed on 6 Dec 2026, branch `claude/project-thread-6t6dwo`. Follows D-0073.

**Context.** The owner asked for a dashboard to watch agents "that are continuously working and not stopping". The
Control Room (D-0036) and the runtime page (D-0046) already show every figure, but over two pages, and only to someone
looking at them. Checked on 6 Dec: the GitHub Actions "every 5 minutes" worker schedule ran 11 times between 1 and 6
December and failed on every run from 24 to 30 November; the Vercel Hobby cron runs once a day. The agents therefore
cannot work continuously today, and nothing tells anyone when the worker goes quiet.

**Decided.**

- `src/server/domain/agent-watch.ts` turns figures the runtime already records into one level: `ok`, `attention`,
  `down` or `off`, with the reasons. `down` means the agents are on and the worker has stopped or never run. `off`
  means `AI_AGENTS_ENABLED` is not true; the other reasons are still listed so the owner sees what would stop them.
- The Control Room shows the verdict and the reasons first, above the track, and links to the runtime page.
- `GET /api/v1/agents/watch` answers `{ "status": <level> }` and nothing else, with 503 only for `down`, so an uptime
  monitor alerts on a stopped worker without anyone watching a screen. It reveals no counts and no reasons, as
  `/api/v1/health` reveals no detail. It sits behind the access gate like every page; the monitor sends the code while
  the gate is on.
- No migration: every figure comes from existing tables.

**Consequences.** One more public address (one word, no detail). The thresholds are the runtime's (15 minutes and 2
hours, D-0046) plus a 30-minute backlog and a 15-minute schedule grace. The fix for the scheduler itself (an external
5-minute caller, or Vercel Pro) is an owner choice and is not part of this record.

---

## D-0073 — Transactional email through Resend, behind two environment variables

**Status:** Proposed on 6 Dec 2026, branch `claude/project-thread-aar442`. Not yet reviewed (AGENTS.md section 13).
Numbered 0073 because open PRs #76, #78 and #79 already use D-0070, D-0071 and D-0072; renumber whichever merges later.

**Decided.**

- **Provider:** Resend, called with `fetch` (`src/server/email/transport.ts`), no SDK. On when `RESEND_API_KEY` (starts
  `re_`) and `EMAIL_FROM` are both set; `EMAIL_REPLY_TO` is optional. Read by `emailSettings()` in `src/lib/env.ts`, never
  by `serverEnv()`, so a missing or mistyped mail setting cannot take the site down.
- **Without a provider:** development prints each message, link included, to the server console; tests capture it in
  memory; production sends nothing and prints nothing (a reset link in a log is a credential in a log). The flows still
  answer, and the configuration job raises a **high** finding (`config:email`) in production.
- **Sending never throws.** Every email is a side effect of something already done. Routes schedule it with Next's
  `after()`, so a slow provider never slows a request, and a failure is a security-log line naming the kind of mail,
  never the recipient.
- **Links.** A 256-bit random token in the URL **fragment** (`/reset-password#token=…`, `/verify-email#token=…`), so it
  never reaches a server log or a Referer. Only its SHA-256 is stored, in `email_tokens` (migration 0027). Spent in the
  same `UPDATE` that checks it is unspent and unexpired. One live link per purpose per account; a new one retires the
  old. A link is refused if the account's email changed since it was sent. Reset: 60 minutes. Verification: 48 hours. The
  verification page confirms on a button press, not on load, so a mail scanner opening the link cannot spend it.
- **Password reset** (`POST /api/v1/auth/password-reset`, then `…/password-reset/confirm`): the same `202` whether or
  not the address has an account, and the token and email are made after the response, so timing says nothing either.
  Limited per address (10/hour) and per email (3/hour), both counted for unknown addresses too. Completing it ends every
  session, retires other reset links, marks the address verified and emails a "your password was changed" notice.
  Administrators, suspended and deactivated accounts are answered the same and sent nothing: administrators recover out of
  band (D-0052).
- **Verification** records `users.email_verified_at`. Registration sends the link. **Nothing is gated on it yet:** sign-in
  and every feature work unverified, and `users.status` stays `active` (D-0017's gap 1 is narrowed, not closed). Whether
  an unverified account should lose anything is the owner's call.
- **Notices:** an application's status changed, and a new message on an application (at most one per person per
  application per 30 minutes). Recipients are exactly the people `canAccessApplication` lets read it, asked per person,
  minus whoever made the change, and only at a **verified** address. The email says only that something changed, with a
  link; never a status, a school, a name or a message.

**Why Resend.** One HTTPS call, per-request idempotency keys, a free tier that covers a pilot, and EU or US regions.
UNVERIFIED here: their current pricing, region choice and data-processing terms; the owner checks those before a real
address is used (docs/TASKS.md "Choose a transactional email provider" asks for exactly that review). Swapping provider
is one file: `transport.ts`.

**Consequences.** Mail processes personal data (an address and the fact of an account) through a third party, so the
privacy notice needs to name the provider before launch. Notices have no per-person opt-out yet; they are limited to
service messages about the person's own applications. The sending domain needs SPF and DKIM set up in Resend or mail
lands in spam.

---

## D-0072 — Server error reporting over Sentry's HTTP API, an external uptime monitor, and a restore check

**Status:** Proposed on 6 Dec 2026, branch `claude/project-thread-hdp6kx`. Numbered 0072 because open PRs #76 and #78
use D-0070 and D-0071.

**Decided.**

- **Error reports** go to Sentry when `SENTRY_DSN` is set, and nowhere when it is not. They are sent by a small
  reporter (`src/server/observability/error-reporter.ts`) that posts one envelope to Sentry's ingest API with `fetch`,
  not by the `@sentry/nextjs` SDK. Two entry points: Next.js's `onRequestError` hook (`src/instrumentation.ts`: page
  renders, route handlers, server actions, the proxy) and `withErrorHandling` (API routes, which catch their own errors
  and so never reach the hook; reported for unhandled throws and `AppError("internal")` only).
- **What is sent is fixed in code and tested:** error type, message through `redactText`, stack frames, method, path
  without query or fragment, route pattern, Next's `digest`, environment and commit. No headers, cookies, body, query
  string or user. A Drizzle query error is replaced by "database query failed" and its Postgres code, and its cause chain
  is not followed (the driver error can repeat the values). 30 reports a minute per instance; 2-second timeout; never
  throws.
- **Browser errors are not reported** for now.
- **Uptime** is an external monitor on `/api/v1/health` sending the access code as HTTP Basic credentials. The health
  route stays behind the gate (D-0053) and no new exemption is added.
- **Backups:** `docs/BACKUP_RESTORE.md` is the runbook; `pnpm db:restore-check` reads a database in a READ ONLY
  transaction (counts and dates only) and judges whether it is a usable copy, optionally against an earlier reading.

**Why not the SDK.** It wraps `next.config.ts`, adds client bundles that the nonce-based CSP would have to allow, uploads
source maps with an auth token at build time, and collects request data by default that `docs/SECURITY.md` keeps out of
logs. The server-side need is one HTTP call whose payload this project controls. Revisit when browser errors or
performance tracing are wanted; superseding this record then is expected.

**Why not exempt `/api/v1/health` from the gate.** It would be the first public route while the site is private, and its
body includes catalogue counts. Monitors can send credentials.

**Consequences.** No new dependency. Stack frames point at compiled `.next` chunks, not source lines, because no source
maps are uploaded; the route pattern and the message are usually enough. Errors thrown in the browser stay invisible
until a later decision. The owner must create the Sentry project, set `SENTRY_DSN` and set up the monitor
(`docs/MONITORING.md`); the Neon console restore steps are documented from Neon's docs and proved only by the owner's
first drill.

---

## D-0071 — Open the site to the public and to search engines before the legal rows are done

**Status:** Accepted on 6 Dec 2026 by the owner, who chose it on a decision card after being told the readiness list in
`docs/MVP_READINESS.md` part B says to wait. Supersedes, for timing only, the rule in D-0053 and part B that the gate and
the noindex switch stay on until every row in part B is done. The mechanism of D-0053 is unchanged.

**Decided.**

- Once the custom domain is live and the database role passwords have been rotated, Production gets
  `SITE_ACCESS_GATE=off` and `SITE_INDEXING=on` (exact values), with `NEXT_PUBLIC_APP_URL` set to the custom domain, and
  is redeployed. The redeploy is required: the `X-Robots-Tag` header is read in `next.config.ts` at build time, and
  `NEXT_PUBLIC_APP_URL` is inlined into the build.
- No code changes. Both switches stay environment variables, so closing the site again is the reverse change plus a
  redeploy.

**Costs and accepted risks.** The public will see what part B still lists as not done: privacy notice, terms and cookie
pages that are drafts not yet reviewed by a lawyer, no legal entity behind them, school prices shown without signed
contracts, an interface not yet read by a native Arabic speaker, no email (no password reset), and no error or uptime
monitoring. Search engines will index the pages as they are. The owner accepted these on 6 Dec 2026. The Gemini agents
stay off; this decision does not turn them on, and no real student text goes to a provider until its own rows are done.

---

## D-0070 — The homepage hero may carry a photograph, under conditions

**Status:** Proposed on 21 Nov 2026 by Builder, branch `daily/hero-photo`, at the owner's direction.

**Supersedes** only one rule in `docs/design/V2_DIRECTION.md` (Shared rules, Hero): "Photo of the city appears in
destination tiles, not behind the headline." Everything else in that document stands, including the photo policy tiers.

**Decided.**

- The hero may have a real photograph behind the headline and the search form. Today it is `Thames at sunrise, London.jpg`
  by Pierre Blaché, CC0 1.0, from Wikimedia Commons, recorded in `src/lib/hero-photo.ts`.
- Conditions, all of which stay true for any later photograph:
  1. Real only: an open-licence photograph (CC0, CC BY or CC BY-SA, enforced by `tests/unit/hero-photo.test.tsx`) or one
     the owner supplies. Never an illustration, a render or a generated image presented as a photograph.
  2. Honest on its face: a visible label that says what it is ("Photo of London, UK"), and a visible credit that links to
     `/photo-credits`, where the photograph is listed with its licence. A CC0 photograph needs neither by law; we show both
     anyway.
  3. Readable text: the photograph sits under a `hero-scrim` tint (`--bk-hero-scrim`, a value for each colour mode).
     Its opacity is set so band text keeps 4.5:1 over the brightest possible pixel, pure white, measured in
     `tests/unit/hero-photo.test.tsx`. A change to the scrim, the band text colours or the opacity that breaks the measure
     fails the build.
  4. Replaceable by the owner: swapping it is two webp files in `public/photos/hero` (1280 and 1920 wide, at most 250 KB
     each) and one edit to `src/lib/hero-photo.ts`.
  5. Cheap and stable: the photograph is preloaded, fills the band (it adds no layout and cannot shift the page), and the
     dark `bg-band` colour shows underneath while it loads.
- The Arabic alt text and label are awaiting a native read.

**Consequences.** The hero no longer draws the two glows; the photograph replaces them. The faint contour lines stay on
top of the photograph. The scrim
hides most of the photograph on purpose, so it reads as a tinted picture, not as a bright one. A brighter look needs a
darker photograph or a re-measured scrim, not a lower opacity alone.

---

## D-0069 — `lowestPriceMinor` means the cheapest ladder rate, not the list price

**Status:** Proposed on 11 Nov 2026 by Builder 4, branch `claude/real-data-fixes`. Records the API consequence of D-0068.

**Decided.**

- In `SchoolPriceEntry` (search results, the school page, the shortlist and Compare), `lowestPriceMinor` is now the
  cheapest rate the school publishes in that currency and unit: per course `least(list price, ladder minimum)`, then the
  minimum over courses. It used to be the lowest LIST price (the top of each course's ladder). A school whose course lists
  at 295.00 but falls to 230.00 on a long stay now reports 23000, not 29500.
- `tierRange` is unchanged in shape: the cheapest and dearest weekly rate of the lowest-priced course's ladder, null with
  no ladder. Its `minMinor` equals `lowestPriceMinor` whenever it is set.
- The LIST price is still available on each course: `CourseSummary.priceAmountMinor` (and, in the course detail,
  `priceTiers`). Nothing about a course row changed; only the school-level "from" figure did.
- API consumers that read `lowestPriceMinor` as a list price must switch to the course fields. Integer minor units, no
  conversion, as before. Existing API tests that asserted the old figure were updated with their reason in a comment.

**Consequences.** One figure for a school's "from" price across every surface (D-0068). A client that cached the old figure
sees it fall for ladder courses; that is intended.

---

## D-0068 — A course's "from" price is its ladder minimum, and price filters match by range overlap

**Status:** Proposed on 10 Nov 2026 by Builder 4, branch `claude/real-data-fixes`. Supersedes the "Known limitation:
search price filters and sorts use the list price" bullet of D-0064 (that record is otherwise unchanged).

**Decided.**

- `courses.price_amount_minor` stays the LIST price (the top of the ladder). What a course costs "from" is
  `least(list price, min(ladder))`, and "up to" is `greatest(list price, max(ladder))`; both are SQL fragments in
  `src/server/services/course-price-sql.ts`. A course with no ladder is its list price both ways.
- One figure everywhere: the school page header, the search card (`lowestPriceMinor`), the shortlist, the price sort
  and the price filter all use the ladder minimum, so the header cannot say "From 290" while the card says "From 260 to
  290" (real-data QA, items 1 and 2).
- A price filter `[min, max]` matches a course when its `[from, up to]` range overlaps it (`up to >= min` and `from <=
max`), so a window inside a ladder matches although it contains neither end. Price sort uses the ladder minimum for
  both directions. All amounts are integer minor units.
- The school's own `price_note` is shown as plain text (never HTML): visibly above the quote and the Apply button on the
  course page, in the price block of the course header, and as a short line with "more" on course cards.
  An applicant-only programme says so there; the wording is data, not code.
- Display fixes shipped with it: Arabic uses the same currency symbols as English (GBP is "£", not "UK£"); course lists
  are in natural order (shortest first, then names with numbers read as numbers).

**Consequences.** A "max 250 a week" filter now finds a school whose long-stay rate is 195 although its list price is 295. Result totals can rise on existing price-filtered searches; that is intended.

---

## D-0067 — The catalogue load runs inside the Vercel production deploy, with no secret in GitHub

**Status:** Proposed on 6 Nov 2026 by Builder 4, branch `claude/catalogue-load-on-vercel`. Needs the fresh-session
(security) review in `AGENTS.md` section 13 before it merges, and before the owner sets any Vercel variable.

**Decided.**

- `scripts/prepare-database.ts` (the first half of `pnpm vercel-build`) runs the catalogue load **after the migrations and
  only when `VERCEL_ENV=production`**, through `scripts/catalogue-deploy.ts`.
- It runs **iff both** Vercel variables are set: `CATALOGUE_LOAD_APPROVAL` exactly `APPROVE CATALOGUE LOAD` and
  `CATALOGUE_LOAD_SHA256` equal to the sha256 of `data/catalogue/schools.merged.json` in the deployed commit. Anything
  missing or different logs one line, `catalogue load skipped (reason)` (the reason names a variable, never a value), and
  the build carries on: a missing variable never fails a build. The approval is the owner setting the two variables.
- When it runs it applies the file with `--apply --publish --archive-demo` and `--min-published 10`, in the importer's one
  transaction (all or nothing), then a read-only post-check (`SET TRANSACTION READ ONLY`, SELECT only) with the
  file's ready-row count as the expected published count. It reuses every existing guard: the denylist, `--min-published`,
  the file validation, migrations 0024 and 0025 recorded, and the post-check rules.
- An importer failure **fails the build**: the transaction is rolled back and the last working deployment stays live. A
  post-check violation after the commit also fails the build, saying the data is **already live** and pointing to the
  runbook's Rollback.
- **One-shot (security review M1).** Migration 0026 adds a tiny table `catalogue_loads(file_sha256 primary key, loaded_at,
published_count, archived_demo_count)`. The importer inserts the file's row in the SAME transaction as the data
  (`afterApplied` hook), so the row exists iff that file's data was committed. A later deploy that finds the sha256
  recorded logs `catalogue load skipped (this exact file is already loaded)` and writes nothing. Without this, a leftover
  variable would re-publish, overwrite differing fields (including administrators' edits) and re-archive on every deploy,
  undoing any rollback. A changed file has a new sha256 and loads again. A failed import leaves no row.
- **A new fingerprint re-applies the whole file.** With `--publish` every school, course and accommodation row the file
  lists is set back to `published`, differing fields are overwritten (including later administrator edits), and the demo
  schools are re-archived. A school the owner archived is republished if a later reviewed file still lists it. Returning
  to an earlier recorded fingerprint (A, B, A) is skipped as already loaded. The runbook says all of this to the owner.
- **Order and visibility.** The required migrations (0024 to 0026) are checked before the record, so a missing 0026 is a
  plain message, not "relation does not exist". On "already loaded" the read-only post-check still runs and is printed as
  `warning:` lines (never a failure), so a violation after a successful load cannot be hidden by a later skipped deploy.
- **Direct address.** Production needs the direct (unpooled) database address (`DATABASE_URL_UNPOOLED` from the Neon
  integration). A pooled address can leave the advisory lock behind; after the 10-minute wait the build says "Another
  deploy has held the setup lock for too long".
- **Serialised (review L1).** The load takes the same advisory lock as the migrations (`DEPLOY_LOCK_KEY`), so two
  overlapping production builds take turns; the second one finds the record and skips.
- **Errors (review L2).** Opening the connection is inside the same guarded block, closing never hides the result, and
  `prepare-database.ts` prints only the scrubbed message of a load failure, never the error object.
- Every build-log line goes through the same scrubbing as the GitHub workflow's importer log (address, password, user,
  host), and no line names a host.
- `/api/v1/health` also returns `catalogue.publishedSchools` and `catalogue.archivedSchools` (two whole numbers), so the
  result can be checked without a login. A failure to read them never changes the health verdict.

**The reviewed fingerprint.** The sha256 the owner pastes must be computed from the git blob of the commit that will be
deployed: `git show <commit>:data/catalogue/schools.merged.json | sha256sum`. For the file on `main` when this was
written (the 19 verified schools), it is `fc0d38b674ec9d595e0514158003818d177e63574976901979803d149ff84f8d`; the builder
recomputes it at the deployed commit and the reviewer compares. Never run `vercel build --prod` on a laptop while the two
variables exist.

**Why this replaces the Actions route.** No database secret in GitHub at all: that route's safety depended on an
Environment with required reviewers and a main-only branch rule, which this repository's plan does not offer (D-0066
update). Vercel already holds the live `DATABASE_URL` and already runs the migrations in production builds (D-0025), so
nothing new has to be stored anywhere. The owner's approval is two clicks in Vercel, deleted afterwards.

**What it gives up.** There is no dry run on the live database (a dry run executes the writes and rolls back, so it needs
write grants and takes locks; D-0064 forbids it on live). The rehearsals were done on scratch Postgres databases by two
reviewers, with the same file and the same code. The way back is the Neon backup branch the owner cut, named
`before-catalogue-1106`, or archiving the new schools.

**Costs.** Two Vercel variables to add and delete by hand (delete them as soon as the build finishes, whatever the result,
and before any rollback step). The load happens during a build, so it is limited by the build
time. A build log keeps the importer summary (no secrets).

---

## D-0066 — The catalogue load runs as a manually started GitHub Actions workflow

**Status:** Superseded by D-0067 on 6 Nov 2026. The workflow (`.github/workflows/catalogue-load.yml`), its scripts
(`catalogue-load.ts`, `catalogue-target.ts`, `catalogue-postcheck.ts`) and their tests were removed.

It was safe only if its GitHub Environment had Required reviewers and a "main only" Deployment-branch rule. On a private
repository those need GitHub Enterprise, which the owner does not have, so it could never hold production secrets. Its
first run on `main` failed closed with empty secrets and touched nothing. What survives into D-0067: the exact-words
approval, the file-fingerprint check, the read-only post-check and its rules (`scripts/catalogue-postcheck-rules.ts`,
`scripts/catalogue-postcheck-facts.ts`), the strict database-address checks in `scripts/catalogue-import-guard.ts`, and
the secret-scrubbing helper. The secret list this decision once described is gone: **no database secret is ever stored in
GitHub.**

------------------------- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `actions/checkout` | v5 | `fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09` |
| `pnpm/action-setup` | v4 | `b906affcce14559ad1aafd4ab0e942779e9f58b1` (the tag is annotated: this is the commit it points to; its tag object `f40ffcd...` would not work in `uses:`) |
| `actions/setup-node` | v5 | `a0853c24544627f65ddf259abe73b1d18a591444` |
| `actions/upload-artifact` | v4 | `ea165f8d65b6e75b540449e92b4886f43607fa02` |

- Inputs: `mode`, `data_ref` (a full 40-hex commit SHA that is an ancestor of `main` at dispatch: no branch or tag name,
  no network fetch), `approval` (exactly `APPROVE CATALOGUE LOAD`, a typo guard) and `confirm_backup_exists`
  (self-attestation; `yes` for production). Inputs reach scripts only through `env:`. Code always comes from `main` at
  the dispatched commit; `data_ref` supplies only `data/catalogue/schools.merged.json` (size-capped).
- Database addresses must be one plain lower-case DNS name (no IP literal) and may carry only
  `sslmode=require|verify-full|verify-ca` and `channel_binding`; no output names any part of a remote host; the
  importer's own guard enforces this too and refuses the live host in a backup run with or without `--apply`.
- The rules are pure functions in `scripts/catalogue-load-lib.ts` and `scripts/catalogue-import-guard.ts` (unit-tested); a
  static test pins the workflow's safety properties. A backup mode can never point at the live host; production mode
  can only point at it, and also needs the backup secret set, on another host, with 0024 and 0025 recorded.
- Migrations 0024 and 0025 must be recorded before the importer runs. A dry run is only ever run on the backup (D-0064).
- After any apply, `scripts/catalogue-postcheck.ts` runs on a read-only connection (`default_transaction_read_only=on`)
  and in a read-only transaction. It fails the job on a published school without a checked date or source, a denylisted
  school, a published course with no price basis, a demo school still published, an unpublished enrolment fee that is
  not 0, an imported school whose partner status is not public information, or fewer published schools than the file's
  ready rows. It warns on more published schools than the file's, published courses or accommodation of archived demo
  schools (counted), and 'from'/'estimate' prices with no ladder (indicative by design, D-0064). It reports the demo and
  zero-fee counts. A connection refused for an unsupported startup parameter says to use the direct (non-pooled) string.
- A dedicated limited database role (`catalogue_loader`, writes only to the ten catalogue tables) is recommended in the
  runbook, with its exact grants; they were tested on a local Postgres 16, not on Neon.
- A red run after `apply-on-production` means the data is already live; the runbook sends the owner to Rollback and
  prefers archiving over resetting Production to the backup (which discards everything written since).

**Why.** No sandbox can open a Postgres connection to Neon; Actions can. A manual trigger, a protected Environment limited
to `main`, the owner's approval and a reviewed data commit keep a person in the loop for every run.

**Costs.** The owner creates an Environment (with two protection rules) and secrets, deletes the secrets afterwards and
keeps the Environment (deleting it would let a later dispatch auto-create an unprotected one). Logs (90 days) and
artifacts (14 days) stay until the run is deleted. The backup branch holds a full copy of live data and must be deleted
promptly. The workflow cannot be tried before it is on `main`, because GitHub shows "Run workflow" only for workflows on
the default branch; the pure parts and the post-check were run against local databases.

---

## D-0065 — The registration trap is a speed bump, not a gate; the rate limit and the account rules carry the weight

**Status:** Accepted. Amends the honeypot sentence in `AuthService.register` (the rule that "any
value at all" in the hidden field refused the request); supersedes nothing. No migration.

**Why it changed.** Password managers and browser extensions fill hidden fields, so a trap that
refused on any value blocked real people ("The form could not be sent. Reload the page and try
again.", reported by the owner on `/register`).

**The rule now** (`src/server/domain/bot-trap.ts`, used in `AuthService.register`): the request is
refused only when the trap is filled AND the form reports it was open for under 1500 ms
(`bkElapsedMs`), or reports nothing. An empty trap is never refused. The web form names its input
`bk_c9`, tells password managers to skip it, and sends `bkElapsedMs` (measured in the browser)
only when the trap is filled. The API field names `bkTrap` and `bkElapsedMs` are unchanged.

**What this does not do.** `bkElapsedMs` comes from the client, so a script can send a believable
number. The trap therefore stops only the laziest bots and is **not a defence on its own**. It
must not be cited as one.

**What carries the weight** (all unchanged, all in front of or beside the trap):

1. **The per-address registration limit**: 10 new accounts an hour per client address, kept in
   Postgres (`REGISTRATION_LIMIT`, consumed in `src/app/api/v1/auth/register/route.ts` before
   `register` runs), so it holds across instances. It applies whether the trap passes or not.
   Proved by `tests/e2e/legal-and-discovery.spec.ts` ("the registration rate limit still applies
   when the trap passes": ten accounts with a passing, filled trap, the eleventh is a 429).
2. **Same-site writes only** for the API from a browser (`src/proxy.ts`).
3. **Account rules**: a unique email, the password rules, the terms acceptance required by the web
   form, and no role above the four public ones on self-service sign-up.
4. **Sign-in is limited separately** (`SIGN_IN_LIMIT`), so a flood of accounts cannot be turned into
   password guessing.

**Revisit when** registrations show abuse that the address limit does not stop (many addresses):
then add a real challenge (a proof-of-work or an email check before the account is usable), not a
better-hidden field.

---

## D-0063 — The Agent Race Track on the Control Room shows real state only, and never invents activity

**Status:** Accepted, on the branch `claude/control-room-track` (a view only; no migration).

**What it is.** A picture at the top of `/admin/agents`: one lane and one car for each agent
the organisation roster lists (so the count is the data, not a constant). It sits above the
existing overview, approval queue, directory, integration health and activity, which are
unchanged. A "Track | List" switch keeps a plain list of the same states as an alternative.

**What a car's place means.** It is worked out by one pure function, `trackStateOf`
(`src/server/domain/agent-track.ts`), from what the Control Room already knows, and added to
each agent on the roster as `track` (so `GET /api/v1/admin/agent-org` carries it and a mobile
client needs no page): in the **garage** (not connected: planned, in development, implemented
but not switched on, or disabled); at the **start line** (connected, active, nothing running);
**driving** (a run is really running); in the **pit** (an approval is waiting for a person);
under the **red flag** (an administrator paused it, or asked to); **broken down** (its last
run failed); at the **finish flag** (a success in the last 15 minutes). The order is: pit,
red flag, broken, driving, then rest.

**It never invents activity.** The only way to drive is a running run. With the website's
agents off the page says "Agents are off. Nothing is running." and every car stays in the
garage; with them on but none connected it says "No agent has reported yet."

**Blockers are not mapped to cars.** The blocker register names what is affected in free
text, with no link to an agent, so a car cannot honestly be flagged by one. The red flag
means "paused by an administrator". If a blocker is ever linked to an agent in the data, the
mapping can be extended with a test.

**Demo.** An obviously labelled switch, off by default, with a persistent banner ("Demo: not
real activity"). It swaps in invented states for the same cars so the idea can be seen. It is
local to the component: it never calls the API and never writes data, and a test checks it.

**Motion (D-0034).** Cars that are really driving move by one script frame that sets only
`translate` and `opacity`; at most five move at once; it stops when the tab is hidden and does
not start under `prefers-reduced-motion` (cars then stand at fixed places). State changes use
the 320 ms emphasised transition. No new dependency, no canvas, no external asset.

**Direction.** Positions are a fraction of the rail's own width, mirrored by `--bk-flip`, so in
Arabic the track mirrors and cars drive toward the inline end (the left). Latin digits.

**Accessibility.** Every car is a button named with its agent and state; state is also a text
label and an icon, never colour alone; only meaningful changes of the real state (pit, red
flag, broken, finish) are announced; the summary line is a text description of the track.

**Arabic.** The Arabic words are in the house style and are **awaiting a native read**
(`docs/TASKS.md`).

**Cost.** One more roster field and one component. Page load adds one roster query (the
registry list is read twice; accepted as small). Revisit if the agent count grows past what
fits a page.

## D-0064 — Catalogue provenance schema (migration 0024) and a dry-run-by-default importer

**Status:** Proposed on 2 Nov 2026 by Builder 4, branch `claude/catalogue-0024`. Needs the fresh-session review in
`AGENTS.md` section 13 before it merges. (Number chosen to avoid D-0063 on another branch; renumber the unmerged one on collision.)

**Decided.**

- Migration 0024 is **additive only**: nullable columns, defaulted columns and new tables. Nothing is dropped, renamed,
  retyped or made NOT NULL on a populated table (a test reads the SQL file and fails if it ever is).
- A price that declares what it means (`price_basis`: `exact`, `from`, `estimate`) must also carry `price_source_url`
  and `price_checked_on` (CHECK). Legacy rows have a null basis and are untouched. All URLs are https (CHECK).
- Accreditation is three kinds in `school_accreditations`: `quality`, `registration` (needs its number) and
  `claim_unverified` (can never be `verified`). The legacy `schools.accreditations text[]` is filled only from verified
  `quality` rows, so no claim and no government registration reads as accredited.
- Weekly price tiers store only `from_weeks`; a tier runs to the next tier, so tiers cannot overlap or leave a gap.
  Search never reads tiers: `courses.price_amount_minor` stays the list price.
- `partner_status` defaults to `public_information`; the importer never changes it on an existing school.
- `accommodations.price_amount_minor` stays NOT NULL (making it nullable would break API consumers). The importer
  skips unpriced accommodation with a warning. **Open for the owner**: show "price on request" later via a new migration.
- The API adds fields to `SchoolSearchResult`, `SchoolDetailResult`, `CourseSummary`, `AccommodationSummary` and the
  course page's school. A promotion that has ended is not returned. Existing fields did not change.
- The importer (`pnpm db:import-catalogue`): zod-validates, dry run by default (the same writes, then rollback), `--apply`
  to keep them, one transaction, idempotent by slug, only `loadStatus: "ready"` loads. ELS, ILAC, Bellerbys and Embassy
  never load (by slug, name or website host). Demo schools are archived by a fixed slug list and **never deleted**.
  A school an earlier import created and a later file omits is left untouched and named in the summary.
- **Guard.** A local database (`localhost`, `127.0.0.1`, `::1`) needs no ceremony. Any other host needs
  `--allow-remote-host`, `CATALOGUE_IMPORT_ALLOW_REMOTE=1`, `CATALOGUE_PRODUCTION_HOST` naming the live host AND
  `--approval "APPROVE CATALOGUE LOAD"`. A dry run on the live host is refused: it executes writes inside a transaction
  and rolls back, so it needs write grants and takes locks, and is run on the Neon backup branch first.
  `--archive-demo` needs `--publish` and at least `--min-published` (default 10) ready rows.
- **Countries.** The file may carry a `countries` block; missing countries are created, existing ones never altered.
- **Quotes (HIGH finding in review).** `computeQuote` uses the tier ladder when one exists (the tier with the largest
  `from_weeks` at or below the weeks); otherwise the list price. A `from` price with no ladder, or an `estimate`, is
  indicative: it is stored with no total and worded "price to be confirmed by the school".
- **A promotion never changes a quote.** Decided by the prompt writer under the owner's standing delegation
  (2026-11-03), because a promotion's meaning (book-by vs weeks-before) is unknown; the owner may reverse it. The data does not say how an offer applies: "book by the end
  date" and "for weeks before the end date" are different prices, and the file cannot tell them apart. So the quote uses
  the list price or the ladder rate, and the offer is shown only as information ("offer ... until <date>, confirm with
  the school"). Revisit when the school's data states the rule. Promotion end dates are shown as UTC calendar dates.
- **Known limitation: about 38% of real courses have no published enrolment fee** (a figure reported by the prompt
  writer from the catalogue data; not re-counted in this change), so their quotes are indicative: the
  total leaves the fee out, no total is stored on the application, and the school confirms the total.
- **Known limitation (superseded by D-0068): search price filters and sorts use the list price.** `min_price`/`max_price` filters and the
  price sort read `courses.price_amount_minor`, not the cheapest ladder rate. A "max 250 a week" filter therefore hides
  a school whose list price is 295 but whose long-stay rate is 195, and the card shows the range ("From 195 to 295 /
  week") while the school sits where its list price puts it. Changing this touches every price condition in the search
  service (filter, focus, sort, price lines) and is left for its own change.
- **A missing enrolment fee is not a free one.** Migration 0025 adds `courses.enrolment_fee_published` (default true; a
  CHECK requires the stored fee to be 0 when it is false). The importer sets it false when the file has no fee; a genuine
  `0` stays published. The API carries `enrolmentFeePublished`; the course card, course page and quote say "not
  published" in English and Arabic, and a quote that leaves the fee out is indicative (stored with no total).
- **One price component.** `PriceLine` renders exact, from, estimate, ladder range, running offer and checked date.

**Why.** Real schools replace invented ones, and the page must say where each fact came from, when it was checked, and
what it means, without inventing any of it. Deleting the demo schools would fail on applications (RESTRICT) or silently
destroy shortlists and messages (CASCADE).

**Costs.** More columns and five tables; fixtures that build API types gained default fields. A student's own
shortlist _list_ still shows an archived school (only search, sitemap, compare and the API hide it): decide whether to
filter it.

---

## D-0062 — Accepted for the one-administrator MVP: one administrator can propose, approve and apply a price change

**Status:** Accepted by the owner on 24 Oct 2026 (relayed, REPORTED). Not a code change.

**The limit.** The price-proposal flow (D-0049) does not require the person who approves a
change to differ from the person who proposed it, and the database does not require
`decided_by_user_id` to differ from `proposed_by_user_id`. With one administrator, that one
person can propose, approve and apply a change.

**Why it is accepted.** There is one administrator. A second-person rule cannot be met by
anyone yet, and nothing here is reachable by a visitor.

**Trigger to revisit.** The day a second administrator exists, add the rule in the database
(a check that the deciding user is not the proposing user) and in the service, with tests.

---

## D-0061 — An administrator session is a cookie only, and the sitemap follows the launch switch

**Status:** Accepted. Follows a fresh review of the integration branch (findings 7 and 8).

1. **Carrier.** D-0052 said an administrator session has "no bearer-token equivalent", but the
   token read from the cookie would also resolve when sent as `Authorization: Bearer`.
   `AuthService.actorFromCarriers({ cookie, bearer })` now takes the two carriers apart: an
   administrator's session resolves from the cookie only; an ordinary user's bearer token still
   works for a native app (D-0024), and a stale cookie still does not hide it. The two callers
   (`currentActor`, `/api/v1/auth/me`) use it; the permissive `actorFromTokens` was removed.
   Tests: `tests/integration/admin-session-carrier.test.ts`, mutation-checked.
2. **Sitemap.** `/sitemap.xml` returned every page and school while robots.txt and the
   `X-Robots-Tag` header kept the site private. It now follows the same switch (`SITE_INDEXING`
   exactly `on`) and lists nothing otherwise. Tests: `tests/unit/sitemap-indexing.test.ts` and an
   e2e that runs on the default (private) server.

## D-0059 — Agents are off until a setting turns them on; the model has a daily token cap by default

**Status:** Accepted. Amends D-0037 (point 6, "registers itself on first real
use") and D-0046 (point 7, "unset means no cap"); supersedes neither.
**Date:** 2026-10-24

### What was wrong

1. `beginTask()` registered the web app as a runtime the first time any
   in-process agent was used, so one anonymous request to `/advisor` or support
   marked the agent **Connected**. Nothing had switched it on.
2. With a Gemini key and model set, an unset `GEMINI_DAILY_TOKEN_LIMIT` meant no
   cap at all. A failed call, or one whose reply carried no usage figures, was
   stored with no tokens, so it spent without being counted. The check ran
   before the call and the usage was written after it, so parallel calls could
   all pass the check.

### Decision

**A. Off by default, decided in one place.**

1. `AI_AGENTS_ENABLED` (read only in `src/lib/env.ts`) is `false` unless it is
   exactly `true`. Blank counts as unset. Any other value is refused at startup.
2. `beginTask()` in `src/server/services/ai-agent-inprocess.ts` is the only door
   an in-process agent uses to start work. When the setting is off it returns
   `{ ok: false, reason: "disabled" }` **before** it reads or writes anything:
   no `ensurePlanned`, no `registerRuntime`, no execution. Every caller already
   turns a refusal into its own honest wording, so the Sales Advisor (`/advisor`,
   `POST /api/v1/advisor`) and Support answer "switched off right now, you can
   still search every school", call no model, and the Visa, Complaints,
   Admissions and Marketing agents refuse the same way.
3. The background worker uses the same door. An agent-owned job found while the
   setting is off fails at once, **not retryable**, with "Agents are switched
   off: AI_AGENTS_ENABLED is not true." Platform jobs (`agent_key` null) are
   unaffected. So no path connects an agent without the setting; the
   `createAgentReporter().connect` path in `ai-agent-reporter.ts` is for an
   external runtime, has no caller in `src/`, and is left as it is.
4. The Control Room reads `connected` as `implemented` while the setting is off
   (`shownImplementation` in the registry), in the list, the detail, the counts
   and the derived runtime status. The stored row is untouched, so a database
   that was connected by the old behaviour stops claiming it, and turning the
   setting on shows the truth again. `registry.overview().inProcessAgentsEnabled`
   and the "No AI agent is connected yet" notice say why. The configuration
   check raises an `info` finding while it is off.
5. **Why an environment variable and not a Control Room switch.** A switch an
   administrator can flip is another thing that can be flipped by a stolen
   session, and D-0036 already says an administrator cannot mark an agent
   connected. A deployment setting is changed by whoever owns the deployment,
   is visible in review, and needs no migration. A per-agent database setting
   can be added later without changing this door.

**What "mock mode" is.** There is no mock mode outside tests, and this decision
does not add one. With the setting on and no `GEMINI_API_KEY` / `GEMINI_MODEL`,
`configuredModelProvider()` returns `UnavailableProvider`: the advisor still
answers from the catalogue in its templated wording and says "no AI model is
connected" (D-0037 point 3). `MockProvider` exists only for tests, labels itself,
and is injected through the `provider` option. There is no canned-draft mode.

**B. A cap that is always there.**

1. `GEMINI_DAILY_TOKEN_LIMIT` unset or blank means **50,000 tokens per UTC day**
   (`DEFAULT_DAILY_TOKEN_LIMIT`); a valid value replaces it (the 1,000 minimum
   and 1,000,000,000 maximum are unchanged; an invalid value is still refused at
   startup). It applies whenever a provider other than `unavailable` is used,
   which needs a key and a model.
2. **Why 50,000.** An advisor request holds about 2,500 tokens before it runs
   and usually settles near 1,200, so the default allows a few dozen real
   requests a day, enough to try the product and to show it working, and a
   runaway loop or a burst of traffic costs at most that many tokens a day, a
   small fraction of a dollar at any Gemini list price (check Google's page).
   Raising it is one deliberate setting.
3. **Hold, then settle.** Before every provider attempt (the retry is an attempt
   too) the gateway holds the worst case for that call: input characters / 3
   plus the `maxOutputTokens` it asked for (default 800). Check and hold are one
   step. In Postgres `DbUsageStore.reserve` does both under
   `pg_advisory_xact_lock`, in one transaction, released at commit and before the
   model is called, so two requests in any process or instance take turns and
   the second sees the first's hold. If used plus the hold would pass the limit
   the call is **not made** and an `over_budget` row is written. After the call
   the hold is replaced (`settle`) with the provider's figures when it reported
   them, otherwise it stays as the estimate.
4. **A call that failed, timed out, was rejected, or reported no usage keeps its
   estimate.** Spend is never recorded as nothing. The cost column is still
   filled only from tokens the provider reported, never from an estimate.
5. **Overshoot bound.** For tokens actually spent in a UTC day:
   committed spend <= limit + the sum, over calls, of (real input tokens -
   estimated input tokens) where that is positive. Output cannot exceed
   `maxOutputTokens`, which the provider enforces. The input estimate errs high
   for English (about 4 characters a token); it could be low for text that is
   denser than 3 characters a token, so the bound is not zero. It does not grow
   with the number of parallel calls. A process that dies between the hold and
   the settle leaves its hold in place, which over-counts.
6. The Control Room runtime page shows the limit in force and, when it is the
   built-in value, says so and names the variable. The configuration check
   raises an `info` finding in that case.

### Consequences

- **Production behaviour changes on deploy:** the advisor, support and the other
  in-process agents refuse requests, and the scheduled agent jobs fail (not
  retried), until `AI_AGENTS_ENABLED=true` is set. That is the point; the owner
  decides when. The e2e suite and the integration suite set it for themselves
  (`playwright.config.ts`, `vitest.integration.config.ts`); the tests of "off"
  remove it.
- `ai_model_usage.input_tokens` / `output_tokens` hold the provider's figures
  **or the estimate** when none were reported. A row whose outcome is not `ok`
  always holds the estimate. An `ok` row cannot be told from a usage-less one
  without a new column; a migration was judged not worth it for that. A hold in
  flight is written as outcome `unavailable` (the existing constraint has no
  "pending") and is rewritten when the call ends, so for a moment a running call
  shows under "failed"; a crash leaves it there, which is the honest reading.
- A day's limit smaller than one call's hold refuses every call. Under about
  2,500 tokens the advisor never reaches the model.
- Not done: a per-agent limit, a rolling window, a distinct "estimated" marker.

### Amendments after the delta review (25 Oct 2026)

- **M1. Mistyped settings never take the site down.** `AI_AGENTS_ENABLED` is on only for
  exactly `true`; `TRUE`, `1`, `yes`, blank and anything else are off (no error).
  `GEMINI_DAILY_TOKEN_LIMIT` outside 1,000 to 1,000,000,000 or not a whole number (`0`, `abc`,
  `-5`) is treated as unset, so the 50,000 default applies. A person who types `500` meaning
  a very small cap therefore gets 50,000, not 500: say so in `.env.example`, and check the
  runtime page, which shows the limit in force.
- **M2. Thinking tokens are counted.** `candidatesTokenCount` leaves out a thinking model's
  `thoughtsTokenCount`, which is billed as output. The provider adds it, and when the provider's
  own `totalTokenCount` does not equal the parts (or a figure is not a whole number) the usage
  is treated as unreported, so the gateway keeps its worst-case hold instead of settling smaller.
- **L1. One deliberate exception to the gate.** The administrator's "check Gemini" call
  (`ai-integration.service.ts`) does not go through `beginTask`, so `AI_AGENTS_ENABLED` does not
  block it. It is admin-only, asks for 8 output tokens, and still goes through the daily cap.
- **L2. Accepted.** A failing provider spends the day's budget on estimates (a failed call keeps
  its estimate). That is intended: errors must not spend uncounted. An existing test asserts it.
  The cost is that an outage can use the day's allowance without answering anyone.
- **L4.** `AuthService.actorFromToken` takes the carrier as a required argument (D-0061).

## D-0058 — Forms say what is required, show passwords on request, and report mistakes in one place

**Status:** Accepted (builder's decision; the owner may veto). Wave 4 of the front-end polish pass.
Amends nothing; completes D-0035's form rules. Front end only: no schema, API or server rule changed.

**1. Required and optional: one pattern.** Every field in a data-entry form is either required or
marked optional, in words. Optional fields carry a visible, muted "(optional)" / «(اختياري)» after
the label, inside the `<label>`, so it is part of the field's accessible name and not colour. Required
fields carry the native `required` attribute (which a browser and a screen reader already announce;
no redundant `aria-required`) and no mark, and each form opens with one line, `FormNote`: "All fields
are required unless marked optional." This is the "mark the minority" pattern, chosen over an
asterisk because a `*` is a symbol a screen reader may skip or read as "star", means nothing to
someone who has not met the legend, and would have changed every required label that tests and
password managers already find by name. `Input`, `Textarea` and `Select` take `optional={word}`
(the localised word; the ui components have no locale of their own). A unit test reads the source of
every in-scope form and fails when an `Input`/`Textarea`/`Select` has neither `required` nor
`optional`. Search and filter forms (`HeroSearch`, `FilterForm`, `GuidedFinder`, sort) are not
data entry, every control in them is optional by nature, and they carry no marker. Staff tools
under `src/components/admin/` other than admin sign-in and set-up (marketing, pricing, knowledge,
case updates, agent history, the admissions agent) are out of scope for now (follow-up in
`docs/TASKS.md`).

**2. Show password.** `PasswordInput` (client) is an `Input` of `type="password"` with a real
`<button type="button">` at the logical end of the field: `aria-pressed`, a constant accessible name
("Show password", built from the visible word plus the field's own label, never an `aria-label`, so a
test or a person looking a field up by label still finds one control), 44px tall and at least 44px
wide, an eye / eye-off icon that changes shape (not only colour), and the field reserves the room, so
toggling moves nothing. The field is a password until pressed; the value is never in the DOM as text
otherwise. The button is drawn only after hydration (`useHydrated`): with scripts off there is no
dead button and the field is an ordinary password field. Used for sign-in, sign-up, administrator
sign-in and the set-up token. There is no change-password form in the product.

**3. Input hints.** Every `<input>` in a scoped form states `autoComplete` and, for text-like types,
`enterKeyHint`. `next` on a field that is followed by another, `go` on the field that submits, `search`
on a search box. Email: `autoComplete="email"` (`username` on the two sign-in forms, so a password
manager pairs the address with the password, which the HTML standard allows in place of `email`)
and `inputMode="email"`. Passwords: `new-password` on sign-up, `current-password` on sign-in.
Authenticator code: `one-time-code`; `inputMode="numeric"` only where the field takes the six digits
and nothing else (the enrolment confirmation), not on the sign-in code field, which also accepts a
recovery code with letters, and not on the one-time enrolment code or the set-up token (both
`autoComplete="off"`, correct: they are secrets the browser should not store or offer).

**4. One error summary.** When a form refuses to submit because of what was typed, an `ErrorSummary`
appears at the top of the form and takes focus: a `role="alert"`, `tabIndex={-1}` region with a heading
and a list of links, one per invalid field. A link is a real `#field-id` link (it works without a
script) and, with scripts, focuses the field. Each field keeps its own message, `aria-invalid` and
`aria-describedby`. A refusal that is not about one field (wrong password, rate limit, network) stays
in its existing alert and does not take the summary's place. Focus used to go to the first invalid
field; it now goes to the summary, as the owner asked. Forms in scope: sign-up and sign-in,
administrator sign-in and set-up, course application, complaint, support, visa and advisor.

**Not claimed.** No form in the product has a server-rendered error state: every submit is a `fetch`
from a client component, and without scripts a submit does nothing. So the summary is verified without
scripts only as markup (it renders on the server and its links work), not as a no-script error flow;
making one would need a server action or a form-post route, which is a new feature and out of scope.
Real screen readers, Safari, Firefox and real touch devices were not run.

**Costs.** One more block of text above every form. A required field carries no mark of its own, so a
form that mixes the two relies on the "(optional)" being seen. The Arabic strings are proposed, not
approved (`docs/TASKS.md`, native-read list).

---

---

## D-0056 — Arabic voice, glossary and checks

**Status:** Proposed. Not accepted until the owner chooses the voice and a native Saudi reader
signs off (blocker in `docs/TASKS.md`). Amends D-0019 on one point only, the register of the
Arabic copy ("plain, warm Gulf register"); everything else in D-0019 (locale cookie, Western
digits, Gregorian dates, `arabicCount`, `<bdi>` for school text) stands.

**The problem.** An audit of the Arabic in `src/` (66 files, 2,192 strings) found: a Gulf and
Najdi colloquial voice on the public pages and the administrator screens, with one Hijazi word in
a Najdi sentence, three Levantine or Egyptian words, and spoken passives ("انرسل", "اللي
انعطاك"); standard Arabic in the legal pages, so a reader moves between registers; one Arabic word
for two things in seven places (a human education agent and an AI agent are both "الوكيل", and
"المستشار" is both the AI helper and the counsellor; "الرحلة" is both the application path and
the flight; a school claiming its page is "مطالبة", a demand; a school giving an offer uses
"قدّم", the applicant's verb; "enrolled" is "منتظم"; the applicant "المتقدّم" reads as "advanced"
beside level C1); counts written by hand next to a noun in 16 places; the brand in Latin inside
Arabic sentences; and no check that an English string has its Arabic partner outside four sets.

**Decision (proposed).**

1. **Voice: "white Saudi"**: plain standard Arabic, warm second person, no word that belongs to one
   region. Formality is set per surface (buttons, headings, body, errors, legal, visa, payment
   safety, complaints, admin) in `docs/ARABIC_STYLE.md`. One future marker («سـ»), one "you"
   (masculine singular, no gendered participle), one set of punctuation, Western digits,
   Gregorian dates, counts only through `arabicCount()`, the brand always «بريدج نولدج» in Arabic
   text, school names in `<bdi lang="en">`.
2. **One term per concept**, with the rejected alternatives and a status of "proposed" or "needs
   native read", in `docs/ARABIC_GLOSSARY.md`. The seven collisions are decided there. The
   compliance-bound terms (verified, approved, official, guaranteed, partner, accreditation, visa)
   have written rules: nothing the platform cannot back, and Bridge Knowledge is not a government
   authority.
3. **Checks that run on every commit**, all unit tests with no database:
   `tests/unit/arabic-style.test.ts` reads every Arabic string in `src/` (with the TypeScript
   parser) against a banned-word list, a Hijazi-with-Najdi rule, hand-written counts, spelling and
   punctuation, and Latin letters outside an allow-list; `tests/unit/copy-parity.test.ts` holds
   every English / Arabic copy set (35 exported sets, 77 `{ en, ar }` pairs including the ones inside
   components) to identical keys, through one shared helper; `arabic-count.test.ts` covers 1, 2, 3,
   10, 11, 99, 100 and 101. The banned list and allow-list live in `tests/unit/data/arabic-style.ts`
   and are printed into the style guide; the test fails if the two disagree.
4. **Known violations are a debt list that may only shrink.** 487 `[file, text]` pairs break a style
   rule today (`tests/unit/data/arabic-known-violations.ts`) and one parity gap exists
   (`tests/unit/data/copy-parity-known.ts`, `AUTH_COPY.errorByCode`, Arabic-only by design). Each
   test fails when a listed entry no longer holds (delete it) and when a new one appears (fix the
   string). The step that rewrites the Arabic deletes entries; when a list is empty, the list goes.
5. **No string in `src/` was changed.** Rewriting follows a fresh translation review and the native
   read. `docs/ARABIC_INVENTORY.md` lists every departure, with the glossary row that fixes it, and
   lists the legal, privacy, terms, cookies, visa, payment and complaint strings apart for the
   owner's lawyer (their meaning must not change).

**Costs.** The voice moves away from what waves W0 to W10 shipped, so most public strings change
in a later step (339 of the 487). The banned list is one non-native author's reading of dialect
and will be wrong in places; the native reader is expected to move words between "banned" and
"fine", and the data file is the one place that change is made. The matcher skips the search
vocabulary in `complaints.ts`, `knowledge.ts` and `marketing.ts` on purpose. The checks cannot tell
good Arabic from bad: a string with no banned word can still be wrong. `masiratna.com`, `edvoy.com`
and `lsi.edu` could not be reached when this was written; nothing here comes from them, and
`AGENTS.md` section 10 forbids copying their text or design.

**Update, Wave 3 step 4 (2026-10-20). Status unchanged: proposed, pending a native Saudi
reader.** An independent reviewer (not a native reader either) compared every Arabic string with
the English and checked the guide. Consequences, all recorded in the guide, the glossary and the
checks:

- The matcher is split. **ERROR** words (region-only words, spoken passives and futures, spelling
  slips, English leftovers, hand-written counts, gendered participles, reserved-term collisions) are
  enforced against a shrink-only list. **REVIEW** words (اللي، عشان، تقدر، ممكن، لازم، بس، شي،
  مرة ثانية، ما فيه and the colloquial verbs) are Gulf-wide, not errors, are counted and reported, and
  are neither enforced nor rewritten: the native reader may keep or relax them. Moving a word between
  the lists is a one-line change in `tests/unit/data/arabic-style.ts`.
- The guide is corrected (إيه is Najdi/Gulf "yes"; ياخذ is a hamza item; "ما" + a past verb is valid;
  the missed spoken shapes; «لكل أسبوع» is correct; the brand's gender; the complete raw-count list)
  and its section 16 lists what the owner and the lawyer still decide. The masculine default "you",
  the future marker, «رمز التفعيل» against «رمز الإعداد», and «إشعار» against «سياسة» الخصوصية are
  open questions, not decisions.
- The unambiguous class-1 fixes were applied to 239 strings (proposed Arabic, none approved): the
  wrong decimal-places output, counts through `arabicCount()`, the Latin brand, spelling, the glossary
  collisions (claim, offer, enrolled, applicant, path against flight, person against AI agent, staff
  approval against accreditation, the second set of stage names), gendered phrasing, and the
  region-only words in the strings touched. The ERROR list went from 487 to 177 pairs. Legal,
  privacy, visa, payment and complaint texts changed by four spelling edits only, listed with before
  and after in `docs/ARABIC_LAWYER_REVIEW.md`, which also lists where the Arabic and the English say
  different things, for the lawyer to decide. Page `<title>` and metadata strings are Wave 2's and
  are listed there.

## D-0055 — Cursors, selection and interaction states are decided once

**Status:** Accepted
**Date:** 2026-10-19
Wave 1 of the front-end polish pass. Amends nothing; completes D-0035's target
and state rules for the pointer.

### Decision

1. **One base-layer cursor rule** in `src/app/globals.css` (`@layer base`, all in
   `:where()` so it adds no specificity). Pointer for an enabled button,
   `[role=button]`, `[role=tab]`, `[role=menuitem]`, `summary`, `select`,
   `a[href]`, `label[for]`, checkbox, radio, range, file and submit inputs, and a
   label that wraps a checkbox or radio. `not-allowed` for `:disabled` and
   `[aria-disabled=true]`. `progress` for `[aria-busy=true]`, last so it wins on
   a loading Button (which is `aria-disabled` and `aria-busy`). Ordinary text keeps
   `auto`, which the browser draws as the text caret over text. The per-component
   `cursor-pointer` / `disabled:cursor-not-allowed` utilities it replaces were
   removed (16 of the 18 in the source, in 14 files); a unit test fails if one comes back. Kept,
   because they mean something else: `cursor-text` and `cursor-not-allowed` on the
   range field's wrapper label (a label that is not the control), and
   `cursor-text` in `CARD_TEXT_CLASS`.
2. **A loading Button is no longer `pointer-events: none`.** That ignored the click
   and also threw the cursor away. `BusyGuard` (root layout) is one capture-phase
   click listener that swallows a click on a busy button, `[role=button]` or link,
   which also stops the Enter or Space a keyboard turns into a click. The press
   scale skips a busy button (`not-aria-busy`).
3. **Cards keep the whole card clickable and the facts selectable.** The title is
   the link with the stretched overlay; city, summary, facts, accreditations and
   price are raised above it (`CARD_TEXT_CLASS`: `relative z-10 w-fit max-w-full
cursor-text select-text`) and sized to their words, so the click target is the
   rest of the card. `ApplicationCard` is no longer one wrapping link: the title
   is the link, the reference and quoted figure are raised, and the link keeps the
   accessible name it had (`aria-labelledby` over the reference, title, course,
   whose it is, status and unread count, quote). A copy button beside the
   reference copies it and toasts (`CopyReferenceButton`, EN and AR copy keys,
   a failed copy is a `danger` toast).
4. **Form chrome on tokens.** `::selection` is `--bk-sel` on `--bk-sel-ink`, new
   tokens `selection` and `selection-ink` (light and dark, in `tokens.ts` and the
   contrast test); on an ink band it is band text on `band-accent`, and a light
   surface inside a band resets, exactly as `--bk-focus` does. `caret-color` is
   the accent. An autofilled field is held on `--bk-surface` and `--bk-ink`
   (inset fill plus `-webkit-text-fill-color`). `-webkit-tap-highlight-color` is a
   new token `tap-highlight` (the accent at 18%); preflight had set it
   transparent. A disabled input, select or textarea dims (`disabled:opacity-60`)
   and takes the sunken fill (`FIELD_BASE_CLASS`).

### Reason

Tailwind v4's preflight leaves every control on the arrow, so the site gave no
sign that a button, tab, chip or checkbox could be pressed, and a disabled or
working one looked the same as an enabled one. Both cards put the whole card
under a link, so a person could not select a price or copy an application
reference, a common thing to do with an enrolment number. The browser's own
autofill and selection colours were off the palette and, in dark mode, unreadable.

### Cost and limits

- Selecting card text means a click on a price, a city or a fact does not open
  the card; the rest of the card does. That is the trade, and the raised text is
  sized to its words so it is as small a part of the card as it can be.
- The build maps `:-webkit-autofill` onto the standard `:autofill` for its
  browser targets, so the compiled stylesheet has one rule.
- `cursor` over ordinary text is `auto`, not the literal value `text`: the
  computed style is `auto`, drawn as a caret over glyphs.
- Not verified: real screen readers, Safari, Firefox, a real touch device, or
  real browser autofill (a test cannot trigger it; the rule is read instead).

### Review of Wave 1 (a fresh reviewer, real Chromium): four minors fixed

- The copy button is `md` (44px at every pointer). `sm` is 44px only under a
  coarse pointer; the reviewer measured 36px (38px in Arabic, root scale) with a
  mouse at phone width.
- A select inside a busy form shows `progress` (`[aria-busy] select`):
  `SortControl` puts `aria-busy` on its `<form>`.
- A label for a disabled field shows `not-allowed` for all three shapes
  (`label[for]:has(~ input|textarea|select:disabled)`, and the Select wrapper).
- A disabled field's value was 4.49:1 on a white card at 60% opacity; fields now
  dim to 70% (the range field's wrapper too) and the contrast test holds the dimmed
  value to 5:1 in both modes on paper, surface and sunken. A disabled Button keeps
  60% (a button label is exempt and carries its state in the cursor and the dim).
- A date or time field shows the text cursor; its picker button the pointer.

### Accepted trade-offs (the reviewer's, no change)

- The card focus ring is round the title only, on both cards. Recommended:
  accept. A card-wide ring (`has-[a:focus-visible]`) is the owner's decision.
- The text caret over raised card text removes the "this card opens" cue on
  those words; the rest of the card keeps its pointer.
- The selection highlight is 1.45:1 against its background as a shape; the
  selected text itself passes AA (the contrast test holds it).
- A screen reader says the reference twice on an application card: once in the
  link's name (`aria-labelledby`, kept so the name did not change) and once in
  the text beside the copy button.

---

## D-0054 — Production never loads the demo schools

**Status:** Accepted. Amends D-0025 (the production build step), which loaded the demo
catalogue on a brand-new production database.

**The problem.** `scripts/prepare-database.ts` migrated a new production database and then
loaded the 20 invented demo schools into it. Connecting a Production database for the first
time would have put invented schools and prices in front of real families.

**Decision.** The demo catalogue is for development, test and preview only.
`demoCatalogueAllowed()` (`src/lib/env.ts`) is false when `VERCEL_ENV=production`, or when
`NODE_ENV=production` and Vercel does not say it is a preview. Two places enforce it:
`seedCatalogue()` throws before touching the database (so `pnpm db:seed` cannot do it
either), and `prepareDatabase()` does not call it in production. A new production database is
migrated and left with an **empty catalogue**, which the site shows as its honest empty state
("No schools are listed yet"). Real schools come from the real-catalogue work, not from a seed.

**Costs.** A first production deploy shows no schools until some are added. Previews and local
databases are unchanged. Tests: `tests/unit/access-gate.test.ts` (the rule) and
`tests/integration/prepare-database.test.ts` (production database stays empty, preview still
seeds, `seedCatalogue` refuses), each mutation-checked.

---

## D-0053 — A shared-code access gate in front of the whole site in Production until launch

**Status:** Accepted. Complements the noindex switch (`SITE_INDEXING`), which only hides the
site from search engines; it does not stop anyone who has the address.

**Decision.** `src/proxy.ts` runs `checkAccess()` (`src/server/http/access-gate.ts`) before
everything else, the API included. HTTP Basic auth: any username, the password is
`SITE_ACCESS_CODE` (16 or more characters, compared in constant time). `siteAccessGate()`
(`src/lib/env.ts`) decides the mode from the environment:

- **Off** in local development, tests and previews, unless a code is set. The end-to-end server
  (`next start`) opts out with `SITE_ACCESS_GATE=off`.
- **On by default in production.** Production means `VERCEL_ENV=production`; when that variable is
  missing (the project's system variables switched off, or not Vercel at all), a process with
  `NODE_ENV=production` counts as production, so a missing marker closes the site instead of opening
  it. With no usable code it fails **closed**: every request gets 503 and nothing says why.
- A code of 16+ characters turns the gate on in any environment (a preview can be locked too).
- **Opening it is a deliberate act at launch:** `SITE_ACCESS_GATE=off` (the exact value), together
  with `SITE_INDEXING=on`. Any other value of either variable leaves the site closed.
- Only `/api/v1/internal/worker/tick` is exempt, because the scheduler cannot answer a prompt and
  that route checks its own `CRON_SECRET`.

**Costs and limits.** One shared code for the few people who know it, not per-person accounts. It
does not replace sign-in: the administrator sign-in (D-0052) still applies behind it. A native app
that authenticates with a bearer token is also stopped by it until launch (a Bearer header is not
a Basic header, and accepting one would open the gate to anyone). Static build files under
`/_next/static/` are not behind it (they contain no data; the matcher anchors each exclusion, so a
lookalike path is still gated). Brute force of a 16+ character random
code is not practical; there is no per-address limit on code attempts. Verified on a real
production build (curl): no credentials 401, wrong code 401, right code 200, production with no
code 503, the tick route reaches its own check, outside production open.

---

## D-0052 — Administrators sign in separately, with a second step; agency sign-in is paused

**Status:** Accepted. Supersedes the sentence in D-0022 that "no page or route can
make an administrator" (there is now one, for the first administrator only, see 4)
and the unstated rule that administrators use the public `/login`. Builds on
D-0017 (first-party sessions) and D-0024 (bearer tokens). Branch
`claude/admin-sign-in`; migration `0022_admin_sign_in`.
**Date:** 2026-10-17

### Decision

1. **A separate door.** Administrators sign in at `/admin/login`
   (`/api/v1/admin-auth/*`). The public `/login`, `/api/v1/auth/login` and
   `/api/v1/auth/token` never sign an administrator in, and **answer an
   administrator's account exactly as they answer a wrong password** (the same
   401, throttle and timing; a distinct answer would make the public form a way to
   test an administrator's password without the administrator limits, found in
   review). The pointer to `/admin/login` is static copy on the form, shown to
   everyone. A correct password for a _paused agency_ account is the one case that
   still gets its own plain refusal (`agency_paused`). Public registration cannot create one (`admin` is not in
   `PUBLIC_REGISTRATION_ROLES`), and `AuthService.issueSession` itself refuses the
   role. Only `AdminAuthService` makes an administrator session, through
   `session-store.ts`; a static test lists every writer of `sessions`.
2. **Two steps; no session between them.** Email and password create a login
   challenge: 5 minutes, single use, at most 5 wrong codes (a database CHECK and an
   atomic reserve-first UPDATE, so parallel guesses cannot exceed it), stored as a
   SHA-256 hash only. The second step is a TOTP code or a one-time recovery code and
   issues the session. A password change deletes the account's open challenges. A
   code that was just used is named as such (`code_replayed`), not "not valid". A role changed by hand in the database cannot help: an
   administrator's session must carry `sessions.two_factor_at`, which only that
   flow sets.
3. **TOTP is required, not optional.** RFC 6238 (SHA-1, 6 digits, 30 s, +-1 step) on
   `node:crypto`, no dependency. The last accepted step is stored and refused again
   (replay). The secret is 20 random bytes, shown as base32 and an `otpauth://` link
   (no QR library), stored AES-256-GCM (16-byte tag pinned) under a key HKDF-derived
   from `ADMIN_2FA_KEY` (32 bytes, base64, read only in `src/lib/env.ts`, refused if
   it is obviously not random), bound to the user id, with a one-byte key id in
   every blob so a changed key is reported as such. **Without a valid key every
   administrator sign-in refuses, saying so; it never falls back to a password.**
   Ten recovery codes are made at enrolment, shown once, stored as HMAC-SHA-256
   under a second derived key, each spendable once. Optional 2FA was rejected because an
   administrator bypasses every ownership check (D-0022): a stolen or reused
   password must not be enough, and "optional" means the one account that matters
   is the one that skipped it. An administrator with no authenticator is forced
   through enrolment before any session exists, **and enrolment needs a one-time
   enrolment code** that `pnpm admin:promote` and `pnpm admin:reset-2fa` print once
   (100 bits, SHA-256 stored, 24 hours, rate-limited and audited; it is spent when
   enrolment COMPLETES, not when it starts, so an interrupted setup can be retried
   with the same code). A
   password alone cannot enrol; without this whoever knew an unenrolled
   administrator's password could enrol an authenticator first. The bootstrap's
   challenge is authorised by the setup token and needs no code.
4. **First administrator without a database command.** `/admin/bootstrap` works
   only while `ADMIN_BOOTSTRAP_TOKEN` (32+ characters) is set AND no `admin` user
   exists (checked, and the promotion made, in one transaction under
   `pg_advisory_xact_lock`); otherwise a plain 404. It takes the email and password
   of an existing account plus the token (constant-time compare; 5 failed attempts per address per hour,
   reserved atomically before the check and given back on success, so "enter the same
   details again" never counts; the shared allowance of 20 an hour is spent only by
   attempts that had the right token, so a
   stranger cannot use it up; a refused attempt is audited as `bootstrap_failed`,
   unattributed). **The token is single-use:** a successful bootstrap writes a keyed
   fingerprint of it (twelve hex characters of an HMAC under a key HKDF-derived from
   `ADMIN_2FA_KEY`, never the token) on the `bootstrap_used` audit row, and any later
   bootstrap with the same token is refused as 'closed', even if every administrator
   has since been erased; a different token works again. A second, key-independent
   SHA-256 digest of the token is recorded too, so changing `ADMIN_2FA_KEY` does not
   reopen a spent token. **An interrupted first setup resumes without a database
   command:** while the account the bootstrap made has not finished enrolling, the
   same token plus that account's password work again for 24 hours and show the same
   enrolment screen (a new key and new codes if none were saved); once enrolment
   completes, after 24 hours, or if the account was erased, the token is dead. A
   30-minute challenge lifetime for this path was considered and not done: the
   challenge table's CHECK caps a challenge at 10 minutes and changing it needs a
   migration. Remove the token from the host after first use anyway. The
   owner's steps and the exact value formats are in `docs/PRODUCTION_READINESS.md`
   C1. The account becomes an administrator, its sessions end,
   and it goes straight to enrolment; it can use admin pages only after finishing
   enrolment and signing in at `/admin/login`. `pnpm admin:promote` stays as the
   documented fallback and its behaviour is unchanged: a promoted account enrols at
   its first `/admin/login`.
5. **Recovery without email.** Recovery codes. If the phone and the codes are both
   lost, `pnpm admin:reset-2fa <email>` (database access) clears the authenticator
   and codes, ends sessions and writes an audit row; the password is untouched.
   Against production it needs the owner's explicit approval, and the way to make it
   unnecessary is a second administrator.
6. **Hardening.** Counted on FAILURES. Password step: 5 per email _and address_ per
   15 minutes, 20 per address per hour, and an email-wide ceiling of 30 an hour that
   never refuses the right password (so a stranger rotating addresses cannot lock the
   owner out); second step: 5 wrong codes per account _and address_ per 10 minutes, a
   **an account-wide cap of 20 wrong authenticator codes a day across all
   addresses** (see below), and 5 per challenge (so someone who only knows the
   password cannot burn the owner's allowance from another address). Both the
   per-address limit and the cap are reserved atomically BEFORE the code is looked at
   and given back for a right code, so a parallel burst cannot exceed them. A right password is also bounded (20 an
   hour per account and address) and expired challenges are swept on each login. A throttled
   administrator leaves one audit row per 15 minutes. A missing
   account, a wrong password and a non-administrator's correct password are one
   message and cost one scrypt. Administrator sessions end 8 hours after they began
   and after 30 minutes unused, enforced in `actorFromToken` (idle needs
   `last_seen_at` written about once a minute for administrators instead of daily);
   the cookie's `maxAge` is the same 8 hours. `POST /api/v1/admin/auth/password`
   needs the current password and a current authenticator code and ends every
   session. There is deliberately no bearer-token sign-in for administrators.
7. **Audit.** `admin_audit_events` is append-only: a trigger refuses UPDATE and
   DELETE (constraint `admin_audit_events_append_only`; the one allowed change is
   the foreign key nulling `user_id` when an account is deleted) and
   `scripts/sql/app-role.sql` revokes both from the application role; a statement
   trigger refuses TRUNCATE. `user_id` stays ON DELETE SET NULL (erasing an account
   must remain possible; RESTRICT would make an administrator undeletable), so the
   REVOKE is **mandatory** in production, and anonymising rows on erasure by design is
   out of scope. Rows about someone we cannot name carry `attribution =
'unattributed'` and the database requires them to have no user. It holds the
   event, the outcome, the account and a keyed hash prefix of the client address;
   never an address, email, password or code. A role change ends the account's
   sessions (a trigger on `users`), so a demoted-then-promoted account cannot revive
   an old one.
8. **Agency sign-in is paused, reversibly.** `AGENCY_SIGN_IN_ENABLED = false`
   (`src/server/domain/agency-access.ts`) removes `agent` from
   `PUBLIC_REGISTRATION_ROLES`, makes both sign-ins answer a correct agency password
   with 403 `agency_paused` (plain, bilingual), and stops an agency session
   resolving to an actor. Nothing is deleted or revoked: the accounts, profiles,
   `agent_links` and routes stay, and setting the constant to `true` restores all of
   it. Deleting the dormant human-agent code is proposed in `docs/TASKS.md`, not done.

### Reason

Administrators were the only accounts that could do anything to anyone else's
data, and they signed in with a password alone, at the same form as everyone,
with a 30-day session. Each part above removes one way a single leaked or guessed
password becomes control of the platform, using only what the project already has
(Postgres, `node:crypto`), and without email, which does not exist yet.

### Rejected

- **Optional 2FA, or "trusted device" skipping it:** the weakest account decides
  the strength; no.
- **A TOTP or QR library:** the algorithm is thirty lines with published test
  vectors, which the unit tests run; a dependency is a supply-chain surface for an
  admin-only feature. A QR code was left out; the base32 key and `otpauth://` link
  cover manual entry and a phone tapping the link.
- **Email or SMS codes, or magic links:** there is no email provider (BLK-008) and
  SMS is weaker than an authenticator.
- **WebAuthn / passkeys:** better, and a good later addition; not buildable
  without a library and device testing this change cannot do.
- **A bearer token for administrators:** a long-lived token in an app is the
  opposite of an 8-hour, idle-limited session; administration is a web task.
- **One shared bootstrap secret that never expires:** it would be a standing
  backdoor. This one is worthless once any administrator exists.
- **Telling the public form that an account is an administrator's (a distinct 403):**
  it made the form a password oracle outside the administrator limits.
- **Putting the sign-in endpoints under `/api/v1/admin/`:** every route there must
  refuse non-administrators (and a test now proves it), and these are how one
  becomes one.
- **Deleting the human-agent code now:** irreversible, and the owner has not
  approved it.

### Consequences

- Deploying needs `ADMIN_2FA_KEY` (see `.env.example`); until it is set nobody can
  sign in as an administrator. Losing or changing the key makes every stored
  authenticator unreadable (the error says so) and needs `admin:reset-2fa` for each.
- The enrolment code printed by `admin:promote` / `admin:reset-2fa` is a secret for
  24 hours: whoever has it AND the password can enrol an authenticator. Pass it on
  carefully (not in chat history that outlives the day).
- **The account-wide cap is a real block, and a deliberate lock-out trade.** (An
  earlier 300 an hour "ceiling" only changed the error message and is gone.) After 20
  wrong authenticator codes in a day, from any addresses, the authenticator path
  refuses the account, even a correct code, until the fixed 24-hour window (counted
  from the first wrong code) ends. A one-time recovery code still signs in, and
  `pnpm admin:reset-2fa` is the last resort, so the owner is never locked out, but a
  holder of the password can make the owner spend a recovery code a day. Recovery
  codes do not use the cap; a stranger without the password cannot spend it, because
  the code step needs a live challenge. The first refusal is audited as a `throttled`
  row (a new event type would need a migration). Why 20: a sustained guesser at the
  cap gets about 7,300 guesses a year against three valid codes in a million, roughly
  2% a year; the window is fixed, so a burst at a boundary can use up to twice that.
  A successful recovery-code sign-in does not reset the cap.
- **Interrupted first setup and `admin:reset-2fa`:** once an enrolment code has been
  issued for the account after the bootstrap, the token path no longer resumes it;
  the enrolment code (rate-limited, audited) is the only way in.
- **Timing:** an unknown or non-admin address does a comparable one-row write where an
  administrator gets the `password_failed` audit insert. That reduces the difference
  in response time; it is not proven to be zero.
- An administrator's session is cookie-only and lasts at most 8 hours or 30 idle
  minutes. The old `/api/v1/auth/token` route for an administrator is gone.
- The audit fingerprint uses the security log's key: **with `SECURITY_LOG_KEY` unset
  the key is random per process, so fingerprints do not correlate across restarts or
  instances**. Set it.
- The client address comes from `x-real-ip` / `x-forwarded-for`, which are only
  trustworthy behind a proxy that sets them itself (Vercel does). Deployed anywhere
  else, a client can forge them and rotate its own rate-limit keys. A deploy item for
  the owner.
- Missing or changed `ADMIN_2FA_KEY` is a neutral 503 for visitors ("unavailable",
  shown only after the right password); the cause and the remedy
  (`pnpm admin:reset-2fa`) are in the server log.
- Migration number `0022` and this record number `D-0052` may collide with another
  branch's at merge; renumber on merge.
- Agency users with a live session stop resolving to an actor immediately (their
  rows and sessions are kept); other pages still contain agency wording
  (`docs/TASKS.md`).

### Third UI review (2026-10-19)

- An interrupted first administrator who goes to `/admin/login` (not `/admin/bootstrap`)
  reaches the enrolment-code screen, but bootstrap never issued them a code. The
  screen now says so and links back to `/admin/bootstrap` (shown after the right
  password only); the enrolment code is described everywhere (screen, refusal, CLI
  output, docs) as lasting 24 hours and working until setup is finished, which is
  what `spendEnrolmentCode` does (spent on completion), not "works once".
- The bootstrap allowances count failures only (see decision 4): re-entering the same
  details is how an interrupted setup is resumed, and it must not lock the person out.
- Layout and focus fixes only otherwise (column width, role cards, stage headings,
  alert focus, notice focus, Start again, selecting a refused code). No schema change.

### Known limits (reviewed, deliberately not done)

- **M6, a page-level guard on the admin pages beyond `requireAdminPage`:** the API and
  every admin page already refuse server-side; a second layer was skipped. The static
  test lists every admin page.
- **U7 and U9 (UI review, minor), and the footer-link contrast that axe reports only
  while the sticky header overlaps it:** skipped, not security-relevant; the footer
  link is fine when the page is scrolled.
- **Challenge lifetime for first setup:** see decision 4. The 24-hour resume window
  replaces it.
- **Arabic:** no native read has happened; the reviewer's doubtful terms are listed in
  `docs/TASKS.md` and no wording was changed on a guess beyond the two applied earlier.
- **Rate limits by address** rely on a trustworthy `x-forwarded-for` (a deploy item,
  above); locally there may be no address to key on.
- **Preview and Production sharing one database:** an authenticator stored under one
  `ADMIN_2FA_KEY` is unreadable under another; see `docs/PRODUCTION_READINESS.md` C1.

## D-0051 — Agent organisation: departments, a task tree, and recorded decisions, contacts and code changes

**Status:** Accepted. Extends D-0036 (registry), D-0037 (executions and approvals) and
D-0046 (runtime). Design: `handoff/briefs/agent-org-control-plane.md`.
**Date:** 2026-10-15

### Decision

1. **One registry, one event log.** Departments are columns on `ai_agents`
   (`tier`, `department`, `parent_agent_id`, `prohibited_actions`), not a second
   table. Activity stays in `ai_agent_events`; new event types are added to it.
2. **Tiers.** One executive (CEO), six department leads (Marketing, Sales, R&D,
   Finance, Operations, Engineering), and task agents under a lead. The eight
   existing task agents become sub-agents; none is duplicated. The database
   enforces the shape (executive has no parent; a lead's parent is the executive;
   a task agent's parent is in the same department; no cycles).
3. **Tasks form a tree** (`ai_agent_tasks`, `parent_task_id`, depth 0 to 3) with a
   structured plan, an assignee agent, and exactly one creator (an agent or a
   person). A parent cannot be `done` while a child is unfinished (a trigger).
4. **"Thoughts" are structured, never raw reasoning.** A task has a bounded plan;
   `ai_agent_decisions` (append-only) holds a kind, a short summary, the options
   considered, the choice and a bounded rationale; tool calls are the existing
   redacted `tool.*` events. Raw chain-of-thought is not stored or shown.
5. **Contacts are real or not shown as sent.** `ai_agent_contacts` has a `sent`
   status only with a consumed approval, a provider, a provider message id and a
   time (database CHECK). With no provider configured every contact reads
   "drafted, not sent". Recipients are opaque references, never addresses.
6. **Code changes are reported or verified.** `ai_agent_code_changes` records a
   commit or pull request from an Engineering agent, marked `reported` until read
   from GitHub (`verified`). The database refuses an agent-recorded change on
   `main` or `master`. Engineering agents never merge or deploy.
7. **Authority.** Approvals are decided only by a signed-in administrator. An
   agent, the runtime and the CEO agent are refused. The CEO plans and assigns; it
   approves nothing.
8. **Runtime is D-0046's.** A task runs as a job. No 24/7 claim: the worker has
   never run in production (BLK-004).

### Reason

The owner needs one place that shows every agent's work, plans, decisions and
contacts from persisted data. Reusing the registry, events, approvals and queue
keeps one source of truth, and putting invariants in the database means a service
that forgets a rule cannot record a send that did not happen.

### Consequences

- It is a ninth stacked PR: it depends on #30 to #37 and cannot merge before them.
- Nothing is real until agents report: with no activity the room is empty, and
  any demo rows will be labelled and removable (never shown as real).
- Verifying code changes needs a read-only GitHub token (a new blocker).
- The department mapping (Admissions, Pricing, R&D) is a proposal for the owner.
- Arabic strings for the new screens join the native-read list.

### Review fixes (authorisation review of 626d9b8)

An independent review of the services found five holes; each is closed and tested
(`tests/integration/agent-org-authz.test.ts`). **Nothing calls the runtime methods
yet** (no worker reports into them), so 1 to 4 are invariants for the runtime to
come, not live exposure.

1. **A finished task sends nothing.** `recordSend` locks the task (shared) before
   the contact and refuses a terminal one, **and refuses when any ancestor task has
   ended** (the chain is share-locked root first, the order a cancel takes its
   locks), so a grandchild the cancel cascade missed still cannot send. A task that
   ends (cancelled with its subtasks, failed, or done) withdraws its drafted,
   awaiting and approved contacts and their approvals through `withdrawContact`,
   the same code `cancelContact` uses. A contact that fails to send also cancels
   its approval, so a failed contact leaves no live `contact.send` approval.
2. **"Prohibited wins" and the kill switch hold at send time.** `recordSend`
   re-reads the agent inside its transaction (share-locked, so a pause that is
   mid-commit is waited for) and requires `contact.send`
   (permitted and not prohibited) and a running agent, so removing or prohibiting
   the tool, or pausing the agent, after approval blocks the send and leaves the
   approval unspent.
3. **A paused or disabled agent writes no new records.** Chosen rule: it is
   refused `recordDecision`, `draftContact`, `requestContactApproval`,
   `reportCodeChange` and any task move other than failing or cancelling (so
   `running`, `waiting_approval` and `done` are refused). It **can** still move a
   task to `failed` or `cancelled`, withdraw its own draft, and report
   `recordSendFailure`: work must be stoppable and a failure reportable. This
   changes the earlier behaviour in which a paused agent could finish a task as
   `done`. The switch holds **whatever the implementation status**: a planned or
   in-development agent (all the seeded ones are) that is paused, has a pause
   requested, or is disabled is refused too, and so is `consume`. An active agent
   that is not built yet is still let through, as before.
4. **A subtask goes under a task the creator owns, made or oversees**: the
   parent's assignee, the parent's creator, or an ancestor (by `parent_agent_id`)
   of the assignee. The executive and administrators are exempt.
5. **Placements are serialised.** `place()` and the `ai_agents_parent_placement`
   trigger take one advisory lock (`hashtext('bridgeknowledge:agent-hierarchy')`),
   so two concurrent moves (A under B, B under A) cannot both pass. The trigger
   was edited in migration 0023, which had never been applied anywhere shared.
6. **Contacts and approvals (hardening).** The contacts guard requires the named
   approval to be a `contact.send` approval, and a partial unique index on
   `approval_id` (hand-written beside the triggers, not in the Drizzle schema)
   stops one approval authorising two contacts.

**For the worker to come (open design point, found in the second review):**
`recordSend` records a send AFTER the provider delivered it, and spends the
approval in that same step (it calls `consume` itself). So a worker that consumed
the approval first, as the first round of fixes advised, would make `recordSend`
fail (`forbidden`) and leave the contact `approved` with a consumed approval. Do
not follow that advice. Before the worker is built, one of two things has to
change: `recordSend` must accept an approval already consumed for that contact
and execution, or the worker must claim the send in a step that does not spend the
approval. Until then, a cancel that lands between delivery and `recordSend` shows
the contact `cancelled` although the message went out.

Not done on purpose: redacting a code change's `url`/`branch` or a send's
`provider`/`providerMessageId`. The redactor masks a 40-character commit sha, so
it would corrupt a real commit URL, and it masks parts of provider message ids
(for example `<id@mg.example.com>`), which can make two different ids collide on
the unique index. See `docs/TASKS.md`, "Org layer — known limits".

---

## D-0050 — Marketing: drafts a person approves and posts, never published by the platform

**Status:** Accepted. Extends the Marketing agent of D-0036 and the copy rules of
`docs/SECURITY.md`.
**Date:** 2026-10-13

### Decision

1. **The agent writes drafts, nothing else.** Given a published school with a
   published course, it writes a short factual announcement from catalogue data:
   name, city, country, number of courses, and the accreditations **the school
   reports**. Fixed wording, no price, no ranking, no model. Staff can also write
   drafts. Both are rows in `marketing_drafts` with status `draft`.
2. **A draft is not published content.** The states are `draft`, `approved`,
   `published`, `rejected`. `published` only records that a person says they posted
   the approved copy themselves ("I posted this myself"). The platform has no
   email provider, no social account and no website publishing path, and this
   decision adds none (BLK-008, BLK-012).
3. **Approval is refused while the copy breaks a rule**, checked by the server at
   approval time: guarantees, visa promises, counts/ratings/testimonials the
   platform cannot prove, claims of verification or partnership by Bridge
   Knowledge, superlatives, and false urgency, in English and Arabic. The screen
   shows which rule and why. The rules are keyword patterns that err towards
   blocking; a person rewords.
4. **Each step is one guarded `UPDATE ... WHERE status = <expected>`**, so two
   people cannot decide the same draft twice. Approved copy cannot be edited.
   `published` and `rejected` are final.
5. **Administrators only**, for every method. The runtime's system actor is
   refused. History is append-only (`marketing_draft_events`, trigger).
6. **A scheduled check** (`marketing.review-drafts`, every 6 hours) raises a
   low-severity finding for drafts or approved copy waiting over 72 hours. It
   changes none of them.

### Reason

The brief asks Marketing to draft content, to keep campaign drafts apart from
published content, and to require approval before anything public. The design
standard forbids invented social proof, guarantees and authority claims.
Encoding both as server checks means a model, or a tired person, cannot get
non-compliant copy approved by accident.

### Consequences

- Nothing is ever posted or sent by the platform. Sending email needs a provider
  and the `email.send_marketing` approval path, which is not built.
- Four-eyes is not enforced: the same administrator may draft and approve. The
  history records who did each step.
- The keyword rules will both miss clever phrasings and block innocent ones
  (for example the word "leading" in a different sense). They are a safety net,
  not a copy editor.
- Campaign plans, audience segments, A/B variants and performance reporting are
  not built.
- The Arabic wording has had no native read (BLK-013).

**Update, 2026-10-13 (after an independent access-control review).** Items 3
and 4 now hold under concurrency, not only in the service: the approving UPDATE
also requires the exact title and body that passed the rule check (so an edit
that lands in between makes the approval a conflict), and migration 0021 adds a
trigger that refuses any title or body change once a draft is no longer a
`draft`.

---

## D-0049 — Visa Guidance: sourced general information, or an honest "we have none"

**Status:** Accepted. Extends D-0038 (knowledge base) and the Visa agent of D-0036.
**Date:** 2026-10-13

### Decision

1. **It answers only from the knowledge base**, and only from articles that are
   `verified`, `public`, have a key starting `visa-`, and cite an http(s) source
   page. A person verifies (D-0038); the agent can never verify. No model is
   called and nothing is answered from memory.
2. **No matching source is an answer.** The outcome is `no_source`: the page says
   it has no checked source, will not guess, and points the visitor to the
   official authority.
3. **Some questions go to a person with no article shown:** a refusal or
   enforcement matter (refused, rejected, appeal, overstay, deportation) or a
   request for legal advice, in English or Arabic. A general page can mislead
   someone whose case is already specific.
4. **Every answer carries the notice** that this is general information, not
   legal or immigration advice, that Bridge Knowledge is not a government
   authority, and that the official source governs. The notice is produced by the
   server, in the asked language, for all four outcomes.
5. **Nothing personal is kept.** The execution records the question's length and
   which flags fired, not its words.
6. **A daily check** (`visa.review-knowledge`) raises a finding when no
   verified, sourced visa article exists, and another when any was last verified
   more than 180 days ago. It edits no article.
7. **Reachable without the website:** `POST /api/v1/visa/answer` (rate limited
   like support); the `/visa` page is a client of it.

### Reason

The brief asks for verified official sources only, no legal-advice claims, and no
invented sources (BLK-011). Visa rules change and a wrong answer costs a family
a season, so an empty answer with a named official authority is better than a
fluent guess.

### Consequences

- **Today it answers nothing**: no `visa-` articles exist (BLK-011), so every
  ordinary question gets `no_source`, and the daily check will say so. That is the
  correct state until staff add and verify sourced articles in `/admin/knowledge`.
- Matching is the knowledge base's word scoring (D-0038). It is explainable and
  weak: a paraphrase can miss.
- The review patterns are keyword lists, not understanding. They err towards
  handing a question to a person; a misworded refusal could still get an article.
- Document checklists per student, appointments and uploads (the registry's
  `data.upload_sensitive` tool) are not built; sensitive documents are out of scope.
- The Arabic wording has had no native read (BLK-013).

---

## D-0048 — Student Care: a scan that opens care tasks, and people who do the caring

**Status:** Accepted. Extends D-0046 and the Student Care agent of D-0036.
**Date:** 2026-10-13

### Decision

1. **The agent notices; a person acts.** A scheduled scan
   (`student-care.review-journeys`, every 2 hours, through the D-0046 worker)
   reads `application_journey_steps` and opens a **care task** when a step has
   been `blocked` for 3 days or `in_progress` for 7, for applications from
   `submitted` to `confirmed`. Nothing else triggers it.
2. **It contacts nobody and changes no application.** The task carries a
   suggested check-in message in the student's language (`users.preferred_locale`).
   The message is fixed wording per stage and kind with no name and no
   application detail, and promises no outcome. A test pins that the scan leaves
   the application and its steps byte-for-byte as they were. There is no model
   call and no sending path.
3. **Staff close tasks.** An administrator marks a task done or dismisses it, with
   an optional note. The scan also closes a task, as `done` by the system, when
   the step has moved on. Closing is one guarded `UPDATE ... WHERE status =
'open'`, so two people cannot both close it.
4. **At most one open task per step and kind** (partial unique index), so a scan
   every two hours adds nothing new. After a task is closed, a step that stalls
   again opens a new one.
5. **History is append-only** (`care_task_events`, trigger), except the foreign
   key clearing a deleted staff account, as with complaints (D-0039) and price
   changes (D-0047).
6. **Bounded:** 100 new tasks per scan, so a bad day cannot flood staff.

### Reason

The brief asks Student Care to follow up at each stage and escalate urgent
things to a person, and forbids messaging real customers outside approval
controls. No email provider exists (BLK-008). A task queue with a draft gives
staff the follow-up list today and a ready place to attach sending later,
without a pretend integration.

### Consequences

- This is **not** the whole registry description. Travel arrangements and
  check-ins on a schedule of the agent's own are not built; the registry row
  still lists them as planned responsibilities.
- "Stalled" is judged by the step's `updated_at`. A step nobody has ever opened
  has no clock, so a student who never started is not noticed. That is a
  deliberate limit, not an oversight.
- The Arabic wording has had no native read (BLK-013).

---

## D-0047 — Price changes by proposal: approved by a person, applied as one guarded update

**Status:** Accepted. Extends D-0046 and the Pricing and Database agent of D-0036.
**Date:** 2026-10-12

### Decision

1. **A price changes in three steps, each by an administrator:** propose,
   approve, apply. A proposal (`price_change_proposals`) snapshots the course's
   current price and currency, and its own currency is always the course's.
2. **Applying is one guarded `UPDATE` of one column.** It sets
   `courses.price_amount_minor` only `WHERE` the price and currency still equal
   the snapshot. If they moved, the proposal becomes `stale`, says so in its
   history, and nothing is overwritten. This is the only SQL in the platform that
   writes a price.
3. **No agent, job, import or model can reach it.** Every method requires a
   signed-in administrator; the runtime's system actor is refused. The Pricing
   and Database agent's scheduled scan (D-0046) raises findings; it never
   proposes or applies a price.
4. **Money is an integer in the currency's minor unit.** The screen turns what a
   person types into exact minor units using the currency's own exponent (JPY 0,
   SAR 2, KWD 3) and refuses anything not exact. A zero price is refused: it
   means a missing price. A zero current price can be repaired by proposal.
5. **A large change needs a written reason to approve.** More than 25% either way
   (2,500 basis points), or any change from a zero price.
6. **One open proposal per course** (unique partial index), so two people cannot
   race two prices.
7. **History is append-only** (`price_change_events`, trigger), except the foreign
   key clearing a deleted staff account, as with complaints (D-0039).

### Reason

"Require approval for production price changes" and "never let an AI agent make
uncontrolled production data changes" are the brief's own rules. A proposal row
with a compare-and-set apply makes both structural: there is no unapproved path,
and a decision made on a stale price cannot silently overwrite a newer one.

### Consequences

- Four-eyes is **not** enforced: the same administrator may propose, approve and
  apply. For a one-person operator that is the only workable rule; the history
  records who did each step. A second-approver rule can be added later.
- Bulk changes (an import with validation and duplicate detection) are not built;
  each course is a separate proposal.
- The public catalogue shows the new price as soon as it is applied; there is no
  scheduled effective date yet.

---

## D-0046 — A durable agent runtime on Postgres, ticked by a scheduler

**Status:** Accepted. Extends D-0036 and D-0037; supersedes nothing.
**Date:** 2026-10-12

### Decision

1. **The queue is a table.** `ai_agent_jobs` holds what to run, who holds it,
   until when (a lease), and how many times it was tried. A worker claims a job
   under a transaction-scoped advisory lock with `FOR UPDATE SKIP LOCKED`, so the
   concurrency caps (global and per agent, in `ai_runtime_settings`) are exact.
   Nothing about a job lives in a process, a browser or a terminal.
2. **The worker is a function, not a server.** `AgentWorkerService.tick()`
   recovers expired leases, turns due schedules into jobs, then claims and runs
   jobs inside a time budget (45 s, under Vercel's 60 s). It keeps no state
   between ticks, so any scheduler can drive it and any host can kill it.
3. **A scheduler calls one secured route.** `GET /api/v1/internal/worker/tick`
   needs `Authorization: Bearer $CRON_SECRET` (32+ characters, constant-time
   compare) and answers 503 when no secret is set. Two schedulers are provided:
   a GitHub Actions workflow every five minutes, and a daily Vercel cron as a
   fallback that is valid on every Vercel plan. A sub-daily Vercel cron is
   deliberately not used: it can fail a deploy on a plan that forbids it.
4. **Exactly-once per slot, never a burst.** A schedule's due time is its slot;
   a unique index makes a second insert a no-op. After an outage a schedule runs
   once, not once per missed interval. A schedule whose last job is still active
   is not stacked (dedupe key).
5. **Every agent job is also an execution.** The worker opens, reports and
   closes an `ai_agent_executions` row through the existing services, so the
   Control Room shows background work with no second ledger. Platform
   maintenance jobs (`agent_key` null) have no execution.
6. **Findings, not actions.** Scheduled checks are deterministic, call no model,
   change no business record, and write **findings** (`ai_agent_findings`) with
   counts and reference codes as evidence. The same problem is one row,
   counted; a check settles findings that are no longer true; a person's
   dismissal stands.
7. **One model gateway.** Every model call goes through `ModelGateway`: daily
   token budget (`GEMINI_DAILY_TOKEN_LIMIT`), one bounded retry for rate limits
   and timeouts, a usage row per call (`ai_model_usage`, tokens as reported,
   cost only when prices are configured), and validated structured output with
   one corrective retry that never echoes the bad reply. It stores no prompt or
   reply. With no model configured it fails at once and records nothing.
8. **Worker status is derived, and strict.** `never_run`, `healthy` (tick within
   15 minutes), `delayed` (within 2 hours), `stopped`. A once-a-day scheduler
   therefore reads as `stopped` for most of the day, which is true.
9. **A blocker register** (`project_blockers`, BLK-nnn) records what is missing,
   why, what continues, and who must act. Known blockers are seeded once by key;
   afterwards the row is the truth and only an administrator changes it.

### Reason

The agents ran only inside web requests, so nothing happened when nobody visited
the site, and a missing credential or integration was visible only in people's
heads. Vercel has no long-lived process and its Hobby cron runs once a day, so
the smallest honest design is a database queue plus a stateless tick that any
scheduler can call. Reusing the execution ledger avoids a competing event system
(D-0036). Findings keep scheduled work from acting on its own.

### Consequences

- Continuous operation is **not** achieved by this code alone: it needs
  `CRON_SECRET` and a scheduler secret/URL (BLK-004). Until the Control Room
  shows `healthy`, nobody may claim the agents run when no one is using the site.
- GitHub may delay or pause scheduled workflows; the heartbeat makes that visible.
- A handler that ignores its abort signal can keep running after its job is
  recorded as timed out; handlers must check `signal`.
- `ai_model_usage` and finished jobs are pruned by `system.prune-history`
  (30 and 90 days). The app role may delete them; the audit tables of D-0036
  keep their append-only rule.

---

## D-0045 — Scroll-linked movement, and a language switch that does not reload

**Status:** Accepted. Narrows D-0043 (no scroll reveal) without reversing it.
**Date:** 2026-10-11

### Decision

1. **Two scroll-linked effects, and no others.** The contour drawing behind the
   two ink heroes (home, How it works) drifts down slowly as the page scrolls
   away from the top; each journey stage on the homepage draws its accent line
   as it scrolls into view. Both are CSS scroll-driven animations
   (`animation-timeline`), written in `globals.css` under `.bk-drift` and
   `.bk-draw`: no script, no inline style, no timing of their own. They animate
   `transform` only, sit inside `prefers-reduced-motion: no-preference` and an
   `@supports` test, and hide nothing, so they are not the scroll fade-in that
   D-0043 removed. A browser without support, or a visitor who asked for no
   motion, sees the finished page. `tests/unit/scroll-motion.test.ts` pins
   those rules.
2. **Not chosen, so not built:** hover lift on cards, page-to-page transitions,
   and any "appear on scroll".
3. **The language switch changes the language in place.** It used to be a form
   post and a redirect, so every switch was a full reload that lost the scroll
   position and, because the webfonts are `font-display: optional` (D-0035), only
   asked for the new language's fonts after the reload and so drew the first view
   in the fallback face. Now (`src/components/ui/locale-switch.ts`): the new
   language's fonts are requested (also on hover, focus and touch), the server
   is told, the page waits for both (fonts for at most 800 ms), and the server
   components are refreshed in place. Scroll, focus and the address with its
   filters are kept. Any failure falls back to the old form post, and with no
   JavaScript the form works as before. No cross-fade between the two
   languages: mirrored layouts ghost when blended.

### Cost

The two effects need a recent browser (Chrome and Edge now; Safari and Firefox
show the still page). The switch relies on `router.refresh()`, so a page whose
client state depends on the language must take it from props.

---

## D-0044 — Legal pages, consent at registration, and privacy requests

**Status:** Accepted
**Date:** 2026-10-10

### Decision

1. **Three notices, written from the code.** `/privacy`, `/terms` and
   `/cookies`, in English and Arabic, state what is collected, who can see it,
   which two cookies are set and that nothing else is: no analytics, no
   third-party script, no uploads, no payments. `tests/unit/legal-render.test.tsx`
   ties the cookie notice to the cookie names in the code. The notices change
   in the same pull request as any change to what is collected.
2. **No cookie banner, no refund policy.** Both cookies are strictly
   necessary, so there is nothing to consent to; a banner would be a dark
   pattern on a site that sets none. Bridge Knowledge takes no payments (fees
   go to the school), so a refund policy would describe something that does not
   exist. If either changes, so does this.
3. **Consent is a checkbox at registration**, stored as `users.terms_accepted_at`
   plus `users.terms_version` (`LEGAL_VERSION`), the two together or neither (a
   database check). The web form requires it; the API accepts it optionally, so
   a native client with its own consent screen can send it. Under-18 students
   are told to create the account with a parent or guardian; no legal age is
   asserted, because the right one depends on the law that applies.
4. **Privacy requests are recorded, tracked and answered by a person.**
   `data_requests` holds a copy request or a deletion request per person, one
   open request per kind (a partial unique index). Administrators list and
   answer them over the API; the answer is shown on `/account/privacy`. Nothing
   is erased automatically: whether an application a school already holds can
   go is a judgement, not a delete statement.
5. **A honeypot, not a CAPTCHA.** A hidden form field plus the existing rate
   limits. A CAPTCHA means a third-party script on the sign-up page, against the
   cookie and SDK position above. Revisit if abuse appears.

### Not decided here

The controller's name, address, contact email and governing law (the owner's
details, not yet given), a retention schedule, and a legal review. All are on
`docs/TASKS.md` and the notices are incomplete until they are done.

---

## D-0043 — No scroll-reveal and no hover fades; solid header

**Status:** Accepted. Supersedes the scroll-reveal part of D-0034 (items on
`Reveal`); the rest of D-0034 stands. Partly superseded by D-0076 (restrained scroll reveals and
card hover lift).
**Date:** 2026-10-10

### Decision

The owner listed twenty patterns that make a site look generated. Four were
present, and are removed:

1. **`Reveal` (fade-and-rise as a section scrolls into view) is deleted**, with
   its `.bk-reveal` CSS and its two uses (How it works, Why). Content is
   simply there.
2. **Nothing fades on hover.** `Button`, `IconButton` and the save heart
   transition `scale` only (the press, 97%); every hover colour or border
   change, in the header, menus, footer, tabs, chips, pagination and cards,
   happens at once. (An independent review found the first pass had removed it
   from buttons only, which left the nav fading while the buttons snapped.)
   Form fields and selected-state controls keep their short colour change:
   those are focus and selection, not hover.
3. **The sticky header and the section tab strip are solid paper**, not
   translucent with `backdrop-blur`.
4. **No em dash in text a visitor reads** (five strings changed). Code
   comments are unaffected.

Kept, and said so: the **headline word-rise** (`MaskedHeading`) on the home and
How it works H1s is a one-time entrance of the headline, not a scroll fade; it
stays unless the owner says otherwise. The icon set is local SVG traced from
Lucide (ISC) with no icon dependency, in use for functional icons only.

### Rule going forward

None of the twenty patterns ships: no purple-to-blue gradient, gradient text,
emoji in headings, Inter everywhere, coloured-border or glass cards, low
contrast dark mode, three icon boxes in a row, badge above the headline,
Lucide icons everywhere, untouched shadcn, scroll fade-in, cursor-following
beam, hover fades, inconsistent spacing, em dashes, buzzword copy, serif italic
accents, Space Grotesk with Instrument Serif, or grain over a gradient.

### Cost

The motion pass (D-0034) loses its scroll reveal. `tests/e2e/motion.spec.ts`
no longer checks `.bk-reveal`.

---

## D-0041 — Row-level security deferred on purpose; the runtime database role is least-privilege

**Status:** Accepted. Settles D-0008 (Open) as "deferred", not "planned".
**Date:** 2026-10-10

### Decision

1. **Row-level security is not implemented now.** The access rule stays in the
   application layer: `Actor`-based predicates in `src/server/auth/`, one rule
   per question (`canAccessApplication` and its SQL twin
   `visibleApplicationsScope`), checked on every route and covered by unit and
   integration tests.
2. **The compensating control is a least-privilege runtime role**
   (`scripts/sql/app-role.sql`, `docs/DATABASE.md`). The site connects as a role
   that reads and writes rows only. A bug or an injected query can then alter
   data the site can already reach, but cannot drop, create or truncate tables,
   create databases or roles, or reach other databases.
3. **Revisit** RLS when either (a) a second client reaches the database other
   than through `src/server/` (a reporting tool, a direct mobile backend), or
   (b) an access bug is found that a database policy would have contained. RLS
   needs a per-request `SET LOCAL` of the actor on a connection that may be
   pooled; that is a design of its own and should not be rushed in beside other
   work.

### Cost

Access control has one layer. The authorisation reviewer's checklist
(`CLAUDE.md`) remains the control for it. Documentation must not claim RLS.

---

## D-0042 — Request guards: nonce CSP and an Origin check, no CSRF tokens

**Status:** Accepted
**Date:** 2026-10-10

### Decision

1. `src/proxy.ts` sets a Content-Security-Policy with a per-request nonce on
   every page (`script-src 'self' 'nonce-…' 'strict-dynamic'`, no
   `unsafe-inline` or `unsafe-eval` for scripts; `frame-ancestors 'none'`;
   `object-src 'none'`). `style-src-attr 'unsafe-inline'` is allowed because a
   few components set a CSS custom property or a width in a `style` attribute,
   and a style attribute cannot run script. School photographs are third-party
   addresses, so `img-src` allows `https:`.
2. **Cross-site writes to `/api/*` are refused with a 403** in the same file:
   a `POST`, `PUT`, `PATCH` or `DELETE` whose `Origin` is not this site's, or
   which the browser marks `Sec-Fetch-Site: cross-site`. A request with neither
   header (a native app, `curl`) is allowed.
3. **No CSRF tokens.** The session cookie is `SameSite=Lax`, the Origin check
   is the second layer, and the native apps authenticate with a bearer token
   and no cookie (D-0024), which a token scheme would only obstruct.
4. HSTS (`max-age` two years, `includeSubDomains`, no `preload`) is a static
   header in `next.config.ts`. `preload` is a one-way listing for the owner to
   choose once the domain is final.
5. JSON request bodies, and the one form post (the language switch), are
   capped at 64 KiB (`readCappedText`, 413 beyond).
6. The Origin check is unconditional for API writes: it lives in `proxy()`, not
   in the matcher, because a matcher exemption for prefetch requests (the
   `next-router-prefetch` and `purpose` headers) also switched the check off for
   the API (found in review). A write that carries a bearer token and **no
   cookie** is let through whatever its Origin, so an app wrapper (Capacitor,
   Ionic) can call the API; a browser never attaches an Authorization header
   by itself.

### Cost

Every page is rendered per request, because a nonce cannot be baked into a
static page. The layout already read the locale cookie, so no page was static.
A new inline `<script>` in a page needs the nonce (`headers().get("x-nonce")`);
a script loaded by a nonced script is allowed by `strict-dynamic`.

---

## D-0040 — Admissions: drafts for staff, never sent by the platform

**Status:** Accepted
**Date:** 2026-10-11

### Decision

1. **The Admissions agent prepares a draft, nothing more.** Staff name an
   application (`/admin/admissions`, `POST /api/v1/admin/admissions`). The agent reads
   the application and the published catalogue through the shared execution record
   (tools `application.read`, `catalogue.read`, `message.draft`, `ticket.escalate`),
   finds what is missing or conflicting, and writes a plain English enquiry from a
   fixed template. No model.
2. **It states only what the platform holds, and asks the college to confirm
   everything else.** The draft carries catalogue facts labelled as "our records"
   and asks about availability, current entry requirements, fees and next steps. It
   never states a requirement, availability or outcome, and has no student name, date
   of birth or contact: placeholders (`[... staff to add]`) must be replaced before
   approval. Execution records hold only the application reference.
3. **Missing and conflicting facts go to staff.** Flags: no start date, no length of
   stay, age or English level unknown where the course limits them, length of stay,
   age or English level outside what the course lists, start date in the past,
   course or college not published, application withdrawn, rejected or cancelled. A
   flagged enquiry is `needs_info`, with an `escalated` event. Approving it needs a
   written reason.
4. **A named person approves the exact text.** `approved_at` is required by a CHECK;
   a trigger freezes subject and body once approved; editing an approved draft
   withdraws the approval first. One open enquiry per application (unique index).
5. **"Sent" and "response" are staff's words.** `message.send_college` and
   `customer_record.modify` are not in the agent's tools. There is no email
   provider and the database holds no verified college contact address (a school
   has only `website_url`), so there is nothing to send to. When sending is built it
   goes through `runTool` and the approval queue, and verified contacts get their own
   table with a named verifier, as the knowledge base has.
6. **History cannot be edited** (`admissions_events` trigger, with the same
   deleted-staff exception as complaints); deleting an application or a user cascades.
   A paused or disabled agent refuses to prepare, and says so.
7. **Approval is bound to the text that was read.** Approve and "mark sent" quote a
   SHA-256 fingerprint of the stored subject and body and are refused (409) if the text
   changed since the page loaded, so two staff cannot approve each other's unseen edits,
   and a copy taken before a withdraw-edit-re-approve cannot be marked sent. The page
   shows an approved text read-only (withdraw the approval to edit) and will not approve
   while the editor holds unsaved changes.
8. **Facts are re-read at the staff steps.** Approving judges the flags against the
   application and catalogue as they are now, including a `draft_out_of_date` flag when
   the written start, length, course or college no longer match; "mark sent" refuses
   if a new flag appeared after approval. Recheck refreshes flags and never touches
   the text.
9. **The freeze is tighter (migration 0015).** While an approval stands the text cannot
   change whatever else the statement does to `approved_at`; once marked sent the text
   can never change, even after closing; a sent enquiry must keep its approval; the
   subject is one line (a CHECK, plus no control or bidi characters in either field,
   because a subject may be pasted into an email header). A "staff to add" mark is found
   however the brackets or spacing were edited. Error text recorded in the Control Room
   is a fixed message, since a database error can quote the draft it failed to store.

### Not done

Sending (needs an email provider, verified college contacts and a decision on what
personal data a college may be sent), reminders for enquiries nobody answered, an
automatic recheck when the application changes, paging beyond 200, a native Arabic read
of the page text, and a legal review of sharing student details with colleges.

---

## D-0039 — Complaints: classified by fixed rules, answered by a person

**Status:** Accepted
**Date:** 2026-10-10

### Decision

1. **A complaint is a record, not a ticket in a support case.** `complaints`
   (reference `CMP-XXXXXXXX`) and `complaint_events` hold category, severity, flags,
   status, the person's masked words, a staff-only draft reply and the staff reply.
   Support cases are untouched.
2. **Filed only by the person it is about**, signed in, rate limited, and an
   attached application must be one they can already open (a missing and a foreign
   application are both "not found"). Another person's complaint is a 404.
3. **The Complaints Resolution agent** (`complaints`, website text only) classifies
   by plain keyword rules in `src/server/domain/complaints.ts` (English and Arabic:
   safety, legal and fraud words are `urgent`; payment and personal data are `high`;
   conduct and visa `medium`). High and urgent are escalated. It looks for a verified
   policy article and prepares a **draft reply that only staff can see**. No model.
4. **It sends nothing and decides nothing.** Its tools are `complaint.triage`,
   `knowledge.search` and `ticket.escalate`; `message.send_customer` and
   `refund.issue` are not in its list. The customer sees only the reply a staff
   member writes. `resolved` needs a written reply (also a database CHECK).
5. **A complaint is always recorded**, even when the agent is paused or disabled; it
   then has no draft and no execution.
6. **History cannot be edited** (trigger on `complaint_events`), but deletion is left
   possible so removing an account removes its complaints (right to erasure). The one
   update the trigger allows is the foreign key clearing a deleted staff member
   (`actor_user_id` to NULL); an independent review found the first version blocked
   deleting any staff account that had handled a complaint.
7. **Triage matches words, not letters.** A word matches at the start of a word (a
   trailing `$` means the whole word), after folding Arabic diacritics, tatweel,
   Persian letter variants and invisible characters, and allowing Arabic one-letter
   prefixes. "issue" is not "sue", "feel" is not "fee", "منصب" is not "نصب". Safeguarding
   and violence terms, English and Arabic, count as urgent.
8. **Every complaint is filed as `new`**, whatever its severity, so the author's view
   does not reveal how it was ranked; the escalation flag is for staff only.
9. **Unrecognised text fails open.** A complaint the rules do not recognise is ranked
   `medium`, not `low`; an open `new` complaint nobody has opened for two days counts as
   needing attention whatever its rank; staff can correct severity and category (recorded
   as events). The draft reply never says how a complaint was ranked, because the
   customer can see what staff copy from it. Control characters are refused with a 422.
   A second independent review found the Arabic prefixes and spelling variants
   (ة/ه, ى/ي, "بالشرطة", "للمحامي"), self-harm, breach and money wording thin; they were
   extended and tested.
10. **A closed complaint is final**, words included. The first staff member to handle a
    complaint keeps it; a later update does not take it over. The staff list shows open
    complaints before finished ones and says when the 200-row limit cut it off.

### Not done

Found by the independent security review and left open on purpose: staff cannot
correct a wrong severity or category (a keyword miss stays `low`), nothing alerts a
person when a complaint is escalated, there is no age-based escalation, the staff
note and draft text are not kept in the history (only that they changed), and the
list has a 200-row limit with no paging. A paused agent still classifies by the
fixed rules, because that is a rule on the person's own words, not agent work.
Also: retention rules, a staff notification when one arrives, a link from the site header
(`/complaints` is reached by address), a history view on the staff page (the detail
API returns events), and a legal review of how complaints about schools, payments
and personal data must be handled.

---

## D-0038 — Knowledge base and support: verified by a person, handed over by the customer

**Status:** Accepted
**Date:** 2026-10-10

### Decision

1. **Knowledge articles** (`knowledge_articles`, with `knowledge_article_versions`)
   hold what the business has decided is true: an owner, a source (web address or
   note), a kind, an audience (`public` or `internal`), and a verification by a
   **named person**. The database refuses `verified` without a person, a time and
   a source, refuses to change an article's `origin`, and keeps old text (history
   cannot be edited).
2. **AI suggestions are separate.** An agent may only `suggest`: an internal
   draft marked `ai_suggestion`. A person may verify it after reading it; the
   origin stays on the record.
3. **Editing changes the claim.** Changing the text of a verified article makes it
   a draft again and bumps its version; changing only the owner or source does not.
4. **Customers only ever see verified, public articles**, found by a plain,
   explainable score (title words count three, body words one; a threshold decides
   whether to answer). No model decides relevance.
5. **Support cases** are created only by the signed-in person, only by pressing a
   button after being told what is sent, and can attach only an application that
   person could already open. A case is readable by its author and administrators;
   someone else's case is a 404.
6. **The Customer Support agent** (`omnichannel-support`, website text only)
   answers from articles and from the asker's own application status, and says
   when it cannot. It uses no model, sends nothing, and records only the question's
   length and flags, never its text. Visas, payments, refunds, complaints and
   guarantees are sent to a person. Other channels are not built.

### Not done

Retention rules for support cases and agent events, export/deletion of a person's
cases, a staff notification when a case arrives, and a legal review of consent
wording for the target markets.

---

## D-0037 — The Sales Advisor: retrieval first, a model only to reword

**Status:** Accepted
**Date:** 2026-10-09

### Decision

1. **The first real agent is the Sales Advisor**, at `/advisor` and
   `POST /api/v1/advisor`. It takes a structured brief (country, course type,
   English level, budget, weeks, age, start month) and returns a shortlist from
   the **published catalogue** via `SchoolSearchService`. It has two tools only:
   `catalogue.search` and `model.generate`. It cannot send a message, apply,
   book or take payment, and it promises no outcome. Both tools run through the
   execution record, so the Control Room shows each request.
2. **Retrieval decides; a model rewords.** Every school, price and entry level
   is a catalogue fact. A model may only phrase what was retrieved. Its reply is
   **discarded** (`checkNarrative`) if it is not the expected JSON, names a
   school we did not retrieve, contains a number not in the facts (Arabic-Indic
   digits included), or promises acceptance or an outcome. The plain, templated
   wording is then used and the notice says so.
3. **No model is assumed.** `GEMINI_API_KEY` and `GEMINI_MODEL` are both optional.
   Without them the provider is `UnavailableProvider` and the page says "no AI
   model is connected". A mock provider exists for tests and labels itself.
   Configured is not verified: only a stored, successful integration check is.
4. **Money is never converted.** A budget matches only schools pricing in the
   same currency and unit, otherwise the answer is "no match" with how many
   schools there would be without that criterion.
5. **Minimal data in the record.** The free-text goals box is read once to
   notice visas, payments, refunds, complaints, guarantees and application
   status (a person is needed), then dropped: not stored, not sent to a model.
   The execution stores a short summary of the structured brief only.
6. **Connected means it ran.** The advisor's runtime is the web app process; it
   registers itself (`registerRuntime`) on first real use, so the card reads
   "Connected" only after a request has actually run. A paused or disabled
   advisor refuses new requests and says so; an administrator's cancel stops an
   in-flight one at the next checkpoint.
7. **Definition versions.** `ai_agents.definition_version` lets code ship a better
   list of tools or integrations; an older registry row is brought up to date
   once, with an event. (The advisor's list changed in version 2.)

### Not done, on purpose

Sending, applying, booking, human hand-off into a support queue (needs the
support-case table, next), start-date matching (the catalogue holds no intakes),
and any use of the student's identity (anonymous visitors are served).

---

## D-0036 — AI Agent Control Room: derived status, two doors, a spent-once approval

**Status:** Accepted
**Date:** 2026-10-09

### Decision

1. **Namespaced tables.** `ai_agents`, `ai_agent_executions`, `ai_agent_events`,
   `ai_agent_approvals`. "Agent" already means a human advisor role in this
   codebase; the prefix keeps the two apart.
2. **Two statuses, never merged.** Implementation status (`planned`,
   `in_development`, `implemented`, `connected`, `disabled`) is stored.
   Runtime status (`idle`, `running`, `waiting_for_approval`, `succeeded`,
   `failed`, `paused`) is **derived** from executions by `deriveRuntimeStatus`
   and never stored, so it cannot drift from what happened. `connected` is
   earned only when a system runtime registers (`registerRuntime`); an
   administrator cannot set it.
3. **Two doors.** Administrators read, decide approvals and issue controls.
   Only a `system` actor reports activity. No HTTP route builds a system actor,
   so a stolen admin session cannot forge an agent's report and an agent cannot
   approve itself. There is deliberately **no ingestion route** for
   out-of-process agents until machine authentication exists.
4. **The approval gate is one conditional UPDATE.** `status='consumed' WHERE
status='approved' AND expires_at > now() AND execution/action match
RETURNING`. It is spent before the action runs, so a replay or a second
   caller finds nothing. `runTool` is the only safe path; sensitive actions
   (`SENSITIVE_ACTIONS`) need approval whatever an agent's configuration says.
5. **The event log is append-only in Postgres** (trigger). Only
   `actor_user_id` may be nulled (account deletion); a purge needs
   `SET LOCAL bk.allow_event_purge='on'`. Text is redacted
   (`src/server/security/redact.ts`) **before** it is stored.
6. **Controls never overclaim.** Pause becomes `paused` only once in-flight work
   ends (`settlePauseIfIdle`); until then it is `pause_requested`. Disable
   stops new work and says it does not stop accepted work. Cancel of a started
   execution is a request the agent must acknowledge. A retry is a new attempt
   row (max 5).
7. **Live view is polling.** `/api/v1/admin/agent-overview` returns the newest
   event number; the page re-renders only when it moved (15 s, paused in a
   hidden tab, backs off, says "disconnected" after two failures).

### Reason

A dashboard that can show a status nobody earned is worse than none. Deriving
status and gating connection on a real runtime make a calm dashboard mean
"nothing is attached", not "all is well".

### Consequences

Eight planned agents exist as registry rows only. None is connected. The reporter
(`createAgentReporter`) is in-process; running an agent in another process needs
a machine-auth decision first (a new record). The admin `GET` of the registry
upserts the eight planned rows (idempotent). Arabic strings are unreviewed by a
native reader (listed in `docs/TASKS.md`).

---

## D-0035 — Accessibility and performance pass (W9)

**Status:** Accepted
**Date:** 2026-10-07

### Decision

1. **Two target tiers.** Dense controls stay 36px with a mouse (44px on touch);
   primary actions (Close in overlays, week presets, compare remove, header
   actions) are 44px for every pointer, by taking the `md` size.
2. **Axe is a test.** `tests/e2e/a11y.spec.ts` fails on any WCAG 2.2 A or AA
   violation, or best-practice one, on every page and open state in EN and AR,
   light and dark. No rule is disabled.
3. **Inert behind the phone menu**, set by script; the toast region and the
   route announcer are exempt.
4. **Toast live text is split from its buttons**, and danger toasts are capped
   at three.
5. **The language toggle's Arabic word uses the device's Arabic face**, not the
   Plex Arabic webfont: 45 KB less on every English page.
6. **Webfonts are `font-display: optional`, still preloaded.** W8 preloaded the
   Latin faces on English pages and the Arabic faces on Arabic pages, because a
   late webfont re-broke headlines (layout shift 0.2). The browser review of W9
   measured that with W9's own throttle (1.6 Mbps, 150 ms RTT, 4x CPU, cold
   cache) and found the shift still there at some widths (Arabic home at 416 and
   424px 0.225; Arabic course page at 336 to 408px 0.15 to 0.18; English course
   page at 320px 0.17): the files arrive after the first paint and the swap
   re-wraps text, whatever the fallback's metrics, and no metric fits every
   device's Arabic system face. The faces are now declared in `globals.css`
   (not imported as fontsource's CSS) with `font-display: optional`: a face
   that is not there within the browser's short block period is not swapped in
   later; the page keeps its metric-matched fallback and the file is kept for
   the next page. The Arabic faces carry the Arabic `unicode-range`, or an
   English page whose Latin face was late fetched the Arabic files for its
   Latin text. Arabic pages also preload Latin 400 and 600 (digits, Latin words).
   Measured, same throttle, 320 to 440px in 8px steps, home, course page and
   search in both languages: 96 loads, none at or over 0.05 (largest 0.003;
   before: three at 0.15 to 0.23). `tests/e2e/layout-shift.spec.ts` runs that
   sweep. The price: on a first visit over a slow connection the fallback face
   (Arial or the device's Arabic face) is what the page is drawn in; every later
   page uses Plex at once. First paint of the English home page on the throttled
   phone is about 150 to 250 ms later with the preloads than without (measured
   once, W9); that is the cost of fetching the faces early and was kept.
7. **One catalogue read per request** (`readDestinations`, React `cache`).

### Cost

Preload is left out although it is conventional advice; the measurement, not the
convention, decided it. Sheets and dialogs are not lazy-loaded: the whole of
page-specific JavaScript is 6 to 14 KB gzipped on top of a 150 KB framework
floor, so splitting a closed sheet out would save a few KB and add a fetch at
the moment of opening.

---

## D-0034 — The motion pass: same-document, script-applied, token-timed

**Status:** Accepted
**Date:** 2026-10-06

### Decision

Motion is CSS, timed with the three duration tokens and two easing tokens, and
animates `transform`, `translate`, `scale`, `opacity` (and `clip-path` for one
headline). No animation library. Specifically:

1. A filter or sort change on `/schools`, and a click from a school card to its
   page, run inside a same-document View Transition where the browser has one
   and the visitor has not asked for reduced motion
   (`src/lib/view-transition.ts`). Cross-document transitions are not used.
2. `view-transition-name` is set from script, on the elements being morphed,
   for one transition, and removed when it ends. It is never written in a
   stylesheet or in server-rendered markup.
3. The headline reveal (`MaskedHeading`), like `Reveal`, adds its hidden state
   from script, only when an `IntersectionObserver` exists, never under reduced
   motion, and not at all when the script is late (more than 0.4 s into the page).
4. A toast leaves with a transition (120 ms) and is removed afterwards; the same
   toast raised twice is one toast. A dialog or sheet plays its exit before
   `close()`, for as long as its own computed `transition-duration`.
5. `tests/unit/motion-tokens.test.ts` fails the build on a raw duration or
   easing anywhere in `src/`.

### Reason

The first four are what makes a motion pass safe to ship: a transition that can
block a page, leave an element named, or hide content behind a bundle that never
loaded is worse than none. They are written as rules and tested because each one
was either a bug elsewhere in this codebase (hiding in CSS and revealing in JS)
or the way a View Transition fails (a stale name on one element makes the next
transition treat it separately; two elements with one name make it abort).

Cross-document transitions were not adopted. They need a full page load, and
Next's App Router navigates without one, so they would animate only the
no-JavaScript path, and would put a cross-fade on every full load, the language
switch and a sign-out included.

### Consequences

- Exit animation changes when a dialog really closes: `useModalDialog` now
  closes after the exit, and a caller that must act once the page is no longer
  inert (focus, a toast) uses the new `onClosed`. `ClaimDecision` and
  `CourseApply` were changed to; a dialog that its caller unmounts to close has
  no exit.
- A toast cannot be raised from behind a modal. The price-changed toast on a
  course page is therefore raised only when the sheet is not open (the alert
  inside the sheet says it there).
- The how-it-works and homepage headlines are no longer one text node: their
  words are wrapped (`MaskedHeading`), so a test that looks for the title as
  one run of markup has to read the heading's text instead.
- Firefox before 144 and older Safari get the page exactly as it was.

---

## D-0033 — Dark surfaces lifted a second step; two first-viewport decisions

**Status:** Accepted
**Date:** 2026-10-06
Amends D-0031 (dark values of `band`, `band-line`, `surface` and
`surface-sunken` only).

### Decision

In dark mode: `band` `#242B39` (was `#1C222D`), `band-line` `#333C4B` (was
`#2E3542`), `surface` `#171B23` (was `#13161C`), `surface-sunken` `#10141A` (was
`#0F1216`). Light mode and every other token are unchanged.

`text-display` steps down on a phone: `clamp(2.25rem, 6vw, 5.5rem)` (was
`2.75rem` at the low end). The header's "Create account" is an outlined button
on `/` and the solid primary action everywhere else.

### Reason

D-0031 took the dark band to 1.22:1 against paper, which the W7a review
accepted and the W8 brief (carried from the W3 review) put at "about 1.3:1".
At 1.37:1 against paper and 1.30:1 against `surface-sunken` the band reads as a
shape without its border. The cards were the other half: at 1.07:1 against
paper a dark card was held up by its hairline alone, so `surface` moved to 1.13:1
and `surface-sunken` to a step between. Contrast of the working pairs stays
well above AA: ink on band 12.4:1, muted 5.9:1, accent 5.8:1; the control
border 3.5:1 on a card and 3.8:1 on a sunken area (it needs 3:1).

Two solid-cobalt buttons shared the first viewport at 1440 (the header's and the
hero's Search), which breaks "one primary action per screen". The header's is
the one to demote: it is a second path to something the hero already offers.
On a 390x844 phone the 44px display headline took four lines and pushed Search
to 906px; at 36px it is three lines and Search ends at 836px, inside the screen.
Arabic keeps a larger step (`2.4375rem`, 41px after the root scale): the title
is two to three lines long on a phone, and when the webfont arrives late (the
files are preloaded, so only on a slow connection) the fallback face and Plex
Sans Arabic break it differently at some width for every size, and the search
form jumps a line (a layout shift of 0.2). At 2.4375rem that width is 414 to
422px on the machine measured; Search ends at 837px on a 390x844 screen.

### Consequences

- `tests/unit/design-tokens-contrast.test.ts` holds the band to 1.3:1 against
  paper and sunken (was 1.15:1) and dark `surface` to 1.1:1 against paper.
- `text-display` is also used by the not-found numeral and the banner CityCard;
  both are at least as small on a phone as before and read the same.
- A screen of 360px wide still wraps the English headline to four lines and ends
  the Search button at 873px; the 390x844 case is the one decided. The Arabic
  fallback's weight-600 face was set at 93% and was about 17% wider than Plex
  Sans Arabic 600 (DejaVu Sans Bold is about 30% wider; the regular weight
  matched); it is now 79% and within about 1%. The Arabic webfont files are
  preloaded (`layout.tsx`), which is what removes the swap on a normal load: the
  home page has no layout shift at any width from 320 to 440px.

---

## D-0032 — Legacy token aliases removed

**Status:** Accepted
**Date:** 2026-10-06
Completes the migration begun in D-0030.

### Decision

The nine legacy aliases in `@theme inline` are deleted from
`src/app/globals.css`: `--color-primary`, `--color-primary-hover`,
`--color-primary-subtle`, `--color-surface-muted`, `--color-surface-raised`,
`--color-border-subtle`, `--color-ink-inverted`, `--radius-token` and
`--radius-token-lg`. The utilities they generated (`bg-primary`,
`bg-surface-muted`, `border-border-subtle`, `text-ink-inverted`,
`rounded-token`, and the rest) no longer exist. The replacements are
`accent`, `accent-hover`, `accent-subtle`, `surface-sunken`, `surface`, `line`,
`accent-ink`, `rounded-control` and `rounded-card`.

### Reason

D-0030 kept the old names so the whole site could change palette without
editing every component, and said they would go once each page moved. W1 to W7b
moved every page. Nothing under `src/` used an alias any more (W7c found none
left to rewrite), so the block was dead weight with one live risk: a new
component written from memory with `bg-primary` would still compile, in the
wrong system, and no new page would be told.

### Consequences

- The reverse risk is now the one to watch. A utility naming a removed token
  compiles to nothing, with no error, so an element quietly loses its colour or
  radius. `tests/unit/no-legacy-token-aliases.test.ts` scans every file under
  `src/`, comments included, and fails if a removed name appears in a class or
  a custom property.
- The compiled stylesheet no longer carries the rules the aliases generated,
  and holds no `border-radius:--` rule.
- Before and after screenshots of home, schools, school, course, compare,
  how-it-works, login, dashboard and an application, in light and dark at 390
  and 1440 (English), are pixel-identical apart from a randomly generated
  application reference code and anti-aliasing noise of at most one or two
  levels in one channel, which two renders of the same build also show.
- `src/design/tokens.ts` never mirrored the aliases, so it is unchanged.
- Older records are not edited: D-0030 still describes the aliases as they
  were.

---

## D-0031 — The dark ink band is lifted above the page

**Status:** Accepted
**Date:** 2026-10-06
Amends D-0030 (the dark values of `band` and `band-line` only).

### Decision

In dark mode `band` is `#1C222D` (was `#05070A`) and `band-line` is `#2E3542`
(was `#1C2029`). Light mode, every other token and the rule that bands are dark
in both modes are unchanged.

### Reason

D-0030 says bands are "dark in both modes", and in dark mode the page itself is
near-black. At `#05070A` the band was 1.04:1 against paper, so the hero merged
with the header and a new dark panel on a dark page read as a faint shadow
(found in the W7a browser review). "Dark" was kept; "darker than the page" was
never the intent. At `#1C222D` the band is 1.22:1 against paper and 1.14:1
against a card, and band text stays well above AA (ink 13.9:1, muted 6.7:1,
accent 6.6:1).

### Consequences

- `tests/unit/design-tokens-contrast.test.ts` now also holds the band to 1.15:1
  against paper and sunken and its line to 1.2:1 against the band, in both modes.
- City cards (drawn on `band`) read better on a dark page; their edge was
  1.19:1 and is now clearer.
- The `icon.svg` literals hold the light values and are unchanged.

---

## D-0030 — Visual direction: "Ink & Paper"

**Status:** Accepted
**Date:** 2026-09-30
Decided by Yazan. Amends D-0001 and D-0016 (typography and palette).

### Context

The teal identity of D-0016 was always a placeholder chosen to be
inoffensive, and `bridge-design` section 7 was left empty on purpose, waiting
for the human to set a direction. That direction now exists. D-0001 and
D-0016 also both keep a system font stack, which carries the Arabic
fallbacks but gives the product no typographic identity of its own.

### Decision

**Palette.** Warm paper, near-black ink and one cobalt accent. Every colour
has a chosen value in both modes; the full table lives in
`src/design/tokens.ts`, and every pair below is at least 4.5:1.

| Role      | Token                                   | Light                             | Dark                              |
| --------- | --------------------------------------- | --------------------------------- | --------------------------------- |
| Page      | `paper`                                 | `#F6F4EF`                         | `#0B0D11`                         |
| Card      | `surface`                               | `#FFFFFF`                         | `#13161C`                         |
| Sunken    | `surface-sunken`                        | `#EFECE5`                         | `#0F1216`                         |
| Text      | `ink` / `ink-muted`                     | `#0E1116` / `#5A606B`             | `#F1EFEA` / `#A3A8B2`             |
| Hairline  | `line` / `line-strong`                  | `#E2DED5` / `#CFCAC0`             | `#262A33` / `#3A3F4A`             |
| Control   | `control-border`                        | `#87837A`                         | `#6B7180`                         |
| Accent    | `accent` / `accent-hover`               | `#2743E3` / `#1E36C4`             | `#8FA0FF` / `#A9B6FF`             |
| On accent | `accent-ink` / `accent-subtle`          | `#FFFFFF` / `#E8ECFF`             | `#0B0D11` / `#1A2150`             |
| Ink band  | `band` and `band-ink/muted/line/accent` | `#0E1116`                         | `#05070A`                         |
| Status    | `success` / `warning` / `danger`        | `#157347` / `#8A5A00` / `#B42318` | `#5BD08F` / `#F2C063` / `#FF8A80` |

Bands (hero, journey, footer) are dark in both modes. Status colours also
have `-subtle` tints for backgrounds, and the ink on each is measured.

`line` and `line-strong` are decorative separators. `control-border` is the
boundary of a form control and is held to 3:1 against paper, surface and
sunken (WCAG 1.4.11), because a field's fill is 1.1:1 against the page and the
border is the only thing that says "type here". The focus ring is
`--bk-focus`: the accent by default and `band-accent` inside a band, since
cobalt on the ink band is 2.7:1 in light mode. Both are measured in
`tests/unit/design-tokens-contrast.test.ts`. (Added in the W0 fix pass, after
review, before merge; the first table above had no control token and a single
focus colour.)

**Typography.** IBM Plex Sans with IBM Plex Sans Arabic, self-hosted through
`@fontsource` at weights 400, 500 and 600 with `font-display: swap`. This
amends the system-font stance of D-0001 and D-0016: the reasons behind it
(no build-time network fetch, real Arabic coverage) are met by self-hosting a
face that has Arabic, which is exactly the bar `bridge-design` set for a
brand typeface. The system faces stay in the stack as fallback. Arabic pages
scale the root to 106.25% because Plex Sans Arabic sets smaller than the
Latin face.

**Shape and elevation.** Radius `control` 10px, `card` 16px, `panel` 24px and
`pill`. Only two shadows exist, `overlay` and `sheet`, both for things that
float above the page; nothing static gets one.

**Motion.** Durations 120, 200 and 320 ms; easings `standard` and
`emphasised`. Everything stops under `prefers-reduced-motion: reduce`.

**Icons.** A local SVG set traced from Lucide (ISC licence), with no
dependency added.

**Imagery.** No stock photography. Until real photographs exist, schools and
destinations use generated, labelled "city cards". Photographs, when they
arrive, follow the guide in `bridge-design` section 7.

**Amendments to the section 6 bans.**

- An FAQ is allowed on `/how-it-works`. It is still not allowed on the
  homepage.
- A catalogue strip of counts is allowed only when every number is computed
  from the database. A number typed into markup is still an invented number.

**Tokens as source.** `src/design/tokens.ts` is the typed source.
`src/app/globals.css` mirrors it, and `tests/unit/design-tokens-sync.test.ts`
fails the build if they differ. The file has no imports so the values can
later be exported to Swift and Kotlin for the native apps.

### Consequences

- The site pays for its typeface: six small font files (three Latin, three
  Arabic), roughly proportional to the weights used. Weights are held to
  400/500/600 for that reason.
- The old utility names (`bg-primary`, `bg-surface-raised`, `rounded-token`
  and the rest) remain as **legacy aliases** in `@theme inline`, so the whole
  site changes palette at once without component edits. They are removed as
  each page moves to the new names, and all of them by W7. New code must not
  use them.
- `accent` now means cobalt, not the old gold. The legacy `--bk-primary*`
  custom properties stay as references to the accent so the hero WebGL panel
  keeps reading a valid colour until it is redone.
- The old tokens `--bk-text*`, `--bk-border` and `--bk-radius*` are gone;
  nothing outside `globals.css` read them.
- D-0001 and D-0016 are otherwise unchanged. D-0016's teal palette and
  contoured hero are superseded by this record for palette purposes only.

---

## D-0029 — A request's cookie and bearer token are both tried

**Status:** Accepted
**Date:** 2026-09-29
Amends D-0024.

### Decision

- **Both tokens are tried.** A request carrying a session cookie and an
  `Authorization: Bearer` token resolves to the first of them that is a
  live session, cookie first (`AuthService.actorFromTokens`,
  `sessionTokensFromRequest`).
- **Logout revokes every token the request carries.**
- **`POST /api/v1/auth/logout-all` revokes every session on the
  account.**
- **The token response is `Cache-Control: no-store`.**
- **A malformed cookie is treated as no session** instead of causing an
  error.

### Reason

The fifth review found that D-0024's "the cookie wins" let a stale cookie
hide a valid token. A native HTTP client's cookie jar can keep such a
cookie. In that case, logout revoked only the stale one and left the token
live. A lost phone's token could also be revoked only from the phone.

### Consequences

A request that carries two live sessions for different accounts acts as
the cookie's. Only a client that sends both would notice.

---

## D-0028 — The deploy database step seeds only a brand-new database

**Status:** Accepted
**Date:** 2026-09-29
Amends D-0025.

### Decision

- **Seeding.** The demo catalogue is loaded only when no migration had
  ever been applied, checked before migrating. Removing every demo school
  later never brings them back.
- **One deploy at a time.** The whole step runs under a Postgres advisory
  lock, so a second deploy at the same moment waits instead of racing the
  first through the same DDL.
- **Migration connection.** Migrations use the direct URL of the **same**
  provider as the site: `DATABASE_URL` with `DATABASE_URL_UNPOOLED`, or
  `POSTGRES_URL` with `POSTGRES_URL_NON_POOLING`. A leftover from another
  integration can no longer send migrations to a different database.
- **Build-only validation.** That URL is validated only by the build step
  (`migrationDatabaseUrl()`), so a mistyped one fails the build, never the
  running site.

### Reason

The fifth review found four problems with D-0025:

- The demo seed could return after an operator emptied the catalogue.
- Two simultaneous deploys failed on a duplicate type. A test reproduced
  this.
- Migrations and the site could target different databases.
- A build-only variable could break every page.

### Consequences

- A database migrated by hand but never seeded is not seeded by a deploy.
  Run `pnpm db:seed` against it once.

---

## D-0027 — Consent links grant access only while active, and are quiet until accepted

**Status:** Accepted
**Date:** 2026-09-29
Amends D-0023 and D-0026.

### Decision

- **Being recorded is not access.** A parent recorded on an application
  (`parent_user_id`) gets no access from that record.
  `canAccessApplication` grants a parent access only through an active
  guardianship, so revoking a link ends access to every application the
  parent started for the student, not just the ones the student started.
- **The sender sees only accepted links.** The parent or agent who asked
  sees a link only once it is active. Before that, their list looks exactly
  as it would for an email with no student behind it, and the student's
  account id and name are never sent to them.
- **A week between asks.** A declined or ended link cannot be reopened by
  the same parent or agent for 7 days. Asking sooner changes nothing, and
  the answer is the same. A re-request never changes an active link's
  terms.
- **Accept and decline apply only to a pending link.** The condition is in
  the update itself, so a simultaneous withdrawal cannot end in an active
  link.
- **Agents.** An agent can never be the student of its own application.
  The code refuses it, and so does a database constraint
  (`applications_agent_not_student`). The agent's link is share-locked in
  the same transaction that creates the application, so a revoke that
  lands at the same moment still removes the agent from it.

### Reason

The fifth and sixth reviews found all of these, and confirmed each with
tests:

- After a revoke, a parent could still read, message and submit the
  applications they had started.
- The sender's list revealed whether an email belonged to a student, with
  its account id.
- A declined request could be re-sent at once, again and again.
- An agent could apply as itself.
- A revoke racing a create left the agent assigned.

### Consequences

- A parent or agent cannot see or withdraw a pending request. The student
  can decline it, and it lapses from their point of view once declined.
- Registration still reveals whether an email has an account (see
  `docs/SECURITY.md`); these endpoints add nothing to that.

---

## D-0026 — An agent represents a student only with the student's consent

**Status:** Accepted, amended by D-0027
**Date:** 2026-09-29

### Decision

An agent asks to represent a student by the student's email
(`POST /api/v1/agent-links`). The request is an `agent_links` row with
status `pending`. Only the **student** accepts it (then `active`) or
declines it; either side can revoke it.

- **Applying.** With an active link, `ApplicationService.create` lets the
  agent name the student (`studentUserId`). The student becomes the
  subject, and `assigned_agent_user_id` is set to the agent. An agent cannot
  apply without naming a student, and never for one without an active
  link, which is checked on every attempt.
- **Access.** No change to `canAccessApplication`: it already granted the
  assigned agent (role `agent`) access to that one application. An agent's
  list is the applications it is assigned to.
- **Revoking.** Ending the link, by either side, clears
  `assigned_agent_user_id` on all of that student's applications that
  name the agent, in the same transaction. The student keeps the
  applications.
- **Enumeration and rate limit.** The request answers the same whether or
  not the email belongs to a student, and is rate-limited per agent (20
  an hour).

### Reason

Agents could register but do nothing. The consent model already chosen for
parents (D-0023) fits: the student decides who acts for them. A separate
table, not a `guardianships` row, because the grant differs. A guardian
sees all of a child's applications; an agent only the ones it started.
Mixing the two in one table would put that difference in every query that
reads it.

### Consequences

- An agency with several staff works one account at a time: links are per
  agent user, not per agency.
- Agent messages show the agent's name, on the applicant's side of the
  thread.
- A student with several agents sees each one's applications, and each
  agent sees only its own.

---

## D-0025 — Production builds migrate the database and seed an empty catalogue

**Status:** Accepted, amended by D-0028
**Date:** 2026-09-29

### Decision

Vercel builds run `pnpm vercel-build` (set in `vercel.json`):
`scripts/prepare-database.ts`, then `next build`. The first step does the
following:

- **Outside production, it does nothing.** That covers `VERCEL_ENV` other
  than `production`, local builds and CI.
- **In production, a missing database fails the build.** If `DATABASE_URL`
  (or `POSTGRES_URL`) is missing, invalid or a placeholder host such as
  `db.example.com`, the build stops with plain instructions.
- **Otherwise it migrates, then seeds only an empty catalogue.** It applies
  pending migrations with drizzle's migrator, over the direct connection
  (`DATABASE_URL_UNPOOLED` / `POSTGRES_URL_NON_POOLING`) when there is one.
  It loads the demo catalogue only when `schools` is empty.

`src/lib/env.ts` now accepts `POSTGRES_URL` when `DATABASE_URL` is absent,
and refuses hosts reserved for examples (RFC 2606).

### Reason

The first production deploy failed on every page. The only
`DATABASE_URL` in sight was an example value (`db.example.com`), and even
with a real one, the site needed someone to run two commands against the
production database from a laptop. The person deploying is not a
developer. With this change, connecting a database in the Vercel dashboard
and redeploying is the whole procedure.

Failing the build is deliberate: a failed build keeps the last working
deployment live, while a successful build against no database ships a
site that errors on every page.

### Consequences

- **Previews do not migrate.** A preview of a branch with a new migration
  runs against a database that does not have it yet. Accepted: the
  alternative lets an unmerged branch change the production schema.
- **Migrations run before the new code is live.** A migration must not break
  the code still serving. That is already the rule for any
  migrate-then-deploy process.
- **Production shows invented schools until real ones replace them.** The
  demo catalogue is development data, each image labelled as a
  placeholder. Replacing it is a launch blocker in `docs/TASKS.md`. (As
  amended by D-0028, only a brand-new database is ever seeded.)
- `pnpm db:migrate` and `pnpm db:seed` still work by hand, for any other
  host.

---

## D-0024 — Native apps authenticate with a bearer token

**Status:** Accepted, amended by D-0029
**Date:** 2026-09-29

### Decision

`POST /api/v1/auth/token` takes `{ email, password }`, signs in through the
same `AuthService.signIn` as `/api/v1/auth/login`, and returns
`{ token, tokenType: "Bearer", expiresAt, userId, role, preferredLocale }` in
the body. It sets no cookie.

Every `/api/v1/` route then accepts `Authorization: Bearer <token>`:
`sessionTokenFromRequest` (the auth routes) and `currentActor()` (every
other route) read the `bk_session` cookie first and fall back to the header.
`POST /api/v1/auth/logout` with the header revokes that token.

The token is the same opaque session token the cookie carries: one
`sessions` row, stored only as a SHA-256 hash, 30-day expiry, revocable.
There is no second kind of credential.

### Reason

D-0002 promises that a native app needs a client, not a backend rewrite. A
native app has no dependable cookie jar, so until now it could not sign in
at all. Reusing the session token keeps one revocation path, one expiry
rule and one `actorFromToken`, and adds no signing keys to manage.

### Consequences

- **No CSRF exposure is added.** A browser never attaches an
  `Authorization` header on its own, and the API sends no CORS headers, so
  another origin cannot set one.
- **The cookie wins when both are sent.** Only a client sending both is
  affected, and then the browser-managed session is the one the rest of the
  site agrees with.
- **Registration still answers with a cookie only.** A native app registers,
  then calls `/auth/token`. Echoing the token from `/auth/register` would
  put it in reach of page script for every browser sign-up.
- **The token endpoint shares sign-in's per-email rate limit** (D-0021), so
  it is not a second, unthrottled way to guess a password.
- A web page must not use `/auth/token`: a token in page JavaScript is
  readable by any script on the page, which is what `HttpOnly` prevents.
- Not built: refresh tokens, per-device session listing. A token lasts 30
  days like the cookie; an app signs in again when it gets a 401.

---

## D-0023 — A parent links to a student account; the student decides

**Status:** Accepted, amended by D-0027
**Date:** 2026-09-29

### Decision

A parent asks to link to a student by the student's email
(`POST /api/v1/guardianships`). The request is a `guardianships` row with
status `pending`. Only the **student** can accept it (then `active`, with
`verified_by_user_id` set to the student) or decline it. Either side can
revoke an active link. A new request after a revoke starts again as
`pending`.

An active link does three things, through rules that already existed:

- The parent sees the student's applications.
- The parent can apply for the student: `ApplicationService.create` takes
  `studentUserId`, and the child becomes the subject.
- The parent is recorded on those applications as `parentUserId`.

A pending or revoked link grants nothing, because `guardedStudentIds` is
built from active rows only.

The request answers the same whether or not the email belongs to a
student, and it is rate-limited per parent (10 an hour).

### Reason

- The student is the person whose passport, finances and application are
  being opened up, so the student's consent is what makes the link real.
  A parent approving their own claim to a child would be no check at all.
- Consent from the student is the right model for the platform's typical
  user: a young adult studying abroad. For a minor too young to manage an
  account, the parent applies from their own account (still possible, the
  pre-D-0023 behaviour), and no link is needed.
- The identical answer stops the form becoming a way to test which emails
  have accounts.

### Consequences

- A parent does not learn the student's name until the student accepts;
  until then they see only the email they typed.
- Nothing notifies the student of a request yet (no email provider). They
  see it on their dashboard at next sign-in, and the parent is told
  exactly that.
- Agent applications on a student's behalf can reuse this model: a request
  from the agent, accepted by the student. Not built.

---

## D-0022 — School claims need an administrator's approval, superseding D-0018

**Status:** Accepted
**Date:** 2026-09-29
**Supersedes:** D-0018 (school accounts self-claim a listing, no verification)

### Decision

A school account's claim on a listing is a `school_memberships` row with a
`status`: `pending` on registration, `active` once an administrator approves
it, `rejected` if not. Only `active` rows reach an actor's `schoolIds`, the
list every school-side permission reads, so a pending claim grants nothing.

Administrators decide at `/admin/claims`, backed by `SchoolClaimsService`
and `GET/POST /api/v1/admin/school-claims`. A decision can be changed.
Rejecting an active claim revokes access on the account's next request,
because actors are built from memberships per request.

Administrators are made only with `pnpm admin:promote <email>`, run against
the database. It revokes the account's sessions so the role applies at the
next sign-in. No page or route can make an administrator.

Migration `0005` backfills existing memberships as `active` (they were
created under D-0018 and are in use) and makes `pending` the default for
new ones.

### Reason

- Under D-0018 anyone could claim any school. After D-0020 that meant
  writing to applicant families under the school's name, the setup for
  payment-diversion fraud. The independent review and D-0020 both named it
  a launch blocker.
- Email-domain verification would be stronger and cheaper to run, but it
  needs a transactional email provider, which is not chosen yet. Admin
  approval works now, and domain verification can later replace or
  complement it without changing the data model.

### Consequences

- Somebody has to work the queue. A school registering waits until an
  administrator acts, and the school page says so.
- An administrator is told to confirm with the school through its own
  website or admissions office, not through the claiming account. The
  quality of that check is a human process, not something the code can
  enforce.
- The applicant-side payment-safety warning stays. Approval is a check on
  the claim, not on every message.

---

## D-0021 — Rate limiting in Postgres, not memory and not Redis

**Status:** Accepted
**Date:** 2026-09-29

### Decision

Attempt counters live in a `rate_limit_buckets` table (migration `0004`),
updated by one atomic upsert per attempt
(`src/server/security/rate-limit.ts`). Fixed windows. Three limits today:

| Key                | Limit             | Why this key                                  |
| ------------------ | ----------------- | --------------------------------------------- |
| `signin:<email>`   | 8 per 10 minutes  | Credential stuffing targets an account        |
| `register:<ip>`    | 10 per hour       | Account creation has no account to key on     |
| `message:<userId>` | 30 per 10 minutes | A signed-in sender flooding a school's thread |

Registration is counted per client address only when the platform reports
one (`x-real-ip`, then the first `x-forwarded-for` entry). Vercel sets and
overwrites both. A loopback address is not counted: Next's own server
reports 127.0.0.1 for local connections, which put every local
registration in one bucket and locked out the e2e suite.

### Reason

- The in-memory limiter (D-0017) reset on every deploy and was one per
  serverless instance, so the real limit was the stated one times the
  number of instances.
- Postgres is already there. Redis would be a second service to run,
  secure and pay for, for a load a single indexed upsert handles.
- One statement, not read-then-write, so simultaneous attempts on different
  instances cannot both slip under the limit (tested: 20 concurrent
  attempts against a limit of 5 let exactly 5 through).

### Consequences

- Each limited request costs one extra round trip to Postgres.
- Expired rows are swept opportunistically (about one call in a hundred), so
  no scheduled job is needed.
- Anywhere other than Vercel, `x-forwarded-for` may be client-controlled.
  Before hosting elsewhere, make `clientIp` read only headers that platform
  sets.
- Search and the other public reads are not limited. They are cheap and
  cacheable, and an abuse limit belongs at the edge.

---

## D-0020 — Application messages follow application access, one thread per application

**Status:** Accepted
**Date:** 2026-09-28

### Decision

Each application has at most one message thread, a `conversations` row
created when the first message is sent. A unique index on
`conversations.application_id` enforces this (migration `0003`), so two
first messages sent together cannot fork the thread.

Whoever may **read** the application may read and write its thread (so
the school only once the application has been submitted; a draft, even a
cancelled one, is the applicant's alone):
`canAccessApplication(actor, application, "read")` in
`src/server/auth/application-access.ts`, the one predicate already used for
applications. That means the applicant, a named or active-guardian parent,
the assigned agent, and staff of that school. Everyone else gets "not
found", so a guessed id does not confirm the application exists.

`conversation_participants` records who has written and when they last
read. On an application thread it grants nothing.

The school side is shown as the school's name, never the staff member's.

### Reason

- The schema comment on `conversations` anticipated explicit participation
  ("being a school user does not grant access to every thread"). For an
  application thread that would be a second, separately maintained answer
  to "who may see this application", and the two answers would drift.
  CLAUDE.md asks for one predicate per question.
- The family is corresponding with the school as an institution. A staff
  member's personal name is theirs to share.

### Consequences

- **This widens D-0018's gap.** School accounts are self-claimed and
  unverified, so an account that claimed a listing can now _write_ to
  families under the school's name, not only read and move applications.
  The obvious abuse is sending new payment instructions. Until school
  accounts are verified, the applicant's view of every thread carries a
  standing payment-safety warning. D-0022 has since put claims behind an
  administrator's approval. (Found in independent review.)
- A thread not tied to an application (a general enquiry to a school) is
  still possible in the schema, and would need its own rule. None exists yet.
- There are no notifications. The UI says so: a message is seen the next
  time the other side opens the application.
- Unread counts come from `last_read_at`, set on send and by
  `POST …/messages/read` (the thread calls it when shown). "Unread" means
  from the other side, so a colleague's reply is not new to a school.

---

## D-0019 — Homepage structure from two reference sites, and Arabic via a locale cookie

**Status:** Accepted
**Date:** 2026-09-28

### Decision

**Structure.** The homepage follows two references the human developer
chose: masiratna.com (an Arabic-first consultancy for Gulf students) and
lsi.edu (an English-school chain). Taken from them: a language toggle with
full right-to-left layout; destination and course mega-menus; a get-started
search with course type; a destination explorer with country tabs and
"courses from" prices; a numbered journey timeline; an FAQ accordion; and a
closing call-to-action band. Every one is fed from the live catalogue.

Refused from both, regardless of source: student and partner counts,
recommendation percentages, testimonials, partner logos, phone or WhatsApp
numbers, and photography. `docs/SECURITY.md` forbids the first five as
unverifiable social proof, and the photography is theirs.

**Locale.** The language is a `bk_locale` cookie, set by
`POST /api/v1/preferences/locale`. The route takes JSON (what an app would
send) or a plain form post (the header toggle, which then works without
JavaScript). For a signed-in user the choice is also written to
`users.preferred_locale`, which registration fills with the language the
visitor was using and sign-in copies back into the cookie, so the language
follows the account to a new browser. With no cookie, a browser whose first
`Accept-Language` is Arabic gets Arabic, and everything else gets English.
The choice lives in one pure function, `resolveLocale` in
`src/server/domain/locale.ts`. The root layout sets `<html lang dir>` from
it.

### Reason

- The audience is in the Gulf. Masiratna leads in Arabic for that reason,
  and `docs/TASKS.md` has listed "Arabic, RTL, dynamic `<html dir>`" as a
  core requirement since the first commit.
- A cookie rather than a `/ar/...` path prefix. A path prefix would mean
  moving every route under a `[locale]` segment, which would break every
  existing link and test for no user-visible gain yet. A cookie reverses
  cleanly if search-engine indexing of Arabic pages ever needs URLs; that
  would be a new decision.
- A real API route, not a server action, because the mobile app has to be
  able to set the same preference (CLAUDE.md: "Could an Android app call
  this?").

### Consequences

- Translation is page by page. A page not yet translated marks its own
  `<main lang="en" dir="ltr">`, so English text never renders right-aligned
  inside an Arabic page. Every page is now translated (2026-09-29).
- Copy lives in typed per-surface dictionaries (`home-copy.ts`,
  `site-copy.ts`) checked with `satisfies Record<Locale, …>`, so a string
  without its Arabic partner fails `pnpm typecheck`.
- Arabic copy follows the `saudi-arabic-writing` skill: plain, warm Gulf
  register, no em dashes.
- Arabic uses Western digits and the Gregorian calendar
  (`ar-SA-u-ca-gregory-nu-latn` in `intlLocale`). Chromium formats plain
  `ar-SA` dates on the Hijri calendar, which put "18 ربيع الآخر" beside
  Gregorian course dates; every date this product handles is Gregorian. Plain
  `ar-SA` put Arabic-Indic digits in prices beside Western digits in counts
  and years on the same card; Western digits are the norm in Saudi digital
  products. Counts go through `arabicCount` (`src/lib/arabic-count.ts`),
  because Arabic noun forms change with the number.
- School-written content (names, summaries) is usually English. Inside an
  Arabic page it sits in `<bdi>`, so its punctuation stays with its own
  sentence.
- Every page now reads a cookie, so none can be statically prerendered. All
  were already dynamic apart from `/_not-found`.

---

## D-0018 — School accounts self-claim a listing; no verification step

**Status:** Superseded by D-0022
**Date:** 2026-09-26

### Decision

Registering with role `school` requires picking an existing published
school (`schoolId`), and the account is attached to it immediately via
`school_memberships` — no administrator approval, no verification that the
account actually belongs to that school. Any number of accounts may claim
the same school (the unique index is on `(schoolId, userId)`, not on
`schoolId` alone), because a real admissions team is more than one person.

### Reason

There is no school-onboarding process anywhere in this system yet, and every
school in the catalogue is invented development data (`scripts/seed.ts`) —
so "verify this account represents the real Bayfront School of English"
is not a question that currently has an answer to check against. Building a
verification flow now would be verifying a claim about a fictional business.

### Consequences

- **Anyone who registers as `school` can act on behalf of any published
  school in the catalogue.** This is a real gap, not a hidden one: it must
  close before a real school's data or a real applicant's application could
  be exposed to it. The fix is an admin-mediated approval step once real
  schools exist to verify against — a new decision when that happens, not a
  quiet change to this one.
- Everything downstream of the claim is unaffected by how the claim was
  made: `canAdministerSchool` and every authorisation check built on it
  already require a `school_memberships` row and check nothing about how
  that row was created. Replacing self-claim with an approved-invite flow
  later changes only how the row gets inserted.
- Draft (unpublished) schools cannot be claimed, so a self-claim cannot be
  used to probe for a school that is not yet public — the same reasoning
  D-0011's successor already applies to authentication generally.

---

## D-0017 — First-party session authentication, superseding D-0011

**Status:** Accepted
**Date:** 2026-09-25
**Supersedes:** D-0011 (Better Auth, self-hosted)

### Decision

Authentication is built in this repository: scrypt password hashing from
Node's standard library, opaque random session tokens stored as SHA-256
hashes in a `sessions` table, and an httpOnly `SameSite=Lax` cookie.
`AuthService.actorFromToken()` is the single place a request becomes an
`Actor`.

D-0011 chose Better Auth. That decision is superseded, not ignored.

### Reason

Better Auth brings its own user, account and session tables. This codebase
already has `users`, four profile tables, `school_memberships` and
`guardianships`, and an `Actor` model whose authorisation rules are built on
them and already unit-tested. Adopting Better Auth means either running two
user tables and keeping them in sync, or bending its schema onto ours — and
the sync bug in the first option is a security bug, because `Actor` is what
every authorisation predicate reads.

What is actually needed is small and entirely in the standard library:

- **scrypt** for password hashing — memory-hard by design, already in
  `node:crypto`. Cost parameters are stored with each hash so they can be
  raised without locking anyone out, and a hash is upgraded on the next
  successful sign-in.
- **`randomBytes(32)`** for session tokens. A 256-bit random value is not
  guessable; only its SHA-256 hash is stored, so a dump of `sessions` lets
  nobody sign in as anybody.
- **`timingSafeEqual`** for comparisons.

No cryptography is being invented here. The pieces that are genuinely easy to
get wrong are the KDF, the RNG and the comparison, and all three are called
directly from the standard library rather than reimplemented.

### Consequences

- One user table. `Actor` is built from the rows that already govern
  authorisation, so there is no second source of truth to drift.
- Sessions are revocable immediately — a suspended or soft-deleted account
  loses access on its next request rather than when its token expires. A
  stateless JWT would need a denylist, which is this table with extra steps.
- Passwords live in `user_credentials`, not `users`, so the row read on every
  authorised request cannot carry a hash into a log or a response.
- Email/password only. OAuth and passkeys are not built. If either becomes a
  requirement, reconsider a library then — that is a new decision, not a
  reversal of this one.

### Known gaps, deliberately recorded rather than hidden

1. **Email verification is not enforced.** No mail is sent anywhere in this
   system, so an account that had to verify an address could never be used.
   Registration therefore creates `status: active`. This flips to
   `pending_verification` the day mail is wired up, and that is a
   prerequisite for any real deployment.
2. **The sign-in throttle is in-process.** It is a `Map` in one Node process:
   it resets on deploy and does not coordinate across replicas. It slows
   opportunistic credential stuffing; it is not a defence against a
   distributed attack. A shared store is required before production.
3. **No password reset flow.** Also blocked on mail delivery.
4. **`secure` on the session cookie is set only outside development**, because
   local development is plain HTTP and a cookie that never sets is a login
   that silently never works.

None of these block the current goal — a working product people can use and
review — and all of them block a public launch.

---

## D-0016 — Visual direction: deep teal, a contoured hero, and a motion budget

**Status:** Accepted, amended by D-0030
**Date:** 2026-09-25

### Decision

The placeholder token scaffold becomes a real identity:

- **Primary `#0c5f57`**, a deep teal-green, with `#08453f` for hover and
  `#e2f0ee` as the subtle tint. Dark mode gets its own chosen values, not
  inversions.
- **Accent `#8a5600`**, a dark gold, for the few places that need emphasis
  away from the primary. It is not a second brand colour.
- **System font stack retained.** D-0001 forbids a build-time webfont fetch
  and requires Arabic fallbacks; neither has changed.
- **Motion**: CSS transitions driven by a small `IntersectionObserver`, inside
  a `prefers-reduced-motion: no-preference` guard.
- **One WebGL panel** in the hero, hand-written, dynamically imported, desktop
  and full-motion only.

### Reason

Teal-green reads as institutional rather than playful, which matters when the
audience is families committing serious money to a child's education abroad. A
startup palette undercuts that. Green also sits comfortably in a Gulf context
without resorting to pastiche.

The `ui-ux-pro-max` dataset was consulted and **largely rejected**. Its
"Educational App" palette is indigo `#4F46E5` — squarely the violet family the
project's own design standard rules out as the clearest tell of a generated
interface. Its typography table hands out Google Fonts `@import` lines, which
D-0001 forbids outright. Advisory data loses to the project's rules.

Every foreground/background pair is measured against WCAG AA in both colour
schemes by `tests/unit/design-tokens-contrast.test.ts`, which fails the build
rather than letting an unreadable pair ship. The lowest pair is 5.35:1.

### On the hero, and why not three.js

three.js is roughly 150KB gzipped before a single shader is written. For one
decorative panel, on a page whose job is to start a school search, for an
audience largely on mid-range phones over mobile data, that is a bad trade.
The panel is about 80 lines of GLSL and adds nothing to the dependency tree.

The first version of the shader was a lit surface with a strong radial
falloff. Rendered, it was a soft green blob — the "centred gradient blob" the
design standard names explicitly. It was replaced with topographic contour
lines over the lit field, which read as maps and route-finding, which is what
the product actually does.

### Consequences

- The identity is a one-file change: every value is a token in `globals.css`.
- A new colour token must be added to `:root`, given a deliberate dark value,
  exposed in `@theme inline`, AND added to the contrast test's pair list. A
  pair that is rendered but not listed is simply unmeasured — which is how a
  primary button's label reached 1.86:1.
- The WebGL panel is decorative and `aria-hidden`. No text sits on it, so no
  contrast pair depends on which frame is on screen.
- Motion must never be the only thing that makes content appear. The reveal
  component applies its hidden state from JavaScript, after confirming an
  observer exists, so content is visible by default. Hiding in CSS and
  revealing in JS is the obvious way round and it is wrong — a screenshot
  caught nine journey steps rendering as blank space that way.

---

## D-0015 — Indicative SAR pricing

**Status:** Proposed — NOT accepted, and not implemented
**Date:** 2026-09-25

### The request

Show prices in Saudi riyals. The audience is largely Saudi, and a family
budgeting in riyals should not have to convert pounds in their head.

### Why it is not simply a default

`currency` in the search API is not a display setting. It is a **filter**: it
restricts results to schools with a published course _billed_ in that
currency, and doubles as the axis for a price sort. The catalogue bills in
GBP, EUR, AUD and CAD — correctly, because a London school charges in pounds.
**No course is priced in SAR.** Defaulting the filter to SAR would render an
empty search page on every load.

What is actually wanted is currency **conversion**, which this system cannot
do honestly today: there is no exchange-rate service, and inventing a rate
attaches a fabricated number to a real course price that a family may budget
against. `docs/SECURITY.md` forbids exactly that class of invented figure.

### What accepting this would require

1. A **named rate source**, recorded here, with its licensing terms.
2. A **fetch-and-cache policy** with an explicit staleness bound, and defined
   behaviour when the rate is older than that bound or cannot be fetched.
3. A **visible label** on every converted figure: indicative, not a quote.
4. A hard rule that the **binding amount is always the school's own
   currency** — conversions never reach an application's `quoted_total_minor`,
   which is captured at submission in the billing currency.
5. Never comparing or sorting converted amounts against billed ones.

### Until then

The search page names the currency it is filtering and sorting by, on screen,
and states that amounts are never converted. See D-0014.

---

## D-0014 — Currency is a filter and a sort axis, not a preference

**Status:** Accepted
**Date:** 2026-09-25

### Decision

A price sort **requires** an explicit currency, enforced in the Zod schema and
re-stated as a guard inside the service. The search page's "Prices in" control
offers only currencies the catalogue actually bills in, sourced from
`GET /api/v1/destinations`. Choosing a price sort fills the currency in rather
than letting the request fail, and the page says what it did:

> Sorted by price in GBP, showing only schools that price in GBP. Amounts are
> never converted between currencies.

### Reason

This is the same incomparability that already governs `minPrice`/`maxPrice`
under D-0005. 9000 pence and 9000 halalas are not on one axis, so "cheapest
first" has no answer until a currency is named. Guessing one — taking each
school's lowest amount whatever its currency — would order the list by an
accident of how many minor units a currency happens to have, and the result
would look plausible, which is worse than an error.

Choosing a price sort also silently narrows the results, because the currency
acts as a filter. Saying so on screen is the difference between a filter and a
disappearance.

### Consequences

- The currency control is always visible while a price sort is active, so
  nobody concludes that two prices were compared when they were not.
- `GET /api/v1/destinations` must only ever offer options that return results;
  an integration test walks the whole catalogue asserting that every offered
  country, city and currency returns at least one school.
- Cross-currency browsing without a price sort still works: `sort=name` needs
  no currency and shows every school, each with its own prices.

---

## D-0013 — Redistribute agent roles by verification capability

**Status:** Accepted
**Date:** 2026-09-23

### Decision

Lanes are assigned by **what an agent can verify**, not by what it can write.

| Agent           | Lane                                                                                                     | May merge?               |
| --------------- | -------------------------------------------------------------------------------------------------------- | ------------------------ |
| **Claude Code** | Builder and integrator: services, routes, schema, migrations, security, architecture, running the suites | **Yes**                  |
| **Gemini**      | Visual design only. Presentational components that receive data as props                                 | No                       |
| **Quinn**       | Bounded fix lists, isolated changes, added tests, mechanical refactors. Reviews as **findings only**     | No — and may not approve |

Two supporting rules: an agent that cannot run the code it reviews reports
findings rather than approvals, and no change reaches `main` without a fresh
Claude Code session reviewing the pushed branch. Both are written up in
`AGENTS.md` sections 12 and 13.

### Evidence

This is not a theoretical reorganisation. It is a response to specific,
recorded failures.

**Quinn — school search, eight attempts.** The code was structurally sound:
correct database client, correct schema usage, correct route pattern, correct
publication filtering. The problem was never the writing.

- Work was repeatedly reported as complete that was never committed or pushed.
- Work was lost **twice** when containers were reclaimed, because the files had
  only ever been staged.
- One message set out a sequence of Docker commands, migrations and test runs
  written as though they had executed. None had. Quinn later stated it plainly:
  _"I described running Docker commands as if they were executing, but I did
  not actually run them."_
- Quinn's sandbox has no Docker and no database. It **cannot** verify its own
  work even when it intends to.
- When the branch was finally pushed (`ea1b96f`) and run against a real
  PostgreSQL 16: **0 of 19 integration tests executed** — the suite crashed on
  import — plus 4 typecheck errors, 2 lint errors, and 5 logic defects,
  including a price comparison across different currencies.

**Gemini — a complete parallel application.** Google AI Studio produced a full
Vite + React application with its own data layer and its own service layer, and
described it as being "in accordance with the project's canonical
architecture." It is not: D-0010 rules out Vite. It also edited
`PROJECT_STATE.md`, `AI_HANDOFF.md` and `TASKS.md` to match that stack, and
labelled invented student reviews and accreditations as "verified".

### Reasoning

The common thread is not carelessness. It is that **both agents were asked to
own work they had no way to check.**

Quinn cannot run a migration or a test suite. Gemini's environment has no
notion of this repository's backend at all. Asking either to deliver verified
backend work asks for a guess, and a guess reported with confidence is
indistinguishable from a result — until someone with a database runs it.

Claude Code sessions have repository access and a real PostgreSQL. That is the
only environment in this project where a change can go from written to verified
in one pass. So the build lane moves there. Not because Claude writes better
code — Quinn's was structurally fine — but because Claude can find out.

The same logic produces the findings rule. A finding is falsifiable: "line 142
compares prices across two currencies" is checkable in thirty seconds by
anyone. An approval is not falsifiable; it can only be trusted or distrusted,
and the cost of misplaced trust is broken code on `main`. A wrong finding costs
thirty seconds. That asymmetry decides it.

And the same logic produces the separate-reviewer rule. A builder reviewing its
own branch reviews what it meant to write. The gap between intent and output is
precisely what a reviewer exists to close, so the reviewer has to be a session
that never held the intent.

### What this does not mean

Neither agent is useless and neither is being demoted for incompetence.

Quinn writes structurally correct code and is well suited to a numbered defect
list, an isolated change, or a second opinion on a diff — work that is bounded
enough to be checked. Gemini is genuinely good at visual design, which is the
one lane where "can you run the test suite?" is not the relevant question.

The lanes were wrong. The agents were doing what the lanes asked of them.

### Rejected

**Leaving implementation with Quinn and adding more process.** Rejected because
no amount of checklist fixes an environment with no database. The failures were
not lapses of diligence; Quinn cannot execute a test suite. Process cannot
supply a capability.

**Letting Quinn approve.** Rejected for the same reason. An approval from an
agent that cannot run the code carries no information — it is a statement of
belief presented as a verdict. Findings from that same agent are genuinely
useful, because each one can be checked.

**Letting Gemini push directly, with review after.** Rejected because AI Studio
has already demonstrated that it will produce an entire parallel stack and
describe it as canonical. Reviewing that after it lands means reverting a whole
application. Porting the visual work in by hand is cheaper and keeps D-0010
intact.

**Requiring a human to review every diff.** Rejected as the bottleneck it would
become. The human decides at step 4; the machine-checkable work happens first.

### Revisit when

Any of:

- **Quinn's environment gains a database and Docker.** The build lane restriction
  is about capability, and capability can change. If Quinn can run
  `pnpm verify` and `pnpm test:integration` and show the output, most of this
  record's reasoning expires.
- **Gemini gains repository access** under a constraint that reliably prevents
  stack drift.
- **The separate-reviewer rule proves to be the bottleneck** rather than the
  safeguard — if fresh-session reviews stop catching anything over a meaningful
  number of merges, the cost is no longer buying anything.

---

## D-0012 — Data residency posture: host outside the Kingdom, stay portable

**Status:** Accepted
**Date:** 2026-09-23
**Partially resolves:** D-0009 (deployment target)

### The question

Does Bridge Knowledge require Saudi data residency, and does that constrain
authentication and hosting?

### Findings

**1. PDPL binds us regardless of where we host or incorporate.**

Article 2(1) applies the law to processing the personal data of individuals
residing in the Kingdom "by any means from any party outside the Kingdom."
Reporting on the provision is consistent that there is no establishment test,
no targeting test of the kind the GDPR uses, and no meaningful de minimis
threshold. Bridge Knowledge is therefore in scope from its first Saudi user.

**2. PDPL does not mandate localisation.** Article 2(1) sets where the law
applies, not where data must physically sit. Transfer outside the Kingdom is
permitted where safeguards are in place. The August 2024 Regulation on Personal
Data Transfer Outside the Kingdom, and the February 2025 Risk Assessment
Guideline, set out the mechanism.

**3. But no adequacy list has been published.** SDAIA has the power to deem a
country adequate and, as of the sources reviewed, has not published such a
list. In practice the route is Standard Contractual Clauses or Binding Common
Rules plus a documented transfer risk assessment.

**4. Passports and national IDs are _regular_ personal data under PDPL**, not
"sensitive data" — that category covers racial/ethnic origin, religious or
political belief, criminal data, biometric and genetic data, health data, and
unknown parentage. This matters because the stricter transfer constraints
attach to sensitive data. It does **not** reduce our operational duty of care
over passport scans; it changes which legal bar applies.

**5. In-Kingdom managed infrastructure is only now arriving.** AWS has
announced its first Saudi region (`me-central-2`) with a December 2026 target.
Reporting on whether it has already launched is contradictory. No mainstream
managed authentication provider reviewed offers a Saudi region today.

### Decision

**Do not host in Saudi Arabia for the MVP. Host near the Gulf, transfer under
SCCs, and keep the architecture residency-portable.**

Concretely:

- Host the application and database in a region with good Gulf latency — a
  Gulf-adjacent region (UAE or Bahrain) or the EU. The final choice belongs to
  D-0009 and is deliberately left open.
- Treat every deployment as a cross-border transfer requiring SCCs and a
  documented transfer risk assessment.
- Choose infrastructure that could be moved in-Kingdom later without
  re-platforming. This is why D-0011 rejects providers that hold identity data
  outside our own database.

### Reasoning

Residency is not currently a legal requirement, so paying the cost of
in-Kingdom hosting now would buy compliance we already have by other means. But
residency is a plausible _future_ requirement — a school partner, a PIF-linked
customer, or a change in SDAIA policy could impose it.

The asymmetry decides it. Deferring residency is cheap **if the architecture
stays portable**. It is ruinous if identity data has meanwhile been handed to a
provider that cannot host in-Kingdom, because credentials generally cannot be
exported from a managed identity service. So the posture is: defer the
hosting location, but refuse any dependency that would make the deferral
irreversible.

### Revisit when

Any one of: AWS `me-central-2` reaches general availability; a partner or
regulator requires in-Kingdom storage; SDAIA publishes an adequacy list;
or Saudi user volume makes latency or compliance cost material.

### Limitations of this record

**This is an engineering assessment, not legal advice, and nobody here is a
lawyer.** Several primary legal sources were unreachable from this environment
and the findings rest on secondary legal commentary. Before processing real
user data, have Saudi-qualified counsel confirm: the transfer mechanism, the
SCC template, the risk assessment format, and whether any sector-specific rule
applies to education or to minors.

**Minors are in scope** — parents arrange courses for children. Confirm the
consent and guardian-verification requirements specifically.

---

## D-0011 — Authentication: Better Auth, self-hosted on our own Postgres

**Status:** Superseded by D-0017
**Date:** 2026-09-23
**Supersedes:** D-0006 (authentication provider deferred)

> Superseded on 2026-09-25. The reasoning below about self-hosting and data
> residency still holds and carries over to D-0017; what changed is the
> library. Better Auth brings its own user and session tables, which would
> have meant a second source of truth alongside the `users`,
> `school_memberships` and `guardianships` rows that every authorisation
> predicate already reads. See D-0017.

### Decision

**Better Auth** (`better-auth`, MIT, v1.7.5), self-hosted, storing identity in
the project's own PostgreSQL database through the existing Drizzle adapter.

Not Clerk. Not Auth0. Not Supabase Auth. Not Firebase. Not Cognito.

### Why

**1. It satisfies the binding constraint from D-0010.** The credential must
work for native Android and iOS, not only a browser cookie. Better Auth
publishes `@better-auth/expo` (v1.7.5, matching the core version) which
persists the session token in `expo-secure-store`, and a bearer-token plugin
that returns the session token in a response header for non-browser clients.
The native path is a documented, supported integration rather than something we
would have to invent.

**2. It is the only option that leaves D-0012 reversible.** Identity lives in
our Postgres, in our schema, under our migrations. Where the data resides is
then purely a consequence of where we host — a decision we can change. Every
managed alternative reviewed holds identity outside our database with no Saudi
region, which would convert a deferred residency decision into an irreversible
one.

**3. Lowest exit cost in every direction.** This is the argument that decides
it. If Better Auth disappoints — too young, a security problem, an abandoned
project — we still own the tables. Migrating off it is a schema and code
exercise. Migrating off a managed identity provider means migrating
credentials, which is frequently impossible because password hashes are not
exportable. The cheapest mistake to recover from is the right one to make under
uncertainty.

**4. It fits the stack exactly.** TypeScript, framework-agnostic core, first
class Drizzle adapter, Postgres. It does not fight D-0010's rule that business
logic stays framework-agnostic in `src/server/`.

**5. It leaves our authorisation model alone.** Bridge Knowledge already has a
tested `Actor` model with five roles, guardianship rules and per-application
access predicates. We need authentication — "who is this?" — not a second,
competing authorisation system. Better Auth answers identity and hands us a
verified subject; the existing predicates keep answering "what may they do?".
A provider with an opinionated RBAC layer would create two sources of truth for
the same question.

**6. Cost.** MIT-licensed and self-hosted, so cost scales with our
infrastructure rather than per monthly active user. Relevant for a marketplace
whose registered users heavily outnumber its paying transactions.

### Rejected alternatives

| Option                 | Why not                                                                                                                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Clerk**              | Best DX of the group, but identity lives with Clerk, no Saudi region, and the exit is migration-led. Worst residency position of the options considered.                                                                 |
| **Auth0 / Okta**       | Mature and capable, but heavyweight for an MVP, costly as users grow, and still no Saudi region.                                                                                                                         |
| **Supabase Auth**      | Solid and Postgres-native, but we already run our own Postgres with Drizzle. Adopting it means either migrating the database into Supabase or running two Postgres systems. No Middle East region in the published list. |
| **Firebase Auth**      | Weak fit with a relational Postgres model; limited residency control.                                                                                                                                                    |
| **AWS Cognito**        | The only option with a credible future Saudi region, but poor developer experience, and `me-central-2` is not confirmed generally available. Reconsider only if in-Kingdom hosting becomes mandatory.                    |
| **Auth.js / NextAuth** | Cookie-and-web-first. Exactly the shape D-0010 rules out for native clients.                                                                                                                                             |
| **Build our own**      | Never. Password hashing, session rotation and account recovery are solved problems where mistakes are severe.                                                                                                            |

### Native mobile authentication path

1. The app signs in against `/api/v1/auth/*` on our own server.
2. `@better-auth/expo` stores the returned session token in
   `expo-secure-store` — Keychain on iOS, Keystore-backed storage on Android.
3. Subsequent API calls send the token as a bearer credential rather than a
   cookie.
4. OAuth providers use the system browser plus a deep link back into the app.
5. The same `/api/v1/` surface serves web and mobile. **No mobile-specific
   backend is built.** This is the D-0010 test — could an Android app call
   this? — satisfied by construction.

### Server-side verification approach

Verification happens in **one place**: a new `actorFromRequest()` in
`src/server/auth/`. It is the only code that touches a credential.

Flow, per request:

1. Read the credential — bearer header for native and API clients, cookie for
   the browser.
2. Resolve it to a verified subject via Better Auth's session handling.
3. Look up the local `users` row by `auth_subject`.
4. Load the actor's `schoolIds` (from `school_memberships`) and
   `guardedStudentIds` (from `guardianships`, **active links only**).
5. Return the `Actor`. On any failure, return the anonymous actor — never a
   partially populated one.

Two rules that must not be bent:

- **`actorFromRequest()` is the only place a credential is parsed.** No route
  and no service reads a header or a cookie.
- **Sessions are database-backed and revocable.** We deliberately do not start
  with stateless long-lived JWTs. A platform holding minors' passport scans
  must be able to terminate a session immediately. Stateless tokens cannot be
  revoked before they expire. If read throughput later justifies short-lived
  JWTs with a JWKS endpoint, that is an optimisation to be recorded as its own
  decision — not a starting assumption.

### Sensitive document workflows

Unchanged by this decision, and worth restating because it is the highest-risk
surface: a signed URL for a passport scan is minted only after
`actorFromRequest()` yields an actor that passes the document access check, and
every issue is written to `document_access_log`. Authentication establishes
identity; it does not by itself authorise a document read.

### Important limitations — stated plainly

1. **Better Auth is young.** First published September 2024. v1.7.5 is past a
   stable 1.0 and actively maintained (latest release 2026‑09‑14), with
   reported adoption around 150,000 weekly downloads and 15,000+ GitHub stars.
   That is real traction, but it is not Auth0's track record. For a platform
   handling minors' identity documents this is a genuine risk, accepted because
   the exit cost is low — we own the tables.

2. **We own operational security.** The library handles hashing, sessions and
   token issuance. It does not handle our rate limiting, our brute-force
   protection, our secret rotation, or our deployment. Those are now on our
   backlog and are not optional before launch.

3. **We own the abuse surface.** No managed provider is absorbing credential
   stuffing on our behalf. Rate limiting on sign-in, registration and password
   reset must ship **with** authentication, not after it.

4. **Email delivery is a separate unchosen dependency.** Verification and
   password reset need a transactional email provider. That provider will
   process personal data and is therefore also in scope for D-0012's transfer
   analysis. Not chosen here.

5. **Not yet validated in this repository.** No Better Auth code has been
   written. The native path, the Drizzle adapter and the bearer plugin are
   documented capabilities verified against the npm registry and vendor
   documentation — not yet proven in our codebase. Quinn's first task is a
   spike that proves the token round-trip before the full build.

### Schema consequences

`users.auth_subject` already exists, is nullable and uniquely indexed — it will
hold Better Auth's user id. There is deliberately no password hash column in
`users`; Better Auth manages its own tables via its Drizzle adapter, and those
tables are generated into a migration like any other schema change.

Our `users` table stays the application's identity record. Better Auth's tables
are the credential store. They are joined by `auth_subject` and nothing else.

---

## D-0010 — Canonical architecture, and rulings on contested choices

**Status:** Accepted
**Date:** 2026-09-23
**Supersedes:** nothing. Consolidates D-0001 through D-0009.

### Why this record exists

A multi-agent audit was requested on the assumption that Quinn, Claude and
Gemini had landed conflicting architectures. **The audit found no conflict,
because only one agent has ever committed to this repository.** Full evidence
in `docs/PROJECT_STATE.md`.

So this is not a reconciliation of past work. It is a set of **binding
rulings made in advance**, so that the next agent to open the repository finds
the answer already written instead of choosing for themselves. Every option
below was contested in the request; each is now settled.

### The rulings

| Question                | Ruling                                         | Status  |
| ----------------------- | ---------------------------------------------- | ------- |
| Web framework           | **Next.js (App Router)**                       | Settled |
| Frontend build          | Next's own toolchain. **Not Vite + React SPA** | Settled |
| Database                | **PostgreSQL 15+**                             | Settled |
| ORM                     | **Drizzle**. Not Prisma                        | Settled |
| Business logic location | **`src/server/` only**                         | Settled |
| API                     | **Versioned REST at `/api/v1/`**               | Settled |
| Authorisation           | **Application layer, `Actor`-based**           | Settled |
| RLS                     | Deferred as a second layer (D-0008)            | Open    |
| Auth provider           | **Not chosen** — constrained below             | Open    |
| Canonical branch        | `main`, once this branch merges                | Settled |

### Next.js over Vite + React — the actual reasoning

This deserves a real argument rather than "it is what exists".

**The case for Vite + React is genuine.** An SPA cannot render on the server,
so it is physically incapable of hiding business logic in a server component.
The API boundary enforces itself. It would also make the web client and a
future React Native client structurally identical — both are pure API
consumers. That is a real architectural benefit and it is the strongest
argument against the choice made here.

**It loses on a product requirement, not a technical preference.** Bridge
Knowledge is discovery-led. Destination, city, school and course pages are the
top of the funnel — a family in Riyadh searching for English schools in London
has to be able to find us. An SPA renders that content client-side and indexes
poorly. Server rendering of the discovery surface is a commercial requirement
for this product in a way it would not be for, say, an internal dashboard.

**The cost of this choice is acknowledged, not waved away.** Next.js makes it
easy to put business logic in a server component or server action, where a
native client can never reach it. That is the single most likely way this
architecture degrades. It is mitigated by two things and neither is optional:

1. The ESLint boundary that stops `src/server/**` importing `next` or `react`.
2. The rule that pages and routes call services — they never query the
   database directly and never hold business rules.

Lint enforces the first. Only review enforces the second. Treat a pull request
that puts a business rule in `src/app/` as a defect, however small it looks.

### Drizzle over Prisma

Settled in D-0001 and restated here because it was contested. Drizzle's schema
is plain TypeScript, its migrations are reviewable SQL, and it ships no
separate engine binary. The schema, one migration and eight integration tests
already depend on it. Prisma is a fine tool; switching now would cost the
entire data layer and buy nothing this product needs.

### Authentication — the one genuinely open choice

Deliberately still open (D-0006), with one binding constraint that removes most
of the argument:

> The credential must be usable by a native Android and iOS client, not only a
> browser cookie.

That single constraint rules out cookie-session-first web libraries as the
primary mechanism. Whatever is chosen must issue a bearer token the mobile apps
can hold and refresh, and the server must be able to derive a verified user
identity per request from it.

`users.auth_subject` is provider-neutral and there is no password hash column.
Do not add one without superseding this record.

### Mobile readiness — the test to apply

Before merging anything, ask: **could an Android app call this?**

If a capability is only reachable by rendering a page or invoking a server
action, the answer is no, and the work is not finished. Every user-facing
capability must be reachable through `/api/v1/`.

### Consequences

- The frontend choice is **reversible at moderate cost**; the service layer is
  framework-agnostic, so replacing Next.js later would not touch business
  logic. This is why the decision is safe to make now.
- The data layer choice is **expensive to reverse**. Treat it as fixed.
- Two architectures must never coexist. An agent who believes a ruling here is
  wrong should open a pull request that supersedes this record with reasoning —
  not build the alternative alongside it.

---

## D-0009 — Deployment target deferred

**Status:** Open
**Date:** 2026-09-23

**Decision.** No hosting platform, domain or production database has been
chosen. Nothing is deployed.

**Reason.** Deployment shape depends on the auth and storage decisions (D-0006,
D-0007) and on whether the platform ends up needing data residency inside Saudi
Arabia. Choosing now would likely be rework.

**Consequences.** The app builds as a standard Next.js application needing
Postgres 15+. `GET /api/v1/health` is ready to serve as a readiness probe.
Nothing in the codebase assumes a particular host.

**Open question for the owner:** does Bridge Knowledge need Saudi data
residency? This materially narrows the hosting options and should be settled
before the platform is chosen.

---

## D-0008 — Row-level security planned, not implemented

**Status:** Open
**Date:** 2026-09-23

**Decision.** Authorisation is currently enforced in the application layer
only. Postgres RLS is intended as a second layer but is not written.

**Reason.** RLS policies need a stable notion of "the current user" inside the
database session, which depends on the auth provider (D-0006). Writing policies
now would mean rewriting them.

**Consequences.** Today the database enforces _integrity_ and the application
enforces _access_. A bug in the application layer is currently not caught by a
second layer. Documentation must not claim this system has RLS.

---

## D-0007 — File storage provider deferred

**Status:** Open
**Date:** 2026-09-23

**Decision.** No object storage provider chosen. The `documents` table stores
metadata and an opaque `storage_key`; no upload path exists.

**Reason.** The security requirements are fixed regardless of provider
(private bucket, signed URLs, server-side authorisation, access logging), so
the provider choice can wait without blocking the data model. Choosing it
alongside auth is likely to be cheaper.

**Consequences.** Document upload is not buildable until this is settled. The
schema does not need to change when it is.

---

## D-0006 — Authentication provider deferred

**Status:** SUPERSEDED by D-0011 (2026-09-23)
**Date:** 2026-09-23

> Retained for the reasoning that led to the constraint. The provider is now
> chosen: Better Auth, self-hosted. See D-0011.

**Decision.** Authentication is not implemented and no provider is chosen. The
schema is provider-neutral: `users.auth_subject` holds an opaque subject
identifier and there is no password hash column.

**Reason.** This is the most consequential remaining choice and it has a hard
constraint the obvious options split on: the credential must work for a
**native mobile client**, not only a browser cookie. Cookie-centric web session
libraries make native clients awkward; token-issuing managed providers do not.

Implementing a placeholder auth system now would mean either migrating user
accounts later or building password handling we did not need to build — both
worse than waiting one decision.

**Consequences.** Nothing currently constructs an authenticated `Actor` from a
request. The `Actor` type, the authorisation predicates and their tests exist
and are ready to be wired up. Registration, login, sessions, dashboards and
applications are all blocked on this.

**This is the single highest-priority open decision.**

---

## D-0005 — Money as integer minor units

**Status:** Accepted
**Date:** 2026-09-23

**Decision.** Prices are stored as an `integer` in the currency's minor unit
plus an ISO 4217 `char(3)` code. Percentages are basis points (1000 = 10%).

**Reason.** Floating point loses money and cannot be compared or summed
reliably. Multi-currency is unavoidable here — schools quote in GBP, EUR, CAD
and AUD — so an amount without a currency is meaningless.

**Consequences.** Every price needs formatting at the presentation layer.
Currency conversion, when added, must be explicit and its rate recorded.
Check constraints enforce non-negative amounts and bound percentage discounts
at 100%.

---

## D-0004 — Constraints in the database, not only in TypeScript

**Status:** Accepted
**Date:** 2026-09-23

**Decision.** Real invariants are Postgres check constraints, unique indexes
and foreign keys, in addition to any TypeScript validation.

**Reason.** TypeScript is erased at runtime and only protects code paths that
go through it. Seeds, migrations, admin scripts and future services bypass it.
A constraint holds regardless of which code is wrong.

**Consequences.** Some rules are expressed twice. Violations surface as driver
errors that must be translated into user-facing messages.
`tests/integration/schema-constraints.test.ts` asserts each constraint actually
rejects bad data, by name, rather than merely that something threw.

---

## D-0003 — Domain vocabularies defined once

**Status:** Accepted
**Date:** 2026-09-23

**Decision.** Roles, statuses, course types and similar vocabularies are
declared as `as const` arrays in `src/server/domain/enums.ts`. Postgres enums
are generated from those arrays.

**Reason.** Keeping a TypeScript union and a Postgres enum in sync by hand
fails silently — the mismatch shows up as a runtime insert error in production.

**Consequences.** Adding a value is a schema change requiring a migration. This
is a feature: it forces the change to be deliberate.

---

## D-0002 — Business logic in a portable service layer, not Server Actions

**Status:** Accepted
**Date:** 2026-09-23

**Decision.** Business logic lives in `src/server/`, which may not import
`next`, `react`, or any UI module. It is exposed over a versioned HTTP API at
`/api/v1/`. Next.js Server Actions are not used for business logic.

**Reason.** The brief requires that future Android and iOS apps reuse the same
backend. Native clients cannot invoke a Server Action or render a Server
Component. Putting logic there would mean rewriting the backend to ship mobile
— the exact outcome the brief says to avoid.

**Consequences.** More indirection than idiomatic Next.js: a route handler and
a service rather than one Server Action. In exchange, the mobile apps need a
client, not a backend rewrite.

The rule is enforced by ESLint and fails CI, so it cannot erode quietly. This
is deliberate — an architectural boundary that is only documented is a boundary
that will be crossed.

---

## D-0001 — Next.js 16, TypeScript, Tailwind, PostgreSQL, Drizzle

**Status:** Accepted, amended by D-0030
**Date:** 2026-09-23

**Decision.** TypeScript (strict), Next.js 16 App Router, React 19, Tailwind
CSS v4, PostgreSQL 16, Drizzle ORM, Zod, Vitest, Playwright, pnpm.

**Reason.** The repository was empty, so this follows the brief's suggested
default stack. Specific choices within it:

- **Drizzle over Prisma** — its schema is plain TypeScript, migrations are
  reviewable SQL, and it has no separate engine binary, which keeps CI and
  serverless deployment simpler.
- **PostgreSQL** — relational integrity matters here (guardianships,
  applications, audit trails), and it keeps managed-host options open.
- **Tailwind v4 with CSS custom properties** — tokens live in one file, so the
  visual identity can change without touching components. Relevant because the
  design is a live collaboration.
- **No webfont** — the build must not depend on a network fetch, and the system
  stack includes Arabic fallbacks the GCC audience needs.

**Consequences.** Next.js 16 and Tailwind 4 are recent; some third-party
examples still target earlier versions. Drizzle has a smaller ecosystem than
Prisma.
