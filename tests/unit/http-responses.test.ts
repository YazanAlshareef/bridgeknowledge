import { describe, expect, it } from "vitest";

import {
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
