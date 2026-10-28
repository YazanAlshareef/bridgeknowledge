import type { db as dbFactory } from "@/server/db/client";
import { sessions } from "@/server/db/schema";

import { createSessionToken, hashSessionToken } from "./session-token";

type Executor = Pick<ReturnType<typeof dbFactory>, "insert">;

/**
 * The one place a session row is written. `AuthService` (public roles) and
 * `AdminAuthService` (administrators, after the second step) both call it, so
 * the token is made and hashed the same way; they differ in lifetime and in
 * `twoFactorAt`.
 */
export async function insertSession(
  executor: Executor,
  params: {
    userId: string;
    ttlMs: number;
    userAgent?: string;
    /** Set only by the administrator flow, when the second step was passed. */
    twoFactorAt?: Date;
  },
): Promise<{ token: string; expiresAt: Date }> {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + params.ttlMs);

  await executor.insert(sessions).values({
    userId: params.userId,
    tokenHash: hashSessionToken(token),
    expiresAt,
    // Truncated: enough to recognise a device, not a fingerprint.
    userAgent: params.userAgent?.slice(0, 200) ?? null,
    twoFactorAt: params.twoFactorAt ?? null,
  });

  return { token, expiresAt };
}
