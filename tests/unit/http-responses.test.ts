import { describe, expect, it, vi } from "vitest";

import { internalError } from "@/server/errors";
import {
  MAX_JSON_BODY_BYTES,
  describeForLog,
  readCappedText,
  isSameOriginRequest,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";

/**
 * A malformed request body is the client's mistake, so it must come back as
 * a 4xx that says so. It used to reach `withErrorHandling` as a bare
 * SyntaxError from `request.json()` and come back as a 500, which reads as
 * "the server is broken" and gets retried.
 */

const echo = withErrorHandling(async (request: Request) =>
  jsonOk(await readJsonBody(request)),
);

function post(body: string): Request {
  return new Request("http://localhost/api/v1/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

describe("describeForLog", () => {
  it("keeps the Postgres code and constraint and drops the SQL and its parameters", () => {
    const error = Object.assign(
      new Error(
        'Failed query: insert into "users" ("email") values ($1)\nparams: person@example.test',
      ),
      {
        name: "DrizzleQueryError",
        query: 'insert into "users" ("email") values ($1)',
        params: ["person@example.test"],
        cause: { code: "23505", constraint_name: "users_email_unique" },
      },
    );
    const logged = JSON.stringify(describeForLog(error));
    expect(logged).toContain("23505");
    expect(logged).toContain("users_email_unique");
    expect(logged).not.toContain("person@example.test");
    expect(logged).not.toContain("insert into");
  });

  it("logs any other error whole", () => {
    const error = new Error("boom");
    expect(describeForLog(error)).toBe(error);
  });
});

describe("readCappedText", () => {
  it("refuses a form body over the cap", async () => {
    const request = new Request("http://localhost/api/v1/preferences/locale", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `locale=${"a".repeat(MAX_JSON_BODY_BYTES)}`,
    });
    await expect(readCappedText(request)).rejects.toMatchObject({
      code: "payload_too_large",
    });
  });
});

describe("readJsonBody size cap", () => {
  it("refuses a body larger than 64 KiB with a 413", async () => {
    const big = JSON.stringify({ note: "a".repeat(MAX_JSON_BODY_BYTES) });
    const response = await echo(post(big));
    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe("payload_too_large");
  });

  it("refuses on the declared length without reading the body", async () => {
    const request = new Request("http://localhost/api/v1/test", {
      method: "POST",
      headers: { "content-length": String(MAX_JSON_BODY_BYTES + 1) },
      body: "{}",
    });
    expect((await echo(request)).status).toBe(413);
  });

  it("still accepts a body just under the cap", async () => {
    const body = JSON.stringify({ note: "a".repeat(MAX_JSON_BODY_BYTES - 20) });
    expect((await echo(post(body))).status).toBe(200);
  });
});

describe("readJsonBody", () => {
  it("returns the parsed body", async () => {
    const response = await echo(post('{"locale":"ar"}'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { locale: "ar" } });
  });

  it.each([
    ["truncated JSON", '{"locale":'],
    ["not JSON at all", "locale=ar"],
    ["an empty body", ""],
  ])("answers %s with a 422, not a 500", async (_label, body) => {
    const response = await echo(post(body));
    expect(response.status).toBe(422);
    const payload = await response.json();
    expect(payload.error.code).toBe("validation_failed");
    expect(payload.error.message).toMatch(/JSON/);
  });
});

describe("isSameOriginRequest", () => {
  function request(headers: Record<string, string>): Request {
    return new Request("http://bk.example/api/v1/preferences/locale", {
      method: "POST",
      headers,
    });
  }

  it("accepts a post from this site", () => {
    expect(
      isSameOriginRequest(
        request({ origin: "https://bk.example", host: "bk.example" }),
      ),
    ).toBe(true);
  });

  it("refuses a post another site's page submitted", () => {
    // Browsers send Origin on every cross-site POST, and a page cannot
    // forge it. This is what stops evil.example flipping a visitor's
    // language with a hidden auto-submitting form, on the routes that call it.
    expect(
      isSameOriginRequest(
        request({ origin: "https://evil.example", host: "bk.example" }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(request({ origin: "null", host: "bk.example" })),
    ).toBe(false);
  });

  it("uses the forwarded host behind a proxy", () => {
    expect(
      isSameOriginRequest(
        request({
          origin: "https://bk.example",
          host: "internal:3000",
          "x-forwarded-host": "bk.example",
        }),
      ),
    ).toBe(true);
  });

  it("reads the first host when a proxy chain lists several", () => {
    expect(
      isSameOriginRequest(
        request({
          origin: "https://bk.example",
          "x-forwarded-host": "bk.example, internal.proxy",
        }),
      ),
    ).toBe(true);
  });

  it("treats an explicit default port as the same host", () => {
    expect(
      isSameOriginRequest(
        request({ origin: "https://bk.example", host: "bk.example:443" }),
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        request({ origin: "https://bk.example", host: "bk.example:8443" }),
      ),
    ).toBe(false);
  });

  it("accepts a request with no Origin, which no browser form omits", () => {
    // curl, a native app, a server job. None of them carries a victim's
    // cookies, so there is nothing to forge.
    expect(isSameOriginRequest(request({ host: "bk.example" }))).toBe(true);
  });
});

describe("withErrorHandling and a server-side fault", () => {
  const faulty = withErrorHandling(async () => {
    throw internalError(undefined, {
      cause: new Error("course price_unit per_night cannot be quoted"),
    });
  });

  it("logs an AppError internal with its cause, so an operator can see the fault", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await faulty();
      expect(log).toHaveBeenCalledTimes(1);
      const logged = log.mock.calls[0]!;
      const error = logged.find((arg) => arg instanceof Error) as Error;
      expect(error).toBeDefined();
      expect((error as Error & { cause?: Error }).cause?.message).toContain(
        "per_night",
      );
    } finally {
      log.mockRestore();
    }
  });

  it("sends the client nothing but the generic sentence: no cause, details or row", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await faulty();
      expect(response.status).toBe(500);
      const body = await response.json();
      expect(body).toEqual({
        error: {
          code: "internal",
          message: "Something went wrong on our side. Try again later.",
        },
      });
      expect(JSON.stringify(body)).not.toMatch(/per_night|cause|stack/);
    } finally {
      log.mockRestore();
    }
  });

  it("does not log a client's mistake", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await withErrorHandling(async () => {
        throw (await import("@/server/errors")).validationFailed("no");
      })();
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});
