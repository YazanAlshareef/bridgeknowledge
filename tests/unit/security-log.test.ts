import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { digest, securityEventLine } from "@/server/security/security-log";

/**
 * The security log must never become the leak it is meant to help detect.
 * These pin what can and cannot appear in a line.
 */
describe("security event line", () => {
  const userId = "b3f1c2de-1111-4222-8333-944455556666";
  const ip = "203.0.113.50";
  const line = securityEventLine(
    "sign_in_failed",
    { userId, clientIp: ip, reason: "reject" },
    new Date("2026-10-10T01:00:00Z"),
  );

  it("is one line of JSON with the event and time", () => {
    expect(line).not.toContain("\n");
    expect(JSON.parse(line)).toMatchObject({
      type: "security",
      event: "sign_in_failed",
      at: "2026-10-10T01:00:00.000Z",
      reason: "reject",
    });
  });

  it("carries a digest of the user and address, never either itself", () => {
    expect(line).not.toContain(userId);
    expect(line).not.toContain(ip);
    expect(JSON.parse(line)).toMatchObject({
      user: digest(userId),
      client: digest(ip),
    });
  });

  it("omits what it was not given", () => {
    const bare = JSON.parse(securityEventLine("registration_bot_rejected"));
    expect(Object.keys(bare).sort()).toEqual(["at", "event", "type"]);
  });

  it("is keyed: it is not the plain SHA-256 an attacker could precompute", () => {
    const plain = createHash("sha256").update(ip).digest("hex").slice(0, 12);
    expect(digest(ip)).not.toBe(plain);
  });

  it("gives the same digest for the same input and a different one otherwise", () => {
    expect(digest(ip)).toBe(digest(ip));
    expect(digest(ip)).not.toBe(digest("203.0.113.51"));
    expect(digest(ip)).toHaveLength(12);
  });
});
