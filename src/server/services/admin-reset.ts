import { and, eq, isNull, sql } from "drizzle-orm";

import {
  generateEnrolmentCode,
  hashEnrolmentCode,
} from "@/server/auth/admin-2fa";
import { db } from "@/server/db/client";
import {
  adminCredentials,
  adminEnrolmentCodes,
  adminLoginChallenges,
  adminRecoveryCodes,
  sessions,
  users,
} from "@/server/db/schema";
import { ADMIN_ENROLMENT_CODE_TTL_MS } from "@/server/domain/admin-auth";
import { recordAdminAudit } from "@/server/services/admin-audit";

export type ResetResult =
  | { status: "reset"; userId: string; enrolmentCode: string }
  | { status: "not_found" }
  | { status: "not_admin" };

/**
 * Make the one-time enrolment code that lets this account set up its first
 * authenticator (D-0052), replacing any earlier one, and return it. It is shown
 * to the person running the script and nowhere else: only a hash is stored, it
 * lives 24 hours and works once.
 */
export async function issueEnrolmentCode(
  userId: string,
  executor: Pick<ReturnType<typeof db>, "insert"> = db(),
): Promise<string> {
  const code = generateEnrolmentCode();
  const now = new Date();
  await executor
    .insert(adminEnrolmentCodes)
    .values({
      userId,
      codeHash: hashEnrolmentCode(code),
      expiresAt: new Date(now.getTime() + ADMIN_ENROLMENT_CODE_TTL_MS),
      createdAt: now,
    })
    .onConflictDoUpdate({
      target: adminEnrolmentCodes.userId,
      set: {
        codeHash: hashEnrolmentCode(code),
        expiresAt: new Date(now.getTime() + ADMIN_ENROLMENT_CODE_TTL_MS),
        createdAt: now,
        usedAt: null,
      },
    });
  await recordAdminAudit(
    { eventType: "enrolment_code_issued", outcome: "success", userId },
    executor,
  );
  return code;
}

/**
 * Forget an administrator's authenticator and recovery codes (D-0052): for the
 * day both the phone and the codes are lost. It needs database access, which
 * is the point - it is `pnpm admin:reset-2fa`, never a route. Their sessions
 * end and they enrol again at their next sign-in; their password is untouched.
 * Returns what happened and the new one-time enrolment code, to be shown once.
 */
export async function resetAdminTwoFactor(email: string): Promise<ResetResult> {
  const [user] = await db()
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(sql`lower(${users.email})`, email.trim().toLowerCase()))
    .limit(1);
  if (!user) return { status: "not_found" };
  if (user.role !== "admin") return { status: "not_admin" };

  const enrolmentCode = await db().transaction(async (tx) => {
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
    // They must enrol again, and a password alone must not be enough to do it.
    return issueEnrolmentCode(user.id, tx);
  });
  return { status: "reset", userId: user.id, enrolmentCode };
}
