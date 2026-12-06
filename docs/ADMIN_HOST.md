# The admin link and the public link

One website, two addresses (D-0074):

| Address                                                         | Who it is for | What it shows                                                                             |
| --------------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| The public address (`NEXT_PUBLIC_APP_URL`)                      | Everyone      | The whole site. `/admin/...` answers "page not found" here.                               |
| The admin address (`ADMIN_HOST`), e.g. `bridgeknowledge-admin…` | Admins only   | The admin area. Its home opens `/admin/claims`; public pages send you to the public site. |

The admin address is **not a secret and not the lock**. The lock is still the administrator's password and the code from
the authenticator app (D-0052). The admin address only keeps the admin sign-in off the public site.

## The sign-in pop-up you see today is not the admin login

A small browser box asking for a username (or email) and password, before any page loads, is the **pre-launch access
gate** (D-0053). It covers the whole site, public pages included, until it is switched off. Two more things can look
similar:

- **A Vercel log-in page** ("Log in to Vercel"), when you open a deployment from the Vercel dashboard. That is Vercel's
  own Deployment Protection on the long per-deployment addresses. Visitors never see it on the production address.
- **The real admin sign-in**: a page of this site, at `/admin/login`, asking for email, password and a 6-digit code.

To open the public site (the owner's decision, D-0071): in Vercel, Settings > Environment Variables, Production, set
`SITE_ACCESS_GATE` = `off` and `SITE_INDEXING` = `on`, then Deployments > the latest Production deployment > **...** >
Redeploy. The pop-up then disappears for everyone.

## Set up the admin address on Vercel (about 5 minutes)

Do this after the pull request that added it is merged.

1. **Add the second address.** Vercel > the project > Settings > **Domains** > Add Domain. Type
   `bridgeknowledge-admin.vercel.app` (any free `something.vercel.app` name works; if it is taken, try
   `bridgeknowledge-staff.vercel.app` or similar). Choose "Connect to an environment: Production". Save.
   Later, with your own domain, add `admin.yourdomain.com` the same way and follow the DNS record Vercel shows.
2. **Tell the site which address is the admin one.** Settings > Environment Variables > Add. Key `ADMIN_HOST`, value
   the address from step 1 **without** `https://` (e.g. `bridgeknowledge-admin.vercel.app`). Tick **Production** only.
   For two admin addresses, separate them with a comma.
3. **Check the public address.** `NEXT_PUBLIC_APP_URL` (Production) must be the public address, e.g.
   `https://bridgeknowledge-nine.vercel.app`, never the admin one.
4. **Redeploy.** Deployments > latest Production deployment > **...** > Redeploy.
5. **Check it.**
   - `https://<admin address>/` opens the admin sign-in (or the claims queue if you are signed in).
   - `https://<public address>/admin/login` shows "page not found".
   - `https://<public address>/` shows the public home page.

Admins sign in again once on the new address: a sign-in belongs to the address it was made on.

**To undo:** delete `ADMIN_HOST` and redeploy. The admin area is then back on every address, as before.

## Details

- Admin API routes (`/api/v1/admin/...`, `/api/v1/admin-auth/...`) follow the pages: 404 on the public address.
- The admin address is always `noindex` and its `robots.txt` refuses every crawler, whatever `SITE_INDEXING` says.
- The public sign-in page stops showing the "Administrator? Sign in here" link once `ADMIN_HOST` is set.
- Preview deployments are not split (leave `ADMIN_HOST` off Preview), so a branch preview keeps everything on one
  address for testing.
- The pre-launch gate, while it is on, still covers both addresses.
- Code: `src/server/http/admin-host.ts` (the rule), `src/proxy.ts` (applies it), `tests/unit/admin-host.test.ts`.
