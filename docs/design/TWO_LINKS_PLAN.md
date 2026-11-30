# Two links (public and staff) and faster sign-in: plan

**Status:** PLAN ONLY. Nothing here is built. Written 30 Nov 2026 from `main` at `2780b74`.

**The owner asked:** "On Vercel make 2 different links. One link for the customers, the parents, the
companies and the schools. One link for us, the IT people, the managers, the people overviewing the
whole website. Make signing into our website much more efficient."

Labels used below: **VERIFIED** = read in this repository at `2780b74`, or read from the Vercel API
by a read-only GET on 30 Nov 2026. **ASSUMED** = general knowledge of Vercel or browsers, not checked
against this project; each one has a step that checks it before anything depends on it.

## 0. What is true today

- One Vercel project, `bridgeknowledge`, linked to GitHub, production branch `main`, framework
  Next.js, region `iad1`. Its only project domain is `bridgeknowledge-nine.vercel.app` (verified,
  no redirect). No custom domain. (VERIFIED, Vercel API.)
- Vercel Deployment Protection is `all_except_custom_domains` ("Standard Protection"); Vercel
  Password Protection is not set. The live site answers 401 with our own
  `Basic realm="Bridge Knowledge (private)"` and `X-Robots-Tag: noindex, nofollow`. (VERIFIED, API
  and `curl`.)
- `src/proxy.ts` runs the access gate first (`checkAccess`, D-0053), then the `?theme=` preview,
  then refuses cross-site API writes (`isSameSiteWrite`, D-0042), then adds a nonce CSP to pages.
  (VERIFIED.)
- `isSameOriginRequest` (`src/server/http/responses.ts`) compares the `Origin` host with
  `x-forwarded-host ?? host`. (VERIFIED.)
- **One session cookie for everyone:** `bk_session`, `httpOnly`, `SameSite=Lax`, `Secure` in
  production, `path=/`, **no `Domain` attribute, so it is already host-only.** An administrator is
  a `bk_session` whose session row has the `admin` role and `two_factor_at`; it resolves from the
  cookie only (D-0061). (VERIFIED, `src/server/auth/session-token.ts`, D-0052, D-0061.)
- Public sessions: 30 days, fixed from sign-in; `last_seen_at` is touched at most once a day and
  `expires_at` is never extended. Administrator sessions: 8 hours from sign-in, 30 minutes idle. (VERIFIED, `SESSION_TTL_MS`, `src/server/domain/admin-auth.ts`.)
- Administrator sign-in is already two screens: email + password, then authenticator or recovery
  code. Fields carry `autocomplete="username"`, `current-password`, `one-time-code`; the page
  honours `?next=` and lands on `/admin/claims`. (VERIFIED, `AdminSignIn.tsx`,
  `src/app/admin/login/page.tsx`.) There is no `/admin` index page (VERIFIED).
- Public sign-in honours `?next=`; registration signs the new account in. (VERIFIED.)
- The public sign-in form shows everyone a link to `/admin/login` (D-0052, `AuthForm.tsx:439`), and
  the shared header links an administrator to `/admin/claims` (`site-nav.ts`). (VERIFIED.)
- `vercel.json` has one cron (`/api/v1/internal/worker/tick`, daily) and `buildCommand`
  `pnpm vercel-build`, which runs `scripts/prepare-database.ts` (migrations and the catalogue load,
  D-0067) before `next build`. (VERIFIED.)

**Found while reading Vercel (not part of this task, owner should look):** the API lists
`ADMIN_2FA_KEY`, `CRON_SECRET` and `AI_AGENTS_ENABLED` for **Preview only**; none of them for
Production. `SITE_ACCESS_CODE` is Production only. `SECURITY_LOG_KEY` is not listed at all. If that
is right, administrator sign-in on the live site refuses (D-0052: no key, no administrator
sign-in) and the daily cron cannot pass its own secret check. VERIFIED as what the API returned
(names only); NOT verified by signing in. Not changed by this plan.

## 1. Options compared

### Option A (recommended): one project, two hostnames, host-based routing in the proxy

Add a second hostname to the existing project. `src/proxy.ts` decides, from the request's host,
which side it is serving and refuses the other side's paths.

- One build, one deploy, one set of environment variables, one cron, one `prepare-database` run per
  release. Nothing about the database changes.
- The separation is in our code, so it is unit-tested and reviewed like every other guard.
- Cost: the public deployment still contains the admin code (refused at the door, still behind
  sign-in + authenticator). A bug in the host check would expose the admin **sign-in page**, not
  admin data: every admin page and route already refuses non-administrators on the server
  (`requireAdminPage`, D-0052 static test).

### Option B: a second Vercel project from the same repo, with a role variable

A new project `bridgeknowledge-staff` built from the same repo with `SITE_ROLE=staff`; the existing
one gets `SITE_ROLE=public`. The proxy still has to refuse the other side's paths by role, so the
routing code is almost the same as Option A.

- Gains: separate environment variables (only the staff project would hold `ADMIN_2FA_KEY`, so the
  public deployment physically cannot sign an administrator in), separate logs, and the staff project
  could use Vercel's own protection settings.
- Costs, each concrete in this repo:
  - **Every push builds twice**, and `vercel-build` runs `prepare-database.ts` (migrations and the
    catalogue load) **in both projects against the same database at the same moment.** That needs a
    lock or a role switch in the build before it is safe. Option A has no such problem.
  - `vercel.json` crons would run in both projects: the worker would tick twice a day unless one
    project's cron is removed (cron config is per repository file, so it needs a role-aware build or a
    second config).
  - Two copies of about 26 environment variables (VERIFIED count) to keep in step; a forgotten
    variable on one side is exactly the class of problem in "Found while reading Vercel" above.
  - Double build minutes. On the Hobby plan that is a real limit (ASSUMED: the account's plan could
    not be read from the API).

### Recommendation: Option A

It gives the owner two links with one deploy, no change to how migrations run, and no second copy of
the secrets. The one advantage of B that matters (the public deployment holding no admin key) is not
needed for safety: administrator sign-in already needs password + authenticator, and Option A refuses
the admin paths on the public host before any of that code runs. B stays possible later without
rework: the routing code is the same, only where `STAFF_HOST` comes from changes.

## 2. The design (Option A)

### 2.1 Hosts and the one new variable

- **Public host:** `bridgeknowledge-nine.vercel.app` today, a real domain later.
- **Staff host:** a second hostname on the same project, for example
  `bridgeknowledge-staff.vercel.app` (availability ASSUMED; the owner picks one that is free; a less
  guessable name is fine and costs nothing, but it is not a secret and is not relied on).
- New server variable `STAFF_HOST`, read only in `src/lib/env.ts` as `siteSides()`, same style as
  `siteAccessGate()`. **Parsed and validated when it is read:**
  - On any Vercel deployment (`VERCEL_ENV` present) and in any production process: a bare
    hostname only. No scheme, path, port or wildcard. Stored lowercased, trailing dot stripped.
  - A port (for example `127.0.0.1:3000`) is accepted only off Vercel for a loopback host
    (`127.0.0.1`, `localhost`), which is what the local and e2e servers use. Dev and test only.
  - Refused if it equals the hostname of `NEXT_PUBLIC_APP_URL` (the public address must never be
    the staff one).
  - An invalid value counts as **unset**, and in production `console.error` says so once per
    process (no value printed beyond the hostname).
- Which side a request is on:
  - **Set:** the request's `request.headers.get("host")` (never `request.nextUrl.host`, never
    `x-forwarded-host`), lowercased, trailing dot stripped, and with `:443` removed on HTTPS, is
    compared exactly with `STAFF_HOST`. Equal: staff side. **Every other host is the public side**
    (the public domain, the per-deployment `*.vercel.app` URLs, anything else). A comma list or any
    other malformed `Host` is the public side. **In Production, admin is reachable on exactly one
    hostname.**
  - **Unset on any Vercel deployment, Preview included** (and in any production process): fails
    closed for staff paths. Every host is the public side, so admin is refused everywhere. This is
    why the owner sets the variable **before** the routing PR is merged (section 3).
  - **Unset off Vercel entirely** (no `VERCEL_ENV`, and `NODE_ENV` not `production`): one host
    serves both sides, as today, for local development only.
  - **A Preview that needs admin** sets `STAFF_HOST` to its own alias, scoped to Preview only
    (section 2.7).
- One helper reads the request's host for both the side decision and the Origin comparison
  (`isSameOriginRequest` today reads `x-forwarded-host ?? host`; both move to the same source in
  PR 1, so the two checks can never disagree about which host this is). ASSUMED that Vercel
  overwrites a client-sent `x-forwarded-host`; PR 1's Preview check proves the side decision does
  not depend on it either way.

### 2.2 Which paths each host serves

Matching is by path segment, not by prefix. A page path is staff when its **first segment is
`admin` or starts with `admin.`** (the second form catches Next's own variants such as
`/admin.rsc` and `/admin.segments/...`); `/administer` and `/admin-x` are not. An API path is staff
when it is `/api/v1/admin`, `/api/v1/admin/...` or `/api/v1/admin-auth/...`. Matching runs on the
decoded, normalised path the router will actually serve (so `/%61dmin`, `/admin%2flogin` and
`//admin` cannot slip past). Same lesson as the `/school` vs `/schools` robots rule.

| Path                                                                                  | Public host                        | Staff host                                              |
| ------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------- |
| `/admin`, `/admin/**`, `/admin.*`                                                     | **404** (Next's normal not-found)  | served                                                  |
| `/api/v1/admin`, `/api/v1/admin/**`, `/api/v1/admin-auth/**`                          | **404** JSON `not_found`           | served                                                  |
| `/` (home)                                                                            | served                             | **302 to `/admin/claims`** (the current HOME)           |
| every other page (`/schools`, `/login`, `/register`, `/dashboard`, `/school`, ...)    | served                             | **404**                                                 |
| `/api/v1/auth/logout` (admin sign-out uses it, VERIFIED `sign-out-button.tsx`)        | served                             | served                                                  |
| `/api/v1/preferences/locale` (language switch, VERIFIED `locale-toggle.tsx`)          | served                             | served                                                  |
| `/api/v1/health`                                                                      | served (behind the gate, today)    | served (gated only until launch, see 2.5)               |
| `/api/v1/internal/worker/tick` (cron, ungated, `CRON_SECRET` only)                    | served                             | served                                                  |
| every other `/api/v1/**` (auth/login, auth/token, register, schools, applications...) | served                             | **404**                                                 |
| `/robots.txt`                                                                         | as today (follows `SITE_INDEXING`) | always `Disallow: /`                                    |
| `/sitemap.xml`                                                                        | as today                           | always empty                                            |
| `/_next/static/**`, `/_next/image`, `favicon.ico`, `icon.svg` (outside the matcher)   | served                             | served (no business data; they do expose admin UI code) |
| `/apple-icon.png`, `/opengraph-image`                                                 | served                             | served                                                  |

Why 404 and not a redirect to the other host: a redirect from the public host to the staff host would
print the staff address to anyone who types `/admin`. A 404 says nothing. Staff host -> public pages
is also 404 (not a redirect), so the staff host never acts as a doorway to sessions on the public host.
The one redirect is the staff host's `/`, so the owner's bookmark is just the hostname.

**The public-side 404 must be byte-for-byte Next's normal not-found.** The proxy rewrites the request
to a path that does not exist, rather than writing its own body, so `/admin/login` on the public host
cannot be told apart from `/no-such-page`. API paths get the same JSON `not_found` as any unknown
API route.

Links that break once routing is on (PR 1 alone is safe, but leaves these until PR 3):

- The public sign-in form links to `/admin/login` (`AuthForm.tsx:439`, D-0052's pointer): a 404 on the
  public host. Remove it where `STAFF_HOST` is set; it stays meaningful only where one host serves
  both (local).
- The admin sign-in page links back to `/login` (`src/app/admin/login/page.tsx:54`), and the admin
  sign-in copy links to `/support` (`admin-auth-copy.ts`, two places around lines 241 and 248): both
  404 on the staff host. Remove them or make them absolute links to the public address.
- The shared header: on the staff host, show only admin navigation; the public nav links would 404
  there. (Design for that header belongs to Gemini; it is small.)

### 2.3 Sessions cannot cross

- **Already true:** `bk_session` has no `Domain`, so the browser sends it only to the host that set
  it. On two `*.vercel.app` names the hosts are also different _sites_ (ASSUMED: `vercel.app` is on
  the Public Suffix List), so `SameSite=Lax` keeps it off any cross-host POST as well.
- **Server side, defence in depth only (new):** the HTTP layer (`src/server/auth/request.ts` /
  `currentActor`) passes the side to `AuthService`, which resolves an `admin` session **only** on the
  staff side and a non-admin session **only** on the public side; anything else is anonymous. Services
  still take an `Actor` and know nothing about hosts (CLAUDE.md conventions). After PR 1 an
  administrator session can no longer be **created** on the public host anyway, because
  `/api/v1/admin-auth/verify` is its only creator (D-0052) and PR 1 refuses it there. PR 2 is a
  second wall, not the first.
- **On a real domain later** (e.g. `example.com` and `admin.example.com`) the two hosts become the
  same _site_: `SameSite=Lax` no longer separates them, and a page on one subdomain can plant a
  cookie for the parent domain that the other receives ("cookie tossing"). Two changes for that day,
  cheap to do in PR 2 already:
  - On the staff host, when served over HTTPS, name the cookie `__Host-bk_admin` (`Secure`,
    `path=/`, no `Domain` is required by the browser for that prefix, so no sibling host can set or
    overwrite it). The public cookie stays `bk_session`. **Key the `__Host-` name on a real HTTPS
    signal** (a Vercel deployment, `VERCEL_ENV` present, which Vercel only serves over HTTPS), **not
    on `NODE_ENV`**: the e2e server runs `NODE_ENV=production` over `http://127.0.0.1`, and WebKit
    refuses `Secure` cookies there. Local and e2e keep the plain name (`session-token.ts` already
    explains why).
  - **One helper, `sessionCookieName(side)`, used by every reader, writer and deleter** of the session
    cookie. VERIFIED list at `2780b74`: `sessionCookieFromHeader` / `sessionTokensFromRequest`
    (`src/server/auth/request.ts:40`), `src/lib/current-actor.ts:33`,
    `src/app/api/v1/admin-auth/verify/route.ts:34-38` (writer), `src/app/api/v1/auth/logout/route.ts:17,23`,
    `src/app/api/v1/auth/logout-all/route.ts:23`, `src/app/api/v1/admin/auth/password/route.ts:30`.
    The public writers (`auth/login`, `auth/register`) keep `bk_session`. A missed one would leave a
    staff sign-out that does not delete `__Host-bk_admin`.
  - Pick the staff host as a sibling, never a parent, of the public host.

### 2.4 Origin check (`isSameSiteWrite`) and CSP on two hosts

- `isSameSiteWrite` keeps its behaviour on the public host: a write from the public host's page to the staff host
  carries `Origin: https://<public>` and `Host: <staff>`, so `isSameOriginRequest` refuses it; a staff
  page writing to the staff host passes. A Bearer-without-cookie write still passes (D-0042), and on
  the staff host there is nothing a bearer can reach: `/api/v1/auth/token` is refused there, and an
  administrator session is cookie-only (D-0061).
- **Tightening for the staff host (new, PR 1):** an unsafe-method request to the staff host must have
  `Sec-Fetch-Site` of `same-origin` or no `Sec-Fetch-Site` at all; `same-site` is refused too. This
  closes the real-domain case where a sibling subdomain is "same-site". It runs **before** the
  bearer-without-cookie early return in `isSameSiteWrite` (`src/proxy.ts:99-102`), so adding an
  `Authorization: Bearer` header cannot skip it on the staff host. Nothing on the public host
  changes, so native apps are unaffected.
- **CSP:** unchanged and per-request. `'self'` is evaluated per origin, so a staff page can load
  scripts from and connect to the staff host only, and a public page the public host only;
  `frame-ancestors 'none'` already stops either framing the other. Two optional staff-only tightenings,
  both after checking the admin pages do not need what they remove: `Referrer-Policy: no-referrer`
  (so a link out of the staff host does not send its hostname), and `img-src 'self' data:` if no admin
  page shows a third-party school photograph.

### 2.5 The access gate on each host

- **Until launch:** unchanged. One project means one `SITE_ACCESS_CODE`, and the gate runs first on
  both hosts, so both ask for the code. The browser stores Basic credentials per origin (ASSUMED,
  standard behaviour), so the owner types the code once per host per browser session.
- **At and after launch (recommended):** the public host opens with the existing deliberate act
  (`SITE_ACCESS_GATE=off` and `SITE_INDEXING=on`, D-0053); **the staff host keeps the gate.**
  `checkAccess` gets the side: on the staff side, `SITE_ACCESS_GATE=off` does not open it; only a new
  exact-value `STAFF_ACCESS_GATE=off` does. Trade-off: a shared code is not per-person, and it is one
  more prompt per browser session for staff; in return the admin sign-in form is not reachable by the
  whole internet, which takes away password-guessing and the D-0052 lock-out trade (a stranger burning
  the owner's daily authenticator allowance needs the password, but the code adds a wall in front of
  even trying). Owner question LATER-2.
- The cron path stays exempt from the gate on both hosts, so it relies on `CRON_SECRET` alone
  (32 or more characters; shorter or missing means the route answers 503 and does nothing).
- `/api/v1/health` on the staff host is behind the gate only until launch, and after launch only if
  LATER-2 keeps the staff gate.

### 2.6 The staff host is never indexed

- `robots.txt` on the staff host: always `User-agent: * / Disallow: /`, ignoring `SITE_INDEXING`.
- `X-Robots-Tag: noindex, nofollow` on **every** staff-host response, set in the proxy (the
  `next.config.ts` header follows `SITE_INDEXING` and cannot see the host at runtime). "Every" means
  the proxy wraps **its own return value**, whatever branch produced it: gate refusals (401/503),
  404s, the `/` 302, Origin refusals (403), the theme redirect, API pass-through and pages. Not
  only the happy path. One unit test per branch.
- `sitemap.xml` on the staff host: empty.
- No link to the staff host from any public page (section 2.2 copy change).

### 2.7 Previews

A Preview is a Vercel deployment, so with `STAFF_HOST` unset **admin is refused on every Preview
URL** (2.1), and every Preview URL serves the public side. A Preview that needs admin sets
`STAFF_HOST` to its own alias, with the variable scoped to Preview (and, if wanted, to that one Git
branch) only. D-0052's warning stands: do not sign in as an administrator on a Preview that reads
the live database. Section 3 step 7 asks the owner to check which database Preview uses.

## 3. What the owner does on Vercel and DNS

**Now (free, no DNS):**

1. Vercel -> project **bridgeknowledge** -> **Settings -> Domains -> Add Domain**. Type the staff
   hostname, e.g. `bridgeknowledge-staff.vercel.app` (any free `*.vercel.app` name). Environment:
   **Production**. No redirect. No Git branch. A `*.vercel.app` name needs no DNS and costs nothing
   (ASSUMED from Vercel's documented behaviour; the add screen says if the name is taken).
2. **Settings -> Environment Variables -> Add**: name `STAFF_HOST`, value the exact hostname from
   step 1, environment **Production** only. Not sensitive, but harmless to mark it so.
3. Leave `SITE_ACCESS_CODE`, `SITE_ACCESS_GATE` and `SITE_INDEXING` exactly as they are.
4. Do steps 1-2 **before** the routing PR is merged. Order matters: with `STAFF_HOST` unset, the
   merged code refuses admin on every host of every Vercel deployment (fail closed, section 2.1).
   The value is the bare hostname only: no `https://`, no `/`, no port.
5. After the deploy: open the staff link, enter the access code, sign in. Tell the session what each
   step showed. Then `docs/LINKS.md` gets the two links.
6. Separately (section 0 finding): check whether `ADMIN_2FA_KEY`, `CRON_SECRET` and
   `SECURITY_LOG_KEY` exist for **Production**. Safe ways to check, none of which shows a value:
   - In **Settings -> Environment Variables**, read only the variable **names** and the environment
     chips next to them (Production / Preview / Development). Do not click "reveal". Or run
     `vercel env ls production`, which lists names only.
   - `CRON_SECRET`, checked by behaviour:
     `curl -s -o /dev/null -w '%{http_code}' https://<public host>/api/v1/internal/worker/tick`
     with no `Authorization` header. **503** means missing or shorter than 32 characters; **401**
     means set (VERIFIED in `src/app/api/v1/internal/worker/tick/route.ts`).
   - `ADMIN_2FA_KEY`: there is no safe probe. Missing means every new administrator sign-in ends in
     "unavailable" after the right password; sessions that already exist are unaffected. If it is
     added or changed, stored authenticators need `pnpm admin:reset-2fa` (D-0052).
   - `SECURITY_LOG_KEY` missing is low: a random key per process is used, which is safe, but audit
     fingerprints then do not match across restarts (D-0052).
7. **Deployment Protection and Preview's database.** In **Settings -> Deployment Protection**,
   confirm Vercel Authentication covers Preview deployments and the per-deployment
   `*.vercel.app` URLs (the API shows `all_except_custom_domains`, VERIFIED; what that covers on
   this plan is ASSUMED). In **Settings -> Environment Variables**, look at which database the
   Preview-scoped `DATABASE_URL` points to (the host name in the Neon dashboard is enough; never
   paste the value). **If Preview uses the production database, that is a High finding** (D-0052:
   a Preview can then act on live data); say so to the session before any Preview gets
   `STAFF_HOST`.

Deployment Protection: leave it as it is. The current `all_except_custom_domains` setting already
lets both project domains through to our own gate (VERIFIED for the existing one; ASSUMED for the
added one, checked in step 5; coverage of Preview is step 7). Vercel's own Password Protection is a paid feature (ASSUMED; Pro add-on
or Enterprise) and is not needed: our gate does the same job.

**Later, at launch (costs money, owner's choice):** a real domain, for example `bridgeknowledge.com`
for the public side and `staff.bridgeknowledge.com` (or a separate domain) for staff. Bought at any
registrar, typically about USD 10-20 a year (ASSUMED, varies by name), or through Vercel. In Vercel:
Settings -> Domains -> add both; at the DNS provider: the records Vercel shows on that screen
(usually an `A` record for the apex and a `CNAME` to Vercel for the subdomain; Vercel shows the exact
values). Then change `STAFF_HOST`. A real domain is **not** needed for two links; it is needed for a
brand address, for email sending later, and for passkeys to survive (section 4.1).

**An agent must never, without the owner doing it or approving that exact step:** add, remove or
rename a domain or alias; add, change or delete any environment variable; change Deployment
Protection; buy a domain or change DNS; change `SITE_ACCESS_GATE`, `SITE_ACCESS_CODE` or
`SITE_INDEXING`; remove `bridgeknowledge-nine.vercel.app`; start a deploy, a redeploy or CI; run
`admin:reset-2fa` or `admin:promote` against production. Agents may make read-only GET calls to the
Vercel API and print names only, never values.

## 4. Faster sign-in

Constraint from the brief and from D-0052: nothing here weakens authentication, authorisation, or
the Origin/CSRF checks.

**Premise check:** D-0052 explicitly rejected "trusted device skipping 2FA" ("the weakest account
decides the strength"). A cookie that lets a remembered browser skip the authenticator would reverse
that decision; it is listed below so the owner sees why it is not recommended, not as an option to
build quietly.

### 4.1 Administrators

| Option                                                                                                                          | Steps after         | Security trade-off                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Effort / migration                                     |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| **a. Staff link lands straight on sign-in, then back to where you were** (staff `/` -> `/admin/claims` -> `/admin/login?next=`) | 1 link, 2 screens   | None. Uses the existing `requireAdminPage` redirect and `?next=` (VERIFIED). Comes free with PR 1.                                                                                                                                                                                                                                                                                                                                                                                                                       | S, no migration                                        |
| **b. Passkeys (WebAuthn) as the whole sign-in** (recommended next step)                                                         | 1 tap / fingerprint | **Stronger** than password + TOTP: phishing-resistant (bound to the staff hostname), and the device check (PIN/biometric) is the second factor. Keep password + authenticator as the fallback, and recovery codes. Needs a library (`@simplewebauthn/server`, a supply-chain surface D-0052 avoided) and device testing. **Passkeys are bound to the hostname**: registered on `*-staff.vercel.app`, they stop working when staff moves to a real domain, so do this **after** the staff hostname is final (BLOCKING-2). | L, **migration needed** (a credentials table)          |
| c. Longer idle limit (30 min -> e.g. 2 h), 8 h maximum kept                                                                     | fewer re-sign-ins   | Weaker on one axis: an unattended, unlocked laptop stays signed in longer. Not a change to how anyone proves who they are. Owner decision only.                                                                                                                                                                                                                                                                                                                                                                          | S (constants in `admin-auth.ts` + tests), no migration |
| d. Keep the gate's code in the password manager next to the admin password                                                      | autofill            | None (owner habit, no code).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | none                                                   |
| e. Trusted-device cookie that skips the authenticator                                                                           | 1 screen            | **Not recommended**: reverses D-0052; a stolen laptop or cookie plus a leaked password becomes full control. Would need a new decision superseding D-0052.                                                                                                                                                                                                                                                                                                                                                               | M, migration                                           |

### 4.2 Parents, schools and companies

| Option                                              | Security trade-off                                                                                                                                                                                               | Effort / migration                      |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| **a. "Remember me" already exists:** 30-day session | None new. Worth saying on the form ("You stay signed in on this device for 30 days").                                                                                                                            | S copy only                             |
| b. Password-manager and phone autofill              | None. Already `autocomplete` on the fields (VERIFIED); check iOS/Android autofill save on the real host once launched.                                                                                           | S, test only                            |
| c. Email sign-in link (magic link)                  | The email account becomes the key (same strength as a password reset by email). **Blocked**: no email provider yet (BLK-008, D-0052). Single-use, 15-minute, hashed tokens; same throttles as the password form. | M, **migration** (link tokens), blocked |
| d. Passkeys for families and schools                | Stronger than a password. Same library and hostname caveat as 4.1b, so only after the public domain is final.                                                                                                    | L, **migration**                        |
| e. "Sign in with Google / Apple"                    | Hands identity to a provider; this is the **auth-provider choice still open** in CLAUDE.md / D-0006. Not for a plan to decide.                                                                                   | owner decision first                    |

## 5. Build order (small PRs)

Each PR: a Claude Code session builds and runs `pnpm verify:all` plus `pnpm test:e2e` (all of these
touch `src/` or the proxy); a **fresh** Claude Code session reviews the pushed diff with the
authorisation checklist; Quinn reports findings; the owner decides (AGENTS.md section 13). CI is not
started while the Actions budget is $0 (until 1 December); local runs are recorded instead.

| #   | PR                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Tests written first                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Effort | Fresh authz review | Migration |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------ | --------- |
| 1   | **Host routing in the proxy.** `siteSides()` in `env.ts` (parse and validate `STAFF_HOST`, 2.1); one host-source helper used by both the side decision and `isSameOriginRequest`; a pure `sideOf(request)` and `refuseOtherSide(path, side)` in `src/server/http/` (beside `access-gate.ts`); proxy calls it right after the gate; public-side 404 by rewrite to Next's not-found; staff `/` redirect; staff `X-Robots-Tag` on the proxy's return value in every branch, robots and sitemap; staff `Sec-Fetch-Site` tightening before the bearer early return; `.env.example` and `docs/SECURITY.md`. | Unit (`tests/unit/proxy.test.ts`, `site-sides.test.ts`): every row of the table in 2.2 on both hosts; path variants `/administer`, `/admin-x`, `/api/v1/adminx`, `/ADMIN`, trailing slash, `/admin.rsc`, `/admin/login.rsc`, `/admin.segments/...`, `/%61dmin`, `/admin%2flogin`, `//admin`; `STAFF_HOST` parsing: scheme, path, port, wildcard and the public hostname refused in production (counts as unset, one `console.error`); `Host` variants: uppercase, trailing dot, `host:443`, comma list; a forged `x-forwarded-host: <staff>` on the public host stays public; unset on any Vercel deployment (Production or Preview) -> admin refused on every host; unset off Vercel and not production -> both served; staff write with `Sec-Fetch-Site: same-site` refused, also when it carries a Bearer header; public unchanged; gate still runs first on both; `X-Robots-Tag` present on the staff host for 401, 503, 403, 404, 302 and 200. e2e (**on a production build, `next build && next start`, not `next dev`**, because the `.rsc` and segment variants only exist there): second `baseURL` (`127.0.0.1:3000` as staff, `localhost:3000` as public, dev/test-only port form) with the admin specs moved to it; the path variants above repeated over HTTP. | M      | yes                | none      |
| 2   | **Sessions bound to their side** (defence in depth; after PR 1 no admin session can be created on the public host). Side passed from the HTTP layer into `actorFromCarriers`; admin resolves only on staff, non-admin only on public; one `sessionCookieName(side)` helper used by every reader, writer and deleter listed in 2.3; `__Host-bk_admin` on the staff host when on a Vercel deployment (HTTPS), plain name locally and in e2e.                                                                                                                                                            | Integration (real Postgres): an admin session's cookie sent to the public host is anonymous; a parent's cookie sent to the staff host is anonymous; admin sign-in on the public host is 404; **after sign-out on the staff host the old token no longer resolves and the response's `Set-Cookie` deletes `__Host-bk_admin`** (same for logout-all and the password change); extend `admin-session-carrier.test.ts`. Unit: cookie name and attributes per side, with and without `VERCEL_ENV` (not keyed on `NODE_ENV`); a static test that no file outside the helper names the cookie.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | M      | yes                | none      |
| 3   | **Copy and header.** Remove the public form's admin link when `STAFF_HOST` is set; staff-host header shows admin nav only (Gemini designs, then built here).                                                                                                                                                                                                                                                                                                                                                                                                                                          | e2e: public `/login` has no admin link and axe passes; staff pages have no link to a public-only path; Arabic copy (RTL) still passes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | S      | yes (light)        | none      |
| 4   | **Gate per side at launch.** `checkAccess` takes the side; `STAFF_ACCESS_GATE=off` is the only way to open the staff host. Only if the owner answers LATER-2 "keep it".                                                                                                                                                                                                                                                                                                                                                                                                                               | Unit (`access-gate.test.ts`): with `SITE_ACCESS_GATE=off`, public open, staff still 401; staff open only with exact `STAFF_ACCESS_GATE=off`; cron exempt on both.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | S      | yes                | none      |
| 5   | **Docs.** `docs/LINKS.md` two links; `PRODUCTION_CHECKLIST_42.md` / `PRODUCTION_READINESS.md` steps; the decision record into `docs/DECISIONS.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                    | none                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | S      | no                 | none      |
| 6   | **Admin passkeys** (only after BLOCKING-2 and LATER-3).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Unit: challenge, origin and RP ID checks, counter; integration: register, sign in, revoke, fallback to password + authenticator; e2e with Chromium's virtual authenticator.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | L      | yes                | **yes**   |

PRs 1 and 2 can be one PR if the reviewer prefers; 1 alone is already safe to ship (it only removes
reachability), but until PR 3 it leaves the broken links listed in 2.2 (the public form's
`/admin/login` link, and the admin sign-in page's `/login` and `/support` links on the staff host). **After PR 1 deploys, verify on the live hosts with `curl`** (owner-run or with the
owner's go-ahead): public `/admin/login` 404, public `/api/v1/admin-auth/login` 404, staff `/schools`
404, staff `/` 302 to `/admin/claims`, staff `robots.txt` disallow-all, both hosts 401 without the code.

**No migration is needed for PRs 1-5.** Passkeys (PR 6), a magic link (4.2c) or a trusted-device
cookie (4.1e) would each need one.

### Draft decision record (do not paste until PR 5; renumber if taken)

D-0069 is the highest record on `main`, but **D-0070 is already taken on `origin/daily/hero-photo`**
(VERIFIED, 30 Nov 2026). The draft uses **D-0071**. Re-check every remote branch at PR 5 and renumber
if it has been taken by then.

```markdown
## D-0071 — Two hostnames on one project: a public side and a staff side

**Status:** Proposed. **Amends D-0052 item 1**: the public sign-in form's pointer to `/admin/login`
is removed wherever `STAFF_HOST` is set. **Amends D-0053**: `SITE_ACCESS_GATE=off` no longer opens
the staff side (item 7). Relies on D-0042 (Origin check, CSP) and D-0061 (administrator session is
cookie-only).

### Decision

1. One Vercel project, two hostnames. `STAFF_HOST` (exact hostname, `src/lib/env.ts`) names the
   staff side; every other host is the public side. `src/proxy.ts` decides the side from `Host`
   right after the access gate.
2. The public side answers 404 to `/admin`, `/admin/**`, `/api/v1/admin`, `/api/v1/admin/**`
   and `/api/v1/admin-auth/**`. The staff side serves only those, plus sign-out, the language
   switch, health, the cron tick and static assets; its `/` redirects to `/admin/claims`; every
   other path is 404. Matching is by path segment.
3. `STAFF_HOST` is validated when read (bare hostname on Vercel and in production; never the
   public hostname); invalid counts as unset. Unset on any Vercel deployment, Preview included,
   the staff side does not exist (fails closed). Only off Vercel and outside production does one
   host serve both, as before.
4. An administrator session resolves only on the staff side and a non-administrator session only
   on the public side. This is defence in depth: `/api/v1/admin-auth/verify` is the only creator of
   an administrator session and the public side already refuses it. On a Vercel deployment the
   staff cookie is `__Host-bk_admin`, named through one helper.
5. Staff-side writes must be `Sec-Fetch-Site: same-origin` or carry no such header, checked before
   the bearer-without-cookie exemption.
6. The staff side is never indexed: robots disallow-all, `X-Robots-Tag: noindex, nofollow` on
   every response the proxy returns there (refusals included), empty sitemap, whatever
   `SITE_INDEXING` says.
7. The access gate applies to both until launch. At launch `SITE_ACCESS_GATE=off` opens the public
   side only; the staff side opens only with `STAFF_ACCESS_GATE=off`. (Only if the owner keeps it.)

### Rejected

- A second Vercel project with a role variable: two builds racing `prepare-database.ts` on one
  database, a duplicated cron, two copies of every variable.
- Redirecting `/admin` on the public host to the staff host: it would print the staff address.
- A trusted-device cookie that skips the authenticator: rejected in D-0052, still rejected.

### Consequences

- The owner adds the staff hostname and `STAFF_HOST` in Vercel before the routing deploys.
- Passkeys, when built, are bound to the staff hostname; build them after it is final.
- D-0052's pointer from the public sign-in form to `/admin/login` is removed where `STAFF_HOST`
  is set.
```

## 6. Open questions for the owner

- **BLOCKING-1. The staff hostname.** Which `*.vercel.app` name (free), or wait for a real domain?
  Needed before PR 1 can be merged, because the variable must be set first.
- **BLOCKING-2. Real domain or not, and when.** Two links work today on free `*.vercel.app` names.
  A real domain changes the cookie rules (2.3) and decides where passkeys live. Needed before PR 6
  only; not before PR 1.
- **LATER-1. Staff host for non-public pages:** 404 (recommended) or redirect to the public host?
- **LATER-2. After launch, does the staff host keep the access code?** Recommended yes (2.5).
- **LATER-3. Passkeys for administrators:** approve a new dependency (`@simplewebauthn/server`) and a
  migration?
- **LATER-4. Admin idle limit:** keep 30 minutes, or accept a longer one (4.1c)?
- **LATER-5. Email provider** (BLK-008): needed for any email sign-in link for families and schools.
- **LATER-6. Health on the public host after launch:** keep, or staff-only? It reports database and
  catalogue status.
- **LATER-7. Vercel plan:** the API did not show the plan. Hobby is for non-commercial use under
  Vercel's terms (ASSUMED from their published terms); a paying business usually needs Pro.
- **Not a question, a check:** the section 0 finding about `ADMIN_2FA_KEY`, `CRON_SECRET` and
  `SECURITY_LOG_KEY` not being listed for Production.

## Review fixes applied (after an independent review of `94029c2`)

The review found no High findings and kept the core design. Changed in this revision:

- **M1.** "Admin on exactly one hostname" now holds for Production only. On any Vercel deployment,
  Preview included, an unset `STAFF_HOST` refuses admin; a Preview that needs admin sets its own
  alias, scoped to Preview. Section 3 step 7 is new: check Deployment Protection coverage and
  Preview's database.
- **M2.** The `__Host-bk_admin` rename goes through one `sessionCookieName(side)` helper and reaches
  every reader, writer and deleter (list in 2.3, VERIFIED). It is keyed on a Vercel deployment, not
  `NODE_ENV`. Sign-out test added.
- **M3.** The draft is D-0071, because D-0070 is taken on `origin/daily/hero-photo`. It now says it
  amends D-0052 item 1 and D-0053, and that PR 2 is defence in depth.
- **M4.** The staff `X-Robots-Tag` wraps every proxy return, with a test per branch.
- **M5.** `STAFF_HOST` is parsed and validated when read, compared with the raw `Host` header, and
  must not equal the public hostname. Test cases added.
- **Low (L1-L9).**
  - L1: path variants, tested on a production build.
  - L2: the public 404 is Next's own not-found.
  - L3: public session lifetime corrected (VERIFIED in `auth.service.ts`).
  - L4: one host-source helper, and the `Sec-Fetch-Site` check runs before the bearer exemption.
  - L5: links broken until PR 3 are listed.
  - L6: `/_next/static` wording; staff health is gated only until launch.
  - L7: see M3.
  - L8: the cron route relies on `CRON_SECRET` alone.
  - L9: see M2.
- **Section 3 step 6.** Safe ways to check the missing Production variables. Names and the cron's
  503/401 only; there is no probe for `ADMIN_2FA_KEY`.

One choice made here that the review did not specify: M1/M5 ask for a bare hostname in
production, yet the e2e server runs `NODE_ENV=production`. So a port is accepted only off Vercel
for a loopback host (2.1). The next reviewer should confirm that.
