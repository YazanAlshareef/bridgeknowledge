import { vercelEnvironment } from "@/lib/env";

/**
 * The reference page is for the team: 404 on every Vercel deployment
 * (production and previews alike). Anywhere `VERCEL_ENV` is unset, local and
 * the e2e server (`next start`, NODE_ENV=production), it is served.
 */
export function designSystemHidden(): boolean {
  return vercelEnvironment() !== undefined;
}
