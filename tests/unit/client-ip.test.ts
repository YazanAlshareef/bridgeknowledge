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
  describe("one client, one key", () => {
    const key = (address: string) =>
      clientIp(request({ "x-forwarded-for": address }));

    it("does not let an IPv6 zone id make a new key", () => {
      // fe80::1%z0, %z1, ... each used to pass and get a fresh bucket.
      const keys = new Set(
        ["z0", "z1", "z2", "eth0"].map((zone) => key(`fe80::1%${zone}`)),
      );
      expect(keys.size).toBe(1);
      expect([...keys][0]).toBe("fe80:0:0:0::/64");
    });

    it("gives every spelling of one IPv6 address the same key", () => {
      const keys = new Set(
        [
          "2001:db8::1",
          "2001:DB8::1",
          "2001:db8:0::1",
          "2001:0db8::1",
          "2001:db8::0:1",
          "2001:db8:0:0:0:0:0:1",
        ].map(key),
      );
      expect(keys.size).toBe(1);
      expect([...keys][0]).toBe("2001:db8:0:0::/64");
    });

    it("keys IPv6 on the /64, so a customer's whole block is one client", () => {
      expect(key("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(
        key("2001:db8:1:2::9"),
      );
      expect(key("2001:db8:1:3::9")).not.toBe(key("2001:db8:1:2::9"));
    });

    it("treats an IPv4-mapped IPv6 address as the IPv4 address", () => {
      expect(key("::ffff:203.0.113.7")).toBe("203.0.113.7");
    });

    it("keeps two different IPv4 clients apart", () => {
      expect(key("203.0.113.7")).not.toBe(key("203.0.113.8"));
    });

    it("sees loopback through every spelling, zone ids included", () => {
      for (const loopback of [
        "::1%x",
        "0:0:0:0:0:0:0:1",
        "::0001",
        "0000:0000:0000:0000:0000:0000:0000:0001",
        "127.1.2.3",
      ]) {
        expect(key(loopback), loopback).toBeNull();
      }
    });

    it("refuses what is not an address at all", () => {
      for (const junk of ["x", "999.1.1.1", "1.2.3", "fe80::zz", "<script>"]) {
        expect(key(junk), junk).toBeNull();
      }
    });
  });
});
