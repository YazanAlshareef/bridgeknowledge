import { describe, expect, it } from "vitest";

import {
  bearerTokenFromHeader,
  sessionTokensFromRequest,
} from "@/server/auth/request";
import { SESSION_COOKIE } from "@/server/auth/session-token";

const request = (headers: Record<string, string>) =>
  new Request("http://bk.example/api/v1/auth/me", { headers });

describe("bearerTokenFromHeader", () => {
  it("reads a bearer token, case-insensitively on the scheme", () => {
    expect(bearerTokenFromHeader("Bearer abc.def")).toBe("abc.def");
    expect(bearerTokenFromHeader("bearer abc")).toBe("abc");
  });

  it("ignores anything that is not a bearer token", () => {
    for (const value of [
      null,
      "",
      "Bearer",
      "Bearer   ",
      "Basic dXNlcjpw",
      "abc",
    ]) {
      expect(bearerTokenFromHeader(value), String(value)).toBeUndefined();
    }
  });
});

describe("sessionTokensFromRequest", () => {
  it("accepts the session from a bearer header, for native apps", () => {
    expect(
      sessionTokensFromRequest(
        request({ authorization: "Bearer from-header" }),
      ),
    ).toEqual(["from-header"]);
  });

  it("offers the cookie first and the bearer token second", () => {
    // Both are tried in this order, so a stale cookie left in a native
    // app's cookie jar cannot hide a valid bearer token (found in review).
    expect(
      sessionTokensFromRequest(
        request({
          cookie: `${SESSION_COOKIE}=from-cookie`,
          authorization: "Bearer from-header",
        }),
      ),
    ).toEqual(["from-cookie", "from-header"]);
  });

  it("ignores a malformed cookie instead of failing the request", () => {
    // decodeURIComponent throws on a broken escape; that was a 500 on
    // /api/v1/auth/me (found in review).
    expect(
      sessionTokensFromRequest(
        request({
          cookie: `${SESSION_COOKIE}=%E0%A4%A`,
          authorization: "Bearer from-header",
        }),
      ),
    ).toEqual(["from-header"]);
  });
});
