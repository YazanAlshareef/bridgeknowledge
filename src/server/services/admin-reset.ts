import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/server/db/client";
import {
  adminCredentials,
  adminLoginChallenges,
  adminRecoveryCodes,
  sessions,
  users,
} from "@/server/db/schema";
import { recordAdminAudit } from "@/server/services/admin-audit";

export type ResetResult =
  | { status: "reset"; userId: string }
  | { status: "not_found" }
  | { status: "not_admin" };

/**
 * Forget an administrator's authenticator and recovery codes (D-0052): for the
 * day both the phone and the codes are lost. It needs database access, which
 * is the point - it is `pnpm admin:reset-2fa`, never a route. Their sessions
 * end and they enrol again at their next sign-in; their password is untouched.
 * Returns what happened and nothing secret.
 */
export async function resetAdminTwoFactor(email: string): Promise<ResetResult> {
  const [user] = await db()
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(sql`lower(${users.email})`, email.trim().toLowerCase()))
    .limit(1);
  if (!user) return { status: "not_found" };
  if (user.role !== "admin") return { status: "not_admin" };

  await db().transaction(async (tx) => {
    await tx
      .delete(adminCredentials)
      .where(eq(adminCredentials.userId, user.id));
    await tx
      .delete(adminRecoveryCodes)
      .where(eq(adminRecoveryCodes.userId, user.id));
    await tx
      .delete(adminLoginChallenges)
      .where(eq(adminLoginChallenges.userId, user.id));
    await tx
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)));
    await recordAdminAudit(
      { eventType: "two_factor_reset", outcome: "success", userId: user.id },
      tx,
    );
  });
  return { status: "reset", userId: user.id };
}
