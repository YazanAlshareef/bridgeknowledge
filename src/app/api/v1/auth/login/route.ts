import { cookies } from "next/headers";

import {
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/server/auth/session-token";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AuthService } from "@/server/services/auth.service";

export const dynamic = "force-dynamic";

const auth = new AuthService();

export const POST = withErrorHandling(async (request: Request) => {
  const session = await auth.signIn(
    await request.json(),
    request.headers.get("user-agent") ?? undefined,
  );

  const store = await cookies();
  store.set(
    SESSION_COOKIE,
    session.token,
    sessionCookieOptions(session.expiresAt.getTime() - Date.now()),
  );

  return jsonOk({ userId: session.userId, role: session.role });
});
