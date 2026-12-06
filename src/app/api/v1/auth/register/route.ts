import { after } from "next/server";
import { cookies } from "next/headers";

import { currentLocale, setLocaleCookie } from "@/lib/locale-server";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/server/auth/session-token";
import {
  jsonCreated,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { clientIp } from "@/server/http/client-ip";
import {
  consumeAttempt,
  REGISTRATION_LIMIT,
} from "@/server/security/rate-limit";
import { logSecurityEvent } from "@/server/security/security-log";
import { AccountEmailService } from "@/server/services/account-email.service";
import { AuthService } from "@/server/services/auth.service";

export const dynamic = "force-dynamic";

const auth = new AuthService();
const accountEmail = new AccountEmailService();

export const POST = withErrorHandling(async (request: Request) => {
  // Per client address, when the platform reports one. Without an address
  // (a local connection; see clientIp) there is nothing meaningful to count
  // by, and a shared "unknown" bucket would throttle every local run together.
  const ip = clientIp(request);
  if (ip) {
    try {
      await consumeAttempt(`register:${ip}`, REGISTRATION_LIMIT);
    } catch (caught) {
      logSecurityEvent("registration_rate_limited", { clientIp: ip });
      throw caught;
    }
  }

  // Record the language the visitor is using as the account's language,
  // unless the client chose one. Without this every account was stored as
  // English, including ones created on the Arabic site.
  const body = await readJsonBody(request);
  const session = await auth.register(
    body !== null && typeof body === "object" && !("preferredLocale" in body)
      ? { ...body, preferredLocale: await currentLocale() }
      : body,
  );

  const store = await cookies();
  store.set(
    SESSION_COOKIE,
    session.token,
    sessionCookieOptions(session.expiresAt.getTime() - Date.now()),
  );
  // The account's language, so it follows the account to this browser.
  await setLocaleCookie(session.preferredLocale);

  // The verification email goes after the response (D-0071): registration
  // must not wait on, or fail because of, a mail provider.
  const userId = session.userId;
  after(() => accountEmail.sendVerification(userId));

  // The token is set as an httpOnly cookie and deliberately NOT echoed in the
  // body: a token in a JSON response is a token script can read, which is the
  // whole thing httpOnly exists to prevent.
  return jsonCreated({ userId: session.userId, role: session.role });
});
