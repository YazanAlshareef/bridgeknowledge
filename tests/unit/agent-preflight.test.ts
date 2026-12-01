import { describe, expect, it } from "vitest";
import {
  checkUrl,
  ciReport,
  parsePreflightArgs,
  runPreflight,
  type PreflightDeps,
} from "../../scripts/agent-preflight";
import type { FetchLike } from "../../scripts/web-politeness-lib";

type Reply = {
  status?: number;
  body?: string;
  headers?: Record<string, string>;
};

function fake(table: Record<string, Reply | Error>) {
  let clock = 0;
  const calls: { url: string; at: number }[] = [];
  const fetcher: FetchLike = async (url) => {
    calls.push({ url, at: clock });
    const reply = table[url];
    if (reply === undefined) return new Response("", { status: 404 });
    if (reply instanceof Error) throw reply;
    return new Response(reply.body ?? "", {
      status: reply.status ?? 200,
      headers: { "content-type": "text/html", ...reply.headers },
    });
  };
  return {
    calls,
    base: {
      fetch: fetcher,
      sleep: async (ms: number) => {
        clock += ms;
      },
      now: () => clock,
    },
  };
}

const ROBOTS = (
  host: string,
  body = "User-agent: *\nDisallow: /wp-admin/\n",
) => ({
  [`https://${host}/robots.txt`]: {
    body,
    headers: { "content-type": "text/plain" },
  },
});

describe("checkUrl", () => {
  it("reports status, no login, and robots allows for a normal page", async () => {
    const f = fake({
      ...ROBOTS("a.example"),
      "https://a.example/": { body: "<p>Hello</p>" },
    });
    const r = await checkUrl("https://a.example/", f.base);
    expect(r).toMatchObject({ status: 200, login: null, robots: "allows" });
  });

  it("flags a redirect to a login page", async () => {
    const f = fake({
      ...ROBOTS("a.example"),
      "https://a.example/": {
        status: 302,
        headers: { location: "https://vercel.com/login?next=/x" },
      },
    });
    const r = await checkUrl("https://a.example/", f.base);
    expect(r.status).toBe(302);
    expect(r.login).toContain("login");
  });

  it("flags Vercel protection text, and 401 and 403", async () => {
    const f = fake({
      ...ROBOTS("a.example"),
      "https://a.example/p": {
        status: 401,
        body: "<title>Authentication Required</title><p>Protected by Vercel</p>",
      },
      "https://a.example/f": { status: 403, body: "no" },
    });
    expect((await checkUrl("https://a.example/p", f.base)).login).toMatch(
      /Vercel|401/,
    );
    expect((await checkUrl("https://a.example/f", f.base)).login).toContain(
      "403",
    );
  });

  it("does not follow the redirect, and reports an ordinary redirect without calling it a login", async () => {
    const f = fake({
      ...ROBOTS("a.example"),
      "https://a.example/": {
        status: 301,
        headers: { location: "https://www.a.example/" },
      },
    });
    const r = await checkUrl("https://a.example/", f.base);
    expect(r).toMatchObject({ status: 301, login: null });
    expect(f.calls.map((c) => c.url)).not.toContain("https://www.a.example/");
  });

  it("reports robots disallow and unknown, and a network failure, without throwing", async () => {
    const f = fake({
      ...ROBOTS("a.example", "User-agent: *\nDisallow: /\n"),
      "https://a.example/": { body: "x" },
      "https://b.example/robots.txt": { status: 500 },
      "https://b.example/": { body: "x" },
      "https://c.example/": new Error("getaddrinfo ENOTFOUND"),
    });
    expect((await checkUrl("https://a.example/", f.base)).robots).toBe(
      "disallows",
    );
    expect((await checkUrl("https://b.example/", f.base)).robots).toBe(
      "unknown",
    );
    const c = await checkUrl("https://c.example/", f.base);
    expect(c.status).toBeNull();
    expect(c.note).toContain("ENOTFOUND");
  });

  it("keeps three seconds between requests to one host", async () => {
    const f = fake({
      ...ROBOTS("a.example"),
      "https://a.example/": { body: "x" },
    });
    await checkUrl("https://a.example/", f.base);
    const at = f.calls.map((c) => c.at);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(3000);
  });

  it("reports an invalid URL as such", async () => {
    const r = await checkUrl("not a url", fake({}).base);
    expect(r.status).toBeNull();
    expect(r.note).toContain("not a valid URL");
  });
});

const run = (id: number, conclusion: string, start: string, end: string) => ({
  id,
  name: "CI",
  conclusion,
  status: "completed",
  run_started_at: start,
  updated_at: end,
});
const jobs = (stepCounts: number[]) => ({
  jobs: stepCounts.map((n) => ({
    steps: Array.from({ length: n }, () => ({})),
  })),
});

function ghFake(table: Record<string, unknown | Error>) {
  const calls: string[][] = [];
  const exec: PreflightDeps["exec"] = async (cmd, args) => {
    calls.push([cmd, ...args]);
    const hit = table[args[1] ?? ""];
    if (hit instanceof Error) throw hit;
    if (hit === undefined) return { code: 1, stdout: "", stderr: "HTTP 404" };
    return { code: 0, stdout: JSON.stringify(hit), stderr: "" };
  };
  return { exec, calls };
}

describe("ciReport", () => {
  it("reports the budget symptom: failed in under 5 seconds with no steps", async () => {
    const gh = ghFake({
      "repos/o/r/actions/runs?per_page=3": {
        workflow_runs: [
          run(3, "failure", "2026-11-30T10:00:00Z", "2026-11-30T10:00:02Z"),
          run(2, "failure", "2026-11-29T10:00:00Z", "2026-11-29T10:00:03Z"),
          run(1, "success", "2026-11-28T10:00:00Z", "2026-11-28T10:04:00Z"),
        ],
      },
      "repos/o/r/actions/runs/3/jobs": jobs([]),
      "repos/o/r/actions/runs/2/jobs": jobs([0]),
      "repos/o/r/actions/runs/1/jobs": jobs([8, 5]),
    });
    const lines = await ciReport("o/r", gh.exec);
    const text = lines.join("\n");
    expect(text).toContain("BUDGET SYMPTOM");
    expect(text).toContain("run 3");
    expect(text).toMatch(/do not re-run/i);
    expect(gh.calls.every((c) => c[0] === "gh" && c[1] === "api")).toBe(true);
    // Only reads: no POST, no re-run.
    expect(gh.calls.flat()).not.toContain("--method");
  });

  it("says no symptom when the latest runs ran real steps, even if one failed", async () => {
    const gh = ghFake({
      "repos/o/r/actions/runs?per_page=3": {
        workflow_runs: [
          run(9, "failure", "2026-11-30T10:00:00Z", "2026-11-30T10:03:00Z"),
        ],
      },
      "repos/o/r/actions/runs/9/jobs": jobs([6]),
    });
    const text = (await ciReport("o/r", gh.exec)).join("\n");
    expect(text).toContain("no budget symptom");
  });

  it("does not call a 2-second success a symptom", async () => {
    const gh = ghFake({
      "repos/o/r/actions/runs?per_page=3": {
        workflow_runs: [
          run(9, "success", "2026-11-30T10:00:00Z", "2026-11-30T10:00:02Z"),
        ],
      },
      "repos/o/r/actions/runs/9/jobs": jobs([]),
    });
    expect((await ciReport("o/r", gh.exec)).join("\n")).toContain(
      "no budget symptom",
    );
  });

  it("says so when gh is missing or the call fails, and rejects an odd repo name", async () => {
    const missing = Object.assign(new Error("spawn gh ENOENT"), {
      code: "ENOENT",
    });
    const noGh = await ciReport("o/r", async () => {
      throw missing;
    });
    expect(noGh.join("\n")).toContain("gh is not available");
    const failing = await ciReport("o/r", ghFake({}).exec);
    expect(failing.join("\n")).toContain("could not read");
    const calls = ghFake({});
    expect((await ciReport("o/r; rm -rf /", calls.exec)).join("\n")).toContain(
      "not owner/name",
    );
    expect(calls.calls).toHaveLength(0);
  });
});

describe("parsePreflightArgs and runPreflight", () => {
  it("accepts comma and space separated URLs and an optional repo", () => {
    expect(
      parsePreflightArgs([
        "--urls",
        "https://a.example/,https://b.example/",
        "https://c.example/",
        "--repo",
        "o/r",
      ]),
    ).toEqual({
      urls: ["https://a.example/", "https://b.example/", "https://c.example/"],
      repo: "o/r",
    });
    expect(parsePreflightArgs([])).toEqual({ urls: [], repo: null });
  });

  it("prints one line per URL plus the CI line, and always exits 0", async () => {
    const f = fake({
      ...ROBOTS("a.example"),
      "https://a.example/": {
        status: 302,
        headers: { location: "https://vercel.com/login" },
      },
    });
    const out: string[] = [];
    const gh = ghFake({
      "repos/o/r/actions/runs?per_page=3": { workflow_runs: [] },
    });
    const code = await runPreflight(
      ["--urls", "https://a.example/", "--repo", "o/r"],
      {
        ...f.base,
        exec: gh.exec,
        out: (l) => out.push(l),
      },
    );
    expect(code).toBe(0);
    expect(out[0]).toContain("https://a.example/");
    expect(out[0]).toContain("HTTP 302");
    expect(out[0]).toContain("login/protection: YES");
    expect(out[0]).toContain("robots: allows");
    expect(out.join("\n")).toContain("CI");
  });

  it("prints usage and still exits 0 when given nothing", async () => {
    const out: string[] = [];
    const code = await runPreflight([], {
      ...fake({}).base,
      exec: ghFake({}).exec,
      out: (l) => out.push(l),
    });
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("Usage");
  });
});
