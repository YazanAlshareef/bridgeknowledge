import { describe, expect, it } from "vitest";

import {
  REDACTED,
  redactSummary,
  redactText,
  redactValue,
} from "@/server/security/redact";

/*
 * Fake credentials, assembled at run time so no literal secret-shaped string
 * sits in this file (scanners and push protection flag them even when fake).
 */
const FAKE = {
  stripe: ["sk", "live", "4eC39HqLyjWDarjtT1zdp7dc"].join("_"),
  aws: "AKIA" + "IOSFODNN7EXAMPLE",
  github: "ghp" + "_1234567890abcdefghijklmnopqrstuvwxyz",
  slack: "xoxb" + "-1234567890-abcdefghijkl",
  anthropic: "sk-ant" + "-api03-AbCdEfGhIjKlMnOpQrStUv",
  jwt: [
    "eyJhbGciOiJIUzI1NiJ9",
    "eyJzdWIiOiIxMjM0NTY3ODkwIn0",
    "dBjftJeZ4CVPmB92K27uhbUJU1p1r",
  ].join("."),
};

/** A string must not contain any of these after redaction. */
function expectNone(output: unknown, ...secrets: string[]) {
  const text = JSON.stringify(output);
  for (const secret of secrets) expect(text).not.toContain(secret);
}

describe("redactText: secrets in free text", () => {
  it("removes bearer tokens", () => {
    const out = redactText(
      "sent Authorization: Bearer abcDEF123456.token-value",
    );
    expectNone(out, "abcDEF123456");
    expect(out).toContain("Bearer " + REDACTED);
  });

  it("removes JWTs", () => {
    const jwt = FAKE.jwt;
    expectNone(redactText(`token was ${jwt}`), jwt, "eyJzdWIiOiIx");
  });

  it("removes well-known API key shapes", () => {
    const keys = [
      FAKE.anthropic,
      FAKE.stripe,
      FAKE.github,
      FAKE.aws,
      FAKE.slack,
    ];
    for (const key of keys) {
      expectNone(redactText(`using ${key} to call`), key);
    }
  });

  it("removes credentials in a URL and secret query parameters", () => {
    expectNone(
      redactText("GET https://user:hunter2pass@api.example.com/x"),
      "hunter2pass",
    );
    const out = redactText(
      "https://x.test/cb?code=123&access_token=SECRETVALUE9&ok=1",
    );
    expectNone(out, "SECRETVALUE9");
    expect(out).toContain("ok=1");
  });

  it("removes long opaque strings (keys, hashes)", () => {
    const opaque = "a".repeat(12) + "B3".repeat(20) + "z9";
    expectNone(redactText(`blob ${opaque}`), opaque);
  });

  it("keeps ordinary words, ids and numbers readable", () => {
    const text =
      "Drafted 3 emails for campaign 2026-10 (execution 8b9d2c1e-4a3f-4c1b-9e1a-0f6d5b7a1234), price 24000 GBP";
    expect(redactText(text)).toBe(text);
  });
});

describe("redactText: personal and payment data", () => {
  it("removes card numbers that pass the Luhn check, with or without separators", () => {
    expectNone(redactText("card 4111111111111111 charged"), "4111111111111111");
    expectNone(redactText("card 4111 1111 1111 1111"), "1111 1111");
    expectNone(redactText("card 4111-1111-1111-1111"), "4111-1111");
  });

  it("leaves a long number that is not a card alone", () => {
    expect(redactText("order 1234567890123456")).toContain("1234567890123456");
  });

  it("masks emails to the domain", () => {
    const out = redactText("reply to jane.doe@example.com now");
    expectNone(out, "jane.doe");
    expect(out).toContain("@example.com");
  });

  it("removes international phone numbers", () => {
    expectNone(redactText("call +966 50 123 4567 today"), "123 4567", "50 123");
  });
});

describe("redactValue: keys that mean secret", () => {
  it("redacts by key name whatever the value looks like", () => {
    const out = redactValue({
      password: "x",
      apiKey: "y",
      api_key: "y",
      accessToken: "y",
      Authorization: "y",
      cookie: "y",
      sessionId: "y",
      client_secret: "y",
      passportNumber: "y",
      nationalId: "y",
      cardNumber: "y",
      cvv: "123",
      iban: "SA0380000000608010167519",
      dateOfBirth: "2010-01-01",
      privateKey: "y",
    }) as Record<string, unknown>;
    for (const value of Object.values(out)) expect(value).toBe(REDACTED);
  });

  it("does not redact ordinary keys that merely contain a short sensitive word", () => {
    const out = redactValue({
      author: "Sam",
      shipping: "express",
      opinion: "good",
      tool: "content.draft",
      key: "marketing",
    }) as Record<string, unknown>;
    expect(out).toEqual({
      author: "Sam",
      shipping: "express",
      opinion: "good",
      tool: "content.draft",
      key: "marketing",
    });
  });

  it("goes into nested objects and arrays", () => {
    const out = redactValue({
      request: {
        headers: { authorization: "Bearer abcdefgh12345678", accept: "json" },
        items: [{ password: "p" }, { note: "fine" }],
      },
    });
    expectNone(out, "abcdefgh12345678", '"p"');
    expect(JSON.stringify(out)).toContain("fine");
    expect(JSON.stringify(out)).toContain("json");
  });

  it("also redacts secrets hidden in the VALUE of an innocent key", () => {
    const out = redactValue({ note: `token is ${FAKE.stripe}` });
    expectNone(out, FAKE.stripe);
  });
});

describe("redactValue: bounds and odd input", () => {
  it("truncates long strings", () => {
    const out = redactValue("word ".repeat(2000)) as string;
    expect(out.length).toBeLessThan(2100);
    expect(out).toContain("[truncated]");
  });

  it("limits depth, array length and key count", () => {
    let deep: unknown = "leaf";
    for (let i = 0; i < 20; i++) deep = { child: deep };
    expect(JSON.stringify(redactValue(deep))).toContain("[too deep]");

    const arr = redactValue(
      Array.from({ length: 500 }, (_, i) => i),
    ) as unknown[];
    expect(arr.length).toBeLessThanOrEqual(51);

    const many = Object.fromEntries(
      Array.from({ length: 500 }, (_, i) => [`k${i}`, i]),
    );
    expect(Object.keys(redactValue(many) as object).length).toBeLessThanOrEqual(
      51,
    );
  });

  it("survives cycles, bigint, dates, functions and undefined without throwing", () => {
    const cyclic: Record<string, unknown> = { a: 1 };
    cyclic.self = cyclic;
    expect(() => redactValue(cyclic)).not.toThrow();
    const out = redactValue({
      big: BigInt(10),
      when: new Date("2026-10-09T00:00:00Z"),
      fn: () => 1,
      nothing: undefined,
      nil: null,
    }) as Record<string, unknown>;
    expect(out.big).toBe("10");
    expect(out.when).toBe("2026-10-09T00:00:00.000Z");
    expect(out.nil).toBeNull();
    expect("fn" in out).toBe(false);
    expect("nothing" in out).toBe(false);
  });

  it("always returns something JSON can store", () => {
    const out = redactValue({ a: [1, { b: new Date(0) }], c: "x" });
    expect(JSON.parse(JSON.stringify(out))).toEqual(out);
  });

  it("is idempotent: redacting twice changes nothing more", () => {
    const once = redactValue({ password: "p", note: "mail a@b.com" });
    expect(redactValue(once)).toEqual(once);
  });
});

describe("redactSummary", () => {
  it("redacts and caps a one-line summary", () => {
    const out = redactSummary(
      `Sent to jane@example.com with key ${FAKE.stripe} ` + "x".repeat(900),
      200,
    );
    expect(out).not.toBeNull();
    expectNone(out, "jane@", FAKE.stripe);
    expect(out!.length).toBeLessThanOrEqual(200);
  });

  it("returns null for null and undefined, and trims whitespace", () => {
    expect(redactSummary(null)).toBeNull();
    expect(redactSummary(undefined)).toBeNull();
    expect(redactSummary("  hi  ")).toBe("hi");
    expect(redactSummary("   ")).toBeNull();
  });
});

describe("review fixes (D-0038)", () => {
  it("never returns more than the cap, so the result fits the column it is stored in", () => {
    for (const max of [5, 12, 13, 120, 500]) {
      const out = redactSummary("word ".repeat(1000), max)!;
      expect(out.length).toBeLessThanOrEqual(max);
    }
    // A phone number becomes longer text; the cap still holds.
    const expanding = redactSummary("+1234567890 ".repeat(300), 2000)!;
    expect(expanding.length).toBeLessThanOrEqual(2000);
  });

  it("recognises a card number written in Arabic-Indic or Persian digits", () => {
    const arabic = "٤٢٤٢ ٤٢٤٢ ٤٢٤٢ ٤٢٤٢";
    const persian = "۴۲۴۲ ۴۲۴۲ ۴۲۴۲ ۴۲۴۲";
    expect(redactText(`card ${arabic}`)).toContain("[REDACTED CARD]");
    expect(redactText(`card ${persian}`)).toContain("[REDACTED CARD]");
  });

  it("masks a Google API key, a password written as text, and a hyphenated query secret", () => {
    const google = "AI" + "za" + "A".repeat(35);
    expectNone(redactText(`key ${google}`), google);
    expect(
      redactText("password: hunter2 and Authorization: Basic abc123"),
    ).not.toMatch(/hunter2|abc123/);
    expect(
      redactText("https://x.test/a?api-key=SECRETVALUE&b=1"),
    ).not.toContain("SECRETVALUE");
  });

  it("masks a Saudi mobile number written locally", () => {
    expect(redactText("call 0501234567 please")).toBe(
      "call [REDACTED PHONE] please",
    );
  });

  it("treats a number under a credential name as a credential, and a usage count as a count", () => {
    expect(redactValue({ accessToken: 12345678 })).toEqual({
      accessToken: "[REDACTED]",
    });
    expect(redactValue({ inputTokens: 1200, outputTokens: 30 })).toEqual({
      inputTokens: 1200,
      outputTokens: 30,
    });
  });

  it("redacts object keys too", () => {
    const out = redactValue({ "jane@example.com": 1 }) as Record<
      string,
      unknown
    >;
    expect(Object.keys(out)[0]).not.toContain("jane@");
  });

  it("stays fast on a long run that is not a secret", () => {
    const started = Date.now();
    redactText("a".repeat(100_000));
    redactText("token".repeat(20_000));
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
