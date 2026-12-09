import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { errorReportingConfig } from "@/lib/env";
import { withErrorHandling } from "@/server/http/responses";
import {
  buildEvent,
  parseDsn,
  parseStack,
  reportError,
  resetErrorReporterForTests,
} from "@/server/observability/error-reporter";
import { onRequestError } from "@/instrumentation";

const DSN = "https://abc123@o42.ingest.sentry.io/4507";
const CONFIG = { dsn: DSN, environment: "production", release: "deadbeef" };

/** A fetch that records what it was sent and answers 200. */
function recordingFetch(status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = vi.fn(
    async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response("{}", { status });
    },
  );
  return { calls, fetch: fake as unknown as typeof fetch };
}

/** The event inside an envelope body: the third line. */
interface SentEvent {
  event_id: string;
  tags: Record<string, string>;
  extra?: { path: string };
  exception: { values: { type: string; value: string }[] };
  [key: string]: unknown;
}

function eventOf(body: unknown): SentEvent {
  const lines = String(body).split("\n");
  expect(lines).toHaveLength(3);
  expect(JSON.parse(lines[1]!)).toEqual({
    type: "event",
    content_type: "application/json",
  });
  return JSON.parse(lines[2]!);
}

beforeEach(() => resetErrorReporterForTests());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("errorReportingConfig", () => {
  it("is off without SENTRY_DSN, with a blank one, or with a non-https one", () => {
    expect(errorReportingConfig({})).toBeUndefined();
    expect(errorReportingConfig({ SENTRY_DSN: "  " })).toBeUndefined();
    expect(
      errorReportingConfig({ SENTRY_DSN: "http://k@sentry.local/1" }),
    ).toBeUndefined();
  });

  it("labels reports with the Vercel environment and commit", () => {
    expect(
      errorReportingConfig({
        SENTRY_DSN: DSN,
        VERCEL_ENV: "preview",
        NODE_ENV: "production",
        VERCEL_GIT_COMMIT_SHA: "abc",
      }),
    ).toEqual({ dsn: DSN, environment: "preview", release: "abc" });
    expect(errorReportingConfig({ SENTRY_DSN: DSN, NODE_ENV: "test" })).toEqual(
      { dsn: DSN, environment: "test", release: undefined },
    );
  });
});

describe("parseDsn", () => {
  it("turns a DSN into the envelope endpoint and public key", () => {
    expect(parseDsn(DSN)).toEqual({
      envelopeUrl: "https://o42.ingest.sentry.io/api/4507/envelope/",
      publicKey: "abc123",
    });
  });

  it("keeps a path prefix for a self-hosted install", () => {
    expect(parseDsn("https://k@errors.example.org/sentry/7")?.envelopeUrl).toBe(
      "https://errors.example.org/sentry/api/7/envelope/",
    );
  });

  it("refuses a DSN without a key, a project number, or https", () => {
    expect(parseDsn("https://o42.ingest.sentry.io/4507")).toBeNull();
    expect(parseDsn("https://k@o42.ingest.sentry.io/")).toBeNull();
    expect(parseDsn("https://k@o42.ingest.sentry.io/abc")).toBeNull();
    expect(parseDsn("http://k@o42.ingest.sentry.io/1")).toBeNull();
    expect(parseDsn("not a url")).toBeNull();
  });
});

describe("parseStack", () => {
  it("reads V8 frames, oldest call first, and marks library code", () => {
    const frames = parseStack(
      [
        "Error: boom",
        "    at loadSchool (/var/task/.next/server/chunks/12.js:3:15)",
        "    at /var/task/node_modules/next/dist/server.js:10:2",
        "    at process.processTicksAndRejections (node:internal/process/task_queues:95:5)",
      ].join("\n"),
    );
    expect(frames).toEqual([
      {
        function: "process.processTicksAndRejections",
        filename: "node:internal/process/task_queues",
        lineno: 95,
        colno: 5,
        in_app: false,
      },
      {
        filename: "/var/task/node_modules/next/dist/server.js",
        lineno: 10,
        colno: 2,
        in_app: false,
      },
      {
        function: "loadSchool",
        filename: "/var/task/.next/server/chunks/12.js",
        lineno: 3,
        colno: 15,
        in_app: true,
      },
    ]);
  });

  it("returns nothing for a missing stack", () => {
    expect(parseStack(undefined)).toEqual([]);
  });
});

describe("buildEvent: what leaves the server", () => {
  it("sends the type, the message, the route and the deploy", () => {
    const event = buildEvent(
      new TypeError("cannot read slug"),
      {
        method: "get",
        path: "/schools/oxford?email=a@b.com#top",
        kind: "render",
        route: "/schools/[slug]",
        digest: "123456",
      },
      CONFIG,
      1_700_000_000_000,
      "e".repeat(32),
    );
    expect(event).toMatchObject({
      event_id: "e".repeat(32),
      timestamp: 1_700_000_000,
      platform: "node",
      level: "error",
      environment: "production",
      release: "deadbeef",
      transaction: "/schools/[slug]",
      tags: { kind: "render", method: "GET", digest: "123456" },
      extra: { path: "/schools/oxford" },
    });
    const values = (event as unknown as SentEvent).exception.values;
    expect(values).toHaveLength(1);
    expect(values[0]).toMatchObject({
      type: "TypeError",
      value: "cannot read slug",
    });
  });

  it("never sends the query string, headers or cookies", () => {
    const event = buildEvent(
      new Error("x"),
      { path: "/login?next=/account&token=abc" },
      CONFIG,
      0,
      "id",
    );
    const text = JSON.stringify(event);
    expect(text).not.toContain("token");
    expect(text).not.toContain("next=");
    expect(event).not.toHaveProperty("request");
    expect(event).not.toHaveProperty("user");
  });

  it("redacts an email or a secret in the message", () => {
    const event = buildEvent(
      new Error("no account for maryam@example.com, password: hunter2"),
      {},
      CONFIG,
      0,
      "id",
    );
    const text = JSON.stringify(event);
    expect(text).not.toContain("maryam@");
    expect(text).not.toContain("hunter2");
  });

  it("withholds a failed query's SQL, parameters and driver detail", () => {
    const driver = Object.assign(
      new Error('duplicate key value violates unique constraint "users_email"'),
      {
        code: "23505",
        detail: "Key (email)=(maryam@example.com) already exists.",
      },
    );
    const query = Object.assign(
      new Error(
        'Failed query: insert into "users" ("email") values ($1)\nparams: maryam@example.com',
      ),
      {
        query: 'insert into "users"',
        params: ["maryam@example.com"],
        cause: driver,
      },
    );
    const event = buildEvent(query, {}, CONFIG, 0, "id");
    const text = JSON.stringify(event);
    expect(text).not.toContain("maryam");
    expect(text).not.toContain("insert into");
    expect(text).not.toContain("users_email");
    const values = (event as unknown as SentEvent).exception.values;
    expect(values).toEqual([
      expect.objectContaining({
        value: "database query failed; SQL and parameters withheld (23505)",
      }),
    ]);
  });

  it("includes causes, innermost first, and survives a cycle", () => {
    const inner = new RangeError("inner");
    const outer = new Error("outer", { cause: inner });
    (inner as { cause?: unknown }).cause = outer;
    const event = buildEvent(outer, {}, CONFIG, 0, "id");
    const values = (event as unknown as SentEvent).exception.values;
    expect(values.map((v) => v.value)).toEqual(["inner", "outer"]);
  });

  it("copes with a thrown string", () => {
    const event = buildEvent("plain", {}, CONFIG, 0, "id");
    expect((event as unknown as SentEvent).exception.values[0]).toEqual({
      type: "NonError",
      value: "plain",
    });
  });
});

describe("reportError", () => {
  it("does nothing, and fetches nothing, without a DSN", async () => {
    const { fetch, calls } = recordingFetch();
    expect(
      await reportError(new Error("x"), {}, { config: undefined, fetch }),
    ).toBe("disabled");
    expect(calls).toHaveLength(0);
  });

  it("posts an envelope with the Sentry auth header", async () => {
    const { fetch, calls } = recordingFetch();
    const outcome = await reportError(
      new Error("boom"),
      { path: "/x" },
      { config: CONFIG, fetch },
    );
    expect(outcome).toBe("sent");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(
      "https://o42.ingest.sentry.io/api/4507/envelope/",
    );
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["content-type"]).toBe("application/x-sentry-envelope");
    expect(headers["x-sentry-auth"]).toContain("sentry_key=abc123");
    expect(headers["x-sentry-auth"]).toContain("sentry_version=7");
    const event = eventOf(calls[0]!.init.body);
    expect(event.exception.values[0].value).toBe("boom");
    const envelopeHeader = JSON.parse(
      String(calls[0]!.init.body).split("\n")[0]!,
    );
    expect(envelopeHeader.event_id).toBe(event.event_id);
    expect(event.event_id).toMatch(/^[0-9a-f]{32}$/);
  });

  it("never throws when the service is down or refuses", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(
      await reportError(new Error("x"), {}, { config: CONFIG, fetch: down }),
    ).toBe("failed");
    const { fetch: refusing } = recordingFetch(429);
    expect(
      await reportError(
        new Error("x"),
        {},
        { config: CONFIG, fetch: refusing },
      ),
    ).toBe("failed");
  });

  it("sends at most 30 a minute from one instance", async () => {
    const { fetch, calls } = recordingFetch();
    let now = 1_000_000;
    const deps = { config: CONFIG, fetch, now: () => now };
    const outcomes = [];
    for (let i = 0; i < 31; i += 1) {
      outcomes.push(await reportError(new Error(`e${i}`), {}, deps));
    }
    expect(outcomes.filter((o) => o === "sent")).toHaveLength(30);
    expect(outcomes.at(-1)).toBe("rate_limited");
    now += 60_000;
    expect(await reportError(new Error("later"), {}, deps)).toBe("sent");
    expect(calls).toHaveLength(31);
  });
});

describe("wiring", () => {
  beforeEach(() => {
    vi.stubEnv("SENTRY_DSN", DSN);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("an API route's unhandled error is reported with its method and path, once", async () => {
    const { fetch, calls } = recordingFetch();
    vi.stubGlobal("fetch", fetch);
    const route = withErrorHandling(async (_request: Request) => {
      throw new Error("route exploded");
    });
    const response = await route(
      new Request("https://bk.test/api/v1/schools?q=private", {
        method: "GET",
      }),
    );
    expect(response.status).toBe(500);
    expect(calls).toHaveLength(1);
    const event = eventOf(calls[0]!.init.body);
    expect(event.tags).toMatchObject({ kind: "api", method: "GET" });
    expect(event.extra).toEqual({ path: "/api/v1/schools" });
    expect(JSON.stringify(event)).not.toContain("private");
  });

  it("an expected error (404, 422) is not reported", async () => {
    const { fetch, calls } = recordingFetch();
    vi.stubGlobal("fetch", fetch);
    const { AppError } = await import("@/server/errors");
    const route = withErrorHandling(async () => {
      throw new AppError("not_found", "No such school.");
    });
    expect((await route()).status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it("Next's onRequestError forwards a render error with its route and digest", async () => {
    const { fetch, calls } = recordingFetch();
    vi.stubGlobal("fetch", fetch);
    const error = Object.assign(new Error("render failed"), { digest: "987" });
    await onRequestError(
      error,
      {
        path: "/schools/x?y=1",
        method: "GET",
        headers: { cookie: "s=secret" },
      },
      {
        routerKind: "App Router",
        routePath: "/schools/[slug]",
        routeType: "render",
        revalidateReason: undefined,
      },
    );
    expect(calls).toHaveLength(1);
    const event = eventOf(calls[0]!.init.body);
    expect(event).toMatchObject({
      transaction: "/schools/[slug]",
      tags: { kind: "render", method: "GET", digest: "987" },
      extra: { path: "/schools/x" },
    });
    expect(JSON.stringify(event)).not.toContain("secret");
  });
});
