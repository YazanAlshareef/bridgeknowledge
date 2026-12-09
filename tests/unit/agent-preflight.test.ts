import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkUrl,
  ciReport,
  formatUrlReport,
  isRepoName,
  parsePreflightArgs,
  runPreflight,
  type PreflightDeps,
} from "../../scripts/agent-preflight";
import { fetchPageText } from "../../scripts/save-page-text";
import {
  createPersistentThrottle,
  type FetchLike,
} from "../../scripts/web-politeness-lib";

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
      lookup: async () => [{ address: "93.184.216.34", family: 4 }],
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

describe("preflight review fixes", () => {
  it("does not GET a page whose robots.txt disallows it or cannot be read", async () => {
    const f = fake({
      ...ROBOTS("a.example", "User-agent: *\nDisallow: /\n"),
      "https://a.example/": { body: "<p>secret</p>" },
      "https://b.example/robots.txt": { status: 500 },
      "https://b.example/": { body: "<p>x</p>" },
    });
    const a = await checkUrl("https://a.example/", f.base);
    expect(a).toMatchObject({ status: null, robots: "disallows" });
    expect(a.note).toContain("not fetched: robots");
    const b = await checkUrl("https://b.example/", f.base);
    expect(b).toMatchObject({ status: null, robots: "unknown" });
    expect(b.note).toContain("not fetched: robots");
    expect(f.calls.map((c) => c.url)).not.toContain("https://a.example/");
    expect(f.calls.map((c) => c.url)).not.toContain("https://b.example/");
  });

  it("reports any challenge label, not only a few", async () => {
    const f = fake({
      ...ROBOTS("a.example"),
      "https://a.example/akamai": {
        status: 200,
        body: "<p>Reference #18.2d351ab8.1557333295.a4e16ab</p>",
      },
      "https://a.example/cf": {
        status: 503,
        body: "<p>Enable JavaScript and cookies to continue</p>",
      },
      "https://a.example/dd": {
        body: '<iframe src="https://geo.captcha-delivery.com/x"></iframe>',
      },
    });
    expect(
      (await checkUrl("https://a.example/akamai", f.base)).login,
    ).toContain("Akamai");
    expect((await checkUrl("https://a.example/cf", f.base)).login).toContain(
      "Cloudflare",
    );
    expect((await checkUrl("https://a.example/dd", f.base)).login).toContain(
      "DataDome",
    );
  });

  it("does not flag Cloudflare's injected script on a normal long page", async () => {
    const page = `<script src="/cdn-cgi/challenge-platform/x.js"></script><p>${"word ".repeat(1000)}</p>`;
    const f = fake({
      ...ROBOTS("a.example"),
      "https://a.example/": { body: page },
    });
    expect((await checkUrl("https://a.example/", f.base)).login).toBeNull();
  });

  it("refuses private targets without sending a request", async () => {
    const f = fake({});
    for (const url of [
      "http://127.0.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://[::1]/",
      "https://user:pw@a.example/",
    ]) {
      const r = await checkUrl(url, f.base);
      expect(r.status, url).toBeNull();
      expect(r.note, url).toContain("refused");
    }
    expect(f.calls).toHaveLength(0);
  });

  it("refuses a name that resolves to a private address", async () => {
    const f = fake({});
    const r = await checkUrl("https://intranet.example/", {
      ...f.base,
      lookup: async () => [{ address: "10.1.1.1", family: 4 }],
    });
    expect(r.note).toContain("refused");
    expect(f.calls).toHaveLength(0);
  });

  it("gives up on a stalled page body when the timeout fires", async () => {
    const fetcher: FetchLike = async (url) =>
      url.endsWith("/robots.txt")
        ? new Response("User-agent: *\n", { status: 200 })
        : new Response(
            new ReadableStream({ pull: () => new Promise(() => {}) }),
            {
              status: 200,
            },
          );
    const start = performance.now();
    const r = await checkUrl("https://a.example/", {
      ...fake({}).base,
      fetch: fetcher,
      timeoutMs: 50,
    });
    expect(r.status).toBe(200);
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it("accepts only real owner/name repo names", () => {
    expect(isRepoName("YazanAlshareef/bridgeknowledge")).toBe(true);
    expect(isRepoName("a.b/c_d-e")).toBe(true);
    for (const bad of [
      "./x",
      "x/..",
      "../x",
      "a/b/c",
      "a b/c",
      "a/b;ls",
      "",
      "a",
      "a/",
    ]) {
      expect(isRepoName(bad), bad).toBe(false);
    }
  });

  it("strips control characters from remote text before printing", () => {
    const line = formatUrlReport({
      url: "https://a.example/",
      status: 302,
      login: "redirects to https://x.example/login\u001B[2J",
      robots: "allows",
      note: "evil\u0007\u202Etext",
    });
    expect(line).not.toMatch(/[\u0000-\u001F\u007F-\u009F\u202E]/);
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

describe("preflight and page saving share one throttle", () => {
  it("makes a save within 3 s of a pre-flight wait on the same host", async () => {
    const dir = mkdtempSync(join(tmpdir(), "bk-shared-throttle-"));
    try {
      let clock = 5_000_000;
      const sleep = async (ms: number) => {
        clock += ms;
      };
      const now = () => clock;
      const calls: { url: string; at: number }[] = [];
      const table: Record<string, string> = {
        "https://a.example/robots.txt": "User-agent: *\nDisallow:\n",
        "https://a.example/": "<p>Hello there, this is a school page.</p>",
      };
      const fetcher: FetchLike = async (url) => {
        calls.push({ url, at: clock });
        return new Response(table[url] ?? "", {
          status: table[url] === undefined ? 404 : 200,
          headers: { "content-type": "text/html" },
        });
      };
      const lookup = async () => [{ address: "93.184.216.34", family: 4 }];

      // The pre-flight command, with its own throttle object over the shared folder.
      const out: string[] = [];
      await runPreflight(["--urls", "https://a.example/"], {
        fetch: fetcher,
        sleep,
        now,
        lookup,
        throttle: createPersistentThrottle(now, sleep, dir),
        exec: async () => ({ code: 1, stdout: "", stderr: "" }),
        out: (l) => out.push(l),
      });
      const lastPreflightRequest = calls[calls.length - 1].at;

      // A separate save-page-text command a moment later: new objects, same folder.
      const result = await fetchPageText("https://a.example/", {
        fetch: fetcher,
        sleep,
        now,
        lookup,
        throttle: createPersistentThrottle(now, sleep, dir),
      });
      expect(result.ok).toBe(true);
      const firstSaveRequest = calls[2].at;
      expect(firstSaveRequest - lastPreflightRequest).toBeGreaterThanOrEqual(
        3000,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
