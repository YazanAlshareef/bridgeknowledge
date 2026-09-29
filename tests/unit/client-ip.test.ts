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

  it("ignores loopback, which Next itself reports for local connections", () => {
    // Next's server fills x-forwarded-for from the socket, so a local run is
    // not header-less: every local registration arrived as 127.0.0.1 and
    // shared one rate-limit bucket, which locked out the e2e suite. A
    // loopback address is never a remote client, so it counts as unknown.
    for (const loopback of [
      "127.0.0.1",
      "127.0.0.53",
      "::1",
      "::ffff:127.0.0.1",
    ]) {
      expect(
        clientIp(request({ "x-forwarded-for": loopback })),
        loopback,
      ).toBeNull();
      expect(clientIp(request({ "x-real-ip": loopback })), loopback).toBeNull();
    }
    // A real address behind a local proxy is still found.
    expect(
      clientIp(request({ "x-forwarded-for": "203.0.113.7, 127.0.0.1" })),
    ).toBe("203.0.113.7");
  });
});
