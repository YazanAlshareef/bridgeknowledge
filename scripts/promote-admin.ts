/**
 * Make an existing account an administrator.
 *
 *   pnpm admin:promote someone@example.com
 *
 * There is deliberately no web page or API route for this: `admin` bypasses
 * every ownership check, so becoming one needs access to the database, not
 * just to the site. Run it with DATABASE_URL pointing at the database whose
 * account you mean (locally that comes from .env.local).
 *
 * The account must already exist (register it on the site first). Its
 * sessions are revoked, so the new role takes effect on the next sign-in
 * rather than silently widening a session that is already open.
 *
 * An administrator signs in at /admin/login with a second step (D-0052), not at
 * the public sign-in. A promoted account has no authenticator yet, so its first
 * sign-in there goes through setup before any session is issued. For the very
 * first administrator the site can do this itself: see /admin/bootstrap.
 */
import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/server/db/client";
import { sessions, users } from "@/server/db/schema";

async function main(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    console.error("Usage: pnpm admin:promote <email>");
    process.exit(2);
  }

  const [user] = await db()
    .update(users)
    .set({ role: "admin", updatedAt: new Date() })
    .where(eq(sql`lower(${users.email})`, email))
    .returning({ id: users.id });

  if (!user) {
    console.error(`No account with the email ${email}. Register it first.`);
    process.exit(1);
  }

  await db()
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)));

  console.warn(
    `${email} is now an administrator. Sign in at /admin/login; you will set up an authenticator first.`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Promotion failed:", error);
    process.exit(1);
  });
