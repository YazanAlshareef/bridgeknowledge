import { describe, expect, it } from "vitest";

import {
  bearerTokenFromHeader,
  sessionTokenFromRequest,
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

describe("sessionTokenFromRequest", () => {
  it("accepts the session from a bearer header, for native apps", () => {
    expect(
      sessionTokenFromRequest(request({ authorization: "Bearer from-header" })),
    ).toBe("from-header");
  });

  it("prefers the cookie when a browser sends both", () => {
    expect(
      sessionTokenFromRequest(
        request({
          cookie: `${SESSION_COOKIE}=from-cookie`,
          authorization: "Bearer from-header",
        }),
      ),
    ).toBe("from-cookie");
  });
});
