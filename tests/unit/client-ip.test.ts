import { describe, expect, it } from "vitest";

import { clientIp } from "@/server/http/client-ip";

const request = (headers: Record<string, string>) =>
  new Request("http://bk.example/api/v1/auth/register", { headers });

describe("clientIp", () => {
  it("prefers the platform's x-real-ip", () => {
    expect(
      clientIp(
        request({
          "x-real-ip": "203.0.113.7",
          "x-forwarded-for": "198.51.100.1",
        }),
      ),
    ).toBe("203.0.113.7");
  });

  it("takes the first, original client from x-forwarded-for", () => {
    expect(
      clientIp(
        request({ "x-forwarded-for": "203.0.113.7, 10.0.0.1, 10.0.0.2" }),
      ),
    ).toBe("203.0.113.7");
  });

  it("returns null on a direct connection with neither header", () => {
    expect(clientIp(request({}))).toBeNull();
    expect(clientIp(request({ "x-forwarded-for": " " }))).toBeNull();
  });
});
