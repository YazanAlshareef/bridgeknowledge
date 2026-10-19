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
 * sign-in there goes through setup before any session is issued, and setup needs
 * the one-time enrolment code this script prints (shown once; a hash is stored; it works until setup is finished, for up to 24 hours). For the very
 * first administrator the site can do this itself: see /admin/bootstrap.
 */
import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/server/db/client";
import { adminCredentials, sessions, users } from "@/server/db/schema";
import { issueEnrolmentCode } from "@/server/services/admin-reset";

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

  const [credential] = await db()
    .select({ enrolledAt: adminCredentials.enrolledAt })
    .from(adminCredentials)
    .where(eq(adminCredentials.userId, user.id))
    .limit(1);
  if (credential?.enrolledAt) {
    console.warn(
      `${email} is now an administrator and already has an authenticator. Sign in at /admin/login.`,
    );
    return;
  }

  // First-time setup needs this one-time code as well as the password, so
  // whoever merely knows the password cannot enrol an authenticator first.
  // Printed once, here, and stored only as a hash; valid for 24 hours.
  const code = await issueEnrolmentCode(user.id);
  console.warn(
    `${email} is now an administrator. Sign in at /admin/login; you will set up an authenticator first.`,
  );
  console.warn(
    `Enrolment code (shown once, valid 24 hours, usable until you finish setting up the authenticator): ${code}`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Promotion failed:", error);
    process.exit(1);
  });
