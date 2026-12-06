import { vercelEnvironment } from "@/lib/env";

/**
 * The reference page is for the team: 404 on every Vercel deployment
 * (production and previews alike). Anywhere `VERCEL_ENV` is unset, local and
 * the e2e server (`next start`, NODE_ENV=production), it is served. After
 * launch, a host that does not set `VERCEL_ENV` (a self-hosted `next start`)
 * still serves this page; an explicit opt-in such as `DESIGN_SYSTEM_PAGE=on`
 * would be the stricter option if wanted.
 */
export function designSystemHidden(): boolean {
  return vercelEnvironment() !== undefined;
}
