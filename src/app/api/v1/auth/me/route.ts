import {
  bearerTokenFromHeader,
  sessionCookieFromHeader,
} from "@/server/auth/request";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AuthService } from "@/server/services/auth.service";

export const dynamic = "force-dynamic";

const auth = new AuthService();

/**
 * Who the caller is, from the platform's point of view.
 *
 * 200 with `{ actor: { kind: "anonymous" } }` rather than a 401 when nobody is
 * signed in: "are you logged in?" is a question with a valid negative answer,
 * and a mobile client should not have to treat that as an error.
 */
export const GET = withErrorHandling(async (request: Request) => {
  const actor = await auth.actorFromCarriers({
    cookie: sessionCookieFromHeader(request.headers.get("cookie")),
    bearer: bearerTokenFromHeader(request.headers.get("authorization")),
  });
  return jsonOk({ actor });
});
