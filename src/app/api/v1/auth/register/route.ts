import { cookies } from "next/headers";

import {
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/server/auth/session-token";
import {
  jsonCreated,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AuthService } from "@/server/services/auth.service";

export const dynamic = "force-dynamic";

const auth = new AuthService();

export const POST = withErrorHandling(async (request: Request) => {
  const session = await auth.register(await readJsonBody(request));

  const store = await cookies();
  store.set(
    SESSION_COOKIE,
    session.token,
    sessionCookieOptions(session.expiresAt.getTime() - Date.now()),
  );

  // The token is set as an httpOnly cookie and deliberately NOT echoed in the
  // body: a token in a JSON response is a token script can read, which is the
  // whole thing httpOnly exists to prevent.
  return jsonCreated({ userId: session.userId, role: session.role });
});
