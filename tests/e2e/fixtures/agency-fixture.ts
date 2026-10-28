/**
 * Make an existing account a (paused) agency account for the end-to-end tests.
 *
 *   pnpm e2e:agency <email>
 *
 * Agency sign-up is closed (D-0052), so the only way to have one is a row. The
 * test registers a student through the site, then this changes its role to
 * `agent` and gives it a profile, exactly what the old sign-up wrote.
 */
import { eq, sql } from "drizzle-orm";

import { db } from "@/server/db/client";
import { agentProfiles, users } from "@/server/db/schema";

async function main(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error("Usage: pnpm e2e:agency <email>");
  const [user] = await db()
    .update(users)
    .set({ role: "agent" })
    .where(eq(sql`lower(${users.email})`, email))
    .returning({ id: users.id });
  if (!user) throw new Error(`No account with the email ${email}.`);
  await db()
    .insert(agentProfiles)
    .values({ userId: user.id, fullName: "Paused Agency" })
    .onConflictDoNothing();
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
