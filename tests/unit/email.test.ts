import { describe, expect, it, vi } from "vitest";

import { emailSettings } from "@/lib/env";
import {
  applicationUpdatedEmail,
  escapeHtml,
  newMessageEmail,
  passwordChangedEmail,
  passwordResetEmail,
  verificationEmail,
} from "@/server/email/templates";
import { sendEmail, testOutbox } from "@/server/email/transport";

/**
 * Transactional email (D-0071): which provider mode a deployment is in, what
 * goes over the wire to Resend, and what every message says.
 */

describe("emailSettings", () => {
  const key = "re_abcdefgh12345678";

  it("uses Resend when a key and a sender are set", () => {
    expect(
      emailSettings({
        RESEND_API_KEY: key,
        EMAIL_FROM: "Bridge Knowledge <hello@mail.example.org>",
      }),
    ).toEqual({
      mode: "resend",
      apiKey: key,
      from: "Bridge Knowledge <hello@mail.example.org>",
    });
  });

  it("prints in development and test when nothing is set", () => {
    expect(emailSettings({ NODE_ENV: "development" })).toEqual({ mode: "log" });
    expect(emailSettings({ NODE_ENV: "test" })).toEqual({ mode: "log" });
    // A preview build runs with NODE_ENV=production but is not production.
    expect(
      emailSettings({ NODE_ENV: "production", VERCEL_ENV: "preview" }),
    ).toEqual({ mode: "log" });
  });

  it("sends nothing in production when nothing is set", () => {
    expect(
      emailSettings({ NODE_ENV: "production", VERCEL_ENV: "production" }),
    ).toEqual({ mode: "disabled", reason: "not_configured" });
    expect(emailSettings({ NODE_ENV: "production" })).toEqual({
      mode: "disabled",
      reason: "not_configured",
    });
  });

  it("refuses half or malformed settings rather than guessing", () => {
    for (const env of [
      { RESEND_API_KEY: key },
      { EMAIL_FROM: "hello@mail.example.org" },
      { RESEND_API_KEY: "sk_wrongprovider123", EMAIL_FROM: "a@b.example" },
      { RESEND_API_KEY: key, EMAIL_FROM: "not an address" },
      { RESEND_API_KEY: key, EMAIL_FROM: "a@b.example\r\nBcc: x@y.example" },
      {
        RESEND_API_KEY: key,
        EMAIL_FROM: "a@b.example",
        EMAIL_REPLY_TO: "nope",
      },
    ]) {
      expect(emailSettings(env)).toEqual({
        mode: "disabled",
        reason: "invalid",
      });
    }
  });

  it("treats blank values as unset", () => {
    expect(
      emailSettings({ NODE_ENV: "test", RESEND_API_KEY: " ", EMAIL_FROM: "" }),
    ).toEqual({ mode: "log" });
  });
});

describe("sendEmail", () => {
  const message = {
    to: "someone@example.test",
    subject: "Hello",
    text: "Body",
    html: "<p>Body</p>",
    kind: "password_reset",
    idempotencyKey: "reset:1",
  };
  const resend = {
    mode: "resend" as const,
    apiKey: "re_abcdefgh12345678",
    from: "Bridge Knowledge <hello@mail.example.org>",
    replyTo: "help@example.org",
  };

  it("posts the message to Resend with the key as a bearer token", async () => {
    const fetcher = vi.fn(
      async () => new Response(JSON.stringify({ id: "abc" }), { status: 200 }),
    );
    await expect(
      sendEmail(message, resend, fetcher as unknown as typeof fetch),
    ).resolves.toEqual({ status: "sent", id: "abc" });

    const [url, init] = fetcher.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.resend.com/emails");
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer re_abcdefgh12345678");
    expect(headers["idempotency-key"]).toBe("reset:1");
    expect(JSON.parse(init.body as string)).toEqual({
      from: resend.from,
      to: ["someone@example.test"],
      subject: "Hello",
      text: "Body",
      html: "<p>Body</p>",
      reply_to: "help@example.org",
      tags: [{ name: "kind", value: "password_reset" }],
    });
  });

  it("reports a provider refusal or a network failure without throwing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const refused = vi.fn(async () => new Response("{}", { status: 422 }));
    await expect(
      sendEmail(message, resend, refused as unknown as typeof fetch),
    ).resolves.toEqual({ status: "failed", reason: "http_422" });

    const broken = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(
      sendEmail(message, resend, broken as unknown as typeof fetch),
    ).resolves.toEqual({ status: "failed", reason: "network" });

    // The log line names the kind of mail, never the recipient.
    const logged = warn.mock.calls.map((c) => String(c[0])).join("\n");
    expect(logged).not.toContain("someone@example.test");
    warn.mockRestore();
  });

  it("sends nothing when disabled, and keeps it in memory in log mode", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetcher = vi.fn();
    await expect(
      sendEmail(
        message,
        { mode: "disabled", reason: "not_configured" },
        fetcher as unknown as typeof fetch,
      ),
    ).resolves.toEqual({ status: "skipped", reason: "not_configured" });
    expect(fetcher).not.toHaveBeenCalled();
    warn.mockRestore();

    testOutbox.clear();
    await expect(
      sendEmail(message, { mode: "log" }, fetcher as unknown as typeof fetch),
    ).resolves.toEqual({ status: "logged" });
    expect(testOutbox.messages()).toEqual([message]);
    expect(fetcher).not.toHaveBeenCalled();
    testOutbox.clear();
  });
});

describe("templates", () => {
  const url = "https://bk.example.org/reset-password#token=abc";
  const all = (locale: "en" | "ar") => [
    passwordResetEmail(locale, url, 60),
    passwordChangedEmail(locale, url),
    verificationEmail(locale, url, 48),
    applicationUpdatedEmail(locale, url),
    newMessageEmail(locale, url),
  ];

  it("gives every message a subject, a text part and an HTML part with the link", () => {
    for (const locale of ["en", "ar"] as const) {
      for (const mail of all(locale)) {
        expect(mail.subject.length).toBeGreaterThan(0);
        expect(mail.text).toContain(url);
        expect(mail.html).toContain(escapeHtml(url));
        expect(mail.html).toContain(`lang="${locale}"`);
      }
    }
  });

  it("sets Arabic right to left", () => {
    for (const mail of all("ar")) {
      expect(mail.html).toContain('dir="rtl"');
      expect(mail.subject).toMatch(/[؀-ۿ]/);
    }
    for (const mail of all("en")) expect(mail.html).toContain('dir="ltr"');
  });

  it("escapes what it puts in the HTML", () => {
    const hostile = 'https://x.example/"><script>alert(1)</script>';
    const mail = passwordResetEmail("en", hostile, 60);
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;");
  });

  it("states how long a link works", () => {
    expect(passwordResetEmail("en", url, 60).text).toContain("60 minutes");
    expect(verificationEmail("en", url, 48).text).toContain("48 hours");
  });
});
