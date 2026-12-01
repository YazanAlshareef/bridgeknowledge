import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  fetchPageText,
  runSavePageText,
  type SaveDeps,
} from "../../scripts/save-page-text";
import {
  createHostThrottle,
  detectChallenge,
  htmlToText,
  parseRobots,
  robotsVerdict,
  type FetchLike,
} from "../../scripts/web-politeness-lib";

type Reply = {
  status?: number;
  body?: string;
  headers?: Record<string, string>;
};

/** A fetch that never touches the network: a URL table, a call log, a fake clock. */
function fake(table: Record<string, Reply | Error>) {
  let clock = 1_000_000;
  const calls: { url: string; at: number; init?: RequestInit }[] = [];
  const fetcher: FetchLike = async (url, init) => {
    calls.push({ url, at: clock, init });
    const reply = table[url];
    if (reply === undefined) return new Response("not found", { status: 404 });
    if (reply instanceof Error) throw reply;
    return new Response(reply.body ?? "", {
      status: reply.status ?? 200,
      headers: { "content-type": "text/html; charset=utf-8", ...reply.headers },
    });
  };
  const sleep = async (ms: number) => {
    clock += ms;
  };
  const now = () => clock;
  return {
    calls,
    options: { fetch: fetcher, sleep, now },
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

const ROBOTS_OPEN = {
  "https://school.example/robots.txt": {
    body: "User-agent: *\nDisallow: /wp-admin/\n",
    headers: { "content-type": "text/plain" },
  },
};
const PAGE_HTML =
  "<html><head><title>T</title><style>p{color:red}</style></head><body><h1>About us</h1><p>We teach English &amp; more.</p><script>var x=1;</script><p>Open daily.</p></body></html>";

describe("htmlToText", () => {
  it("keeps visible text, drops scripts, styles and comments, decodes entities", () => {
    const text = htmlToText(
      "<!-- hidden --><div>Fish &amp; chips&nbsp;&#8211; &pound;5</div><script>alert(1)</script><style>a{}</style><p>Second</p>",
    );
    expect(text).toBe("Fish & chips – £5\nSecond");
  });

  it("puts block elements on separate lines and collapses spaces", () => {
    expect(
      htmlToText("<h1>A</h1><p>b   c</p><ul><li>d</li><li>e</li></ul>"),
    ).toBe("A\nb c\nd\ne");
  });

  it("copes with an unclosed script", () => {
    expect(htmlToText("<p>Before</p><script>var a = '<p>no</p>'")).toBe(
      "Before",
    );
  });

  it("leaves an unknown entity alone", () => {
    expect(htmlToText("<p>a &zzzz; b</p>")).toBe("a &zzzz; b");
  });
});

describe("parseRobots", () => {
  it("applies the * group when nothing names us", () => {
    const r = parseRobots(
      "User-agent: *\nDisallow: /private/\nAllow: /private/open\n",
    );
    expect(r.allows("/about/")).toBe(true);
    expect(r.allows("/private/x")).toBe(false);
    expect(r.allows("/private/open")).toBe(true);
  });

  it("prefers a group that names bridgeknowledge", () => {
    const r = parseRobots(
      "User-agent: *\nDisallow: /\n\nUser-agent: BridgeKnowledge\nDisallow: /admin\n",
    );
    expect(r.allows("/about")).toBe(true);
    expect(r.allows("/admin/x")).toBe(false);
  });

  it("treats an empty Disallow as allow-all and honours * and $", () => {
    expect(parseRobots("User-agent: *\nDisallow:\n").allows("/anything")).toBe(
      true,
    );
    const r = parseRobots(
      "User-agent: *\nDisallow: /*.pdf$\nDisallow: /a*/secret\n",
    );
    expect(r.allows("/files/x.pdf")).toBe(false);
    expect(r.allows("/files/x.pdf?download=1")).toBe(true);
    expect(r.allows("/abc/secret")).toBe(false);
  });

  it("matches query strings and ignores comments", () => {
    const r = parseRobots("User-agent: *  # all\nDisallow: /search?  # no\n");
    expect(r.allows("/search?q=1")).toBe(false);
    expect(r.allows("/search")).toBe(true);
  });
});

describe("robotsVerdict", () => {
  it("allows when robots.txt is a 404 and says unknown on a server error", async () => {
    const f = fake({
      "https://a.example/robots.txt": { status: 404 },
      "https://b.example/robots.txt": { status: 500 },
    });
    expect(
      (await robotsVerdict("https://a.example/x", f.options.fetch, "UA")).state,
    ).toBe("allowed");
    expect(
      (await robotsVerdict("https://b.example/x", f.options.fetch, "UA")).state,
    ).toBe("unknown");
  });

  it("follows a robots.txt redirect by hand, at most three times", async () => {
    const f = fake({
      "https://a.example/robots.txt": {
        status: 301,
        headers: { location: "https://www.a.example/robots.txt" },
      },
      "https://www.a.example/robots.txt": {
        body: "User-agent: *\nDisallow: /\n",
      },
      "https://b.example/robots.txt": {
        status: 301,
        headers: { location: "/r1" },
      },
      "https://b.example/r1": { status: 301, headers: { location: "/r2" } },
      "https://b.example/r2": { status: 301, headers: { location: "/r3" } },
      "https://b.example/r3": { status: 301, headers: { location: "/r4" } },
    });
    const a = await robotsVerdict("https://a.example/x", f.options.fetch, "UA");
    expect(a.state).toBe("disallowed");
    const b = await robotsVerdict("https://b.example/x", f.options.fetch, "UA");
    expect(b.state).toBe("unknown");
  });

  it("is unknown when the fetch throws", async () => {
    const f = fake({ "https://a.example/robots.txt": new Error("boom") });
    const v = await robotsVerdict("https://a.example/x", f.options.fetch, "UA");
    expect(v.state).toBe("unknown");
    expect(v.note).toContain("boom");
  });
});

describe("detectChallenge", () => {
  it("spots Cloudflare, Vercel and captcha pages, not a normal page", () => {
    expect(detectChallenge("<title>Just a moment...</title>")).toMatch(
      /Cloudflare/,
    );
    expect(detectChallenge("<h1>Protected by Vercel</h1>")).toMatch(/Vercel/);
    expect(detectChallenge('<div class="g-recaptcha"></div><p>Hi</p>')).toBe(
      "captcha",
    );
    expect(detectChallenge(PAGE_HTML)).toBeNull();
  });

  it("does not call a long real page with a captcha form a challenge", () => {
    const long = `<p>${"word ".repeat(1000)}</p><div class="g-recaptcha"></div>`;
    expect(detectChallenge(long)).toBeNull();
  });
});

describe("createHostThrottle", () => {
  it("makes the second request to a host wait three seconds, but not another host", async () => {
    const f = fake({});
    const throttle = createHostThrottle({
      now: f.options.now,
      sleep: f.options.sleep,
    });
    const start = f.options.now();
    await throttle.wait("a.example");
    await throttle.wait("b.example");
    expect(f.options.now() - start).toBe(0);
    await throttle.wait("a.example");
    expect(f.options.now() - start).toBe(3000);
  });

  it("honours a time remembered from an earlier run", async () => {
    const f = fake({});
    const throttle = createHostThrottle({
      now: f.options.now,
      sleep: f.options.sleep,
      load: () => f.options.now() - 1000,
    });
    const start = f.options.now();
    await throttle.wait("a.example");
    expect(f.options.now() - start).toBe(2000);
  });
});

describe("fetchPageText", () => {
  it("checks robots.txt first, then fetches the page, with a plain user agent and no cookies", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/about/": { body: PAGE_HTML },
    });
    const result = await fetchPageText(
      "https://school.example/about/",
      f.options,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.text).toBe("About us\nWe teach English & more.\nOpen daily.");
    expect(result.sha256).toBe(
      createHash("sha256").update(result.text).digest("hex"),
    );
    expect(f.calls.map((c) => c.url)).toEqual([
      "https://school.example/robots.txt",
      "https://school.example/about/",
    ]);
    for (const call of f.calls) {
      const headers = call.init?.headers as Record<string, string>;
      expect(headers["user-agent"]).toMatch(/^BridgeKnowledge/);
      expect(Object.keys(headers).map((h) => h.toLowerCase())).not.toContain(
        "cookie",
      );
      expect(call.init?.credentials).toBe("omit");
      expect(call.init?.redirect).toBe("manual");
    }
  });

  it("never sends two requests to one host less than three seconds apart", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/about/": { body: PAGE_HTML },
    });
    await fetchPageText("https://school.example/about/", f.options);
    expect(f.calls).toHaveLength(2);
    expect(f.calls[1].at - f.calls[0].at).toBeGreaterThanOrEqual(3000);
  });

  it("refuses, without fetching the page, when robots.txt disallows it", async () => {
    const f = fake({
      "https://school.example/robots.txt": {
        body: "User-agent: *\nDisallow: /about/\n",
      },
      "https://school.example/about/": { body: PAGE_HTML },
    });
    const result = await fetchPageText(
      "https://school.example/about/",
      f.options,
    );
    expect(result).toMatchObject({ ok: false, reason: "robots-disallowed" });
    expect(f.calls.map((c) => c.url)).toEqual([
      "https://school.example/robots.txt",
    ]);
  });

  it("refuses when robots.txt cannot be read", async () => {
    const f = fake({ "https://school.example/robots.txt": { status: 503 } });
    const result = await fetchPageText(
      "https://school.example/about/",
      f.options,
    );
    expect(result).toMatchObject({ ok: false, reason: "robots-unknown" });
    expect(f.calls).toHaveLength(1);
  });

  it("treats a missing robots.txt as permission", async () => {
    const f = fake({ "https://school.example/about/": { body: PAGE_HTML } });
    expect(
      (await fetchPageText("https://school.example/about/", f.options)).ok,
    ).toBe(true);
  });

  it("stops on HTTP 429 and does not retry", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/about/": {
        status: 429,
        headers: { "retry-after": "60" },
      },
    });
    const result = await fetchPageText(
      "https://school.example/about/",
      f.options,
    );
    expect(result).toMatchObject({ ok: false, reason: "rate-limited" });
    if (!result.ok) expect(result.message).toContain("60");
    expect(f.calls).toHaveLength(2);
  });

  it("stops on a challenge page, even one served with status 200", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/a": {
        status: 503,
        body: "<title>Just a moment...</title>",
      },
      "https://school.example/b": {
        body: "<html><title>Just a moment...</title><body>Checking</body></html>",
      },
    });
    expect(
      await fetchPageText("https://school.example/a", f.options),
    ).toMatchObject({ ok: false, reason: "challenge" });
    expect(
      await fetchPageText("https://school.example/b", f.options),
    ).toMatchObject({ ok: false, reason: "challenge" });
  });

  it("reports a plain HTTP error and a login wall", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/gone": { status: 404, body: "<p>gone</p>" },
      "https://school.example/private": { status: 401 },
    });
    expect(
      await fetchPageText("https://school.example/gone", f.options),
    ).toMatchObject({ ok: false, reason: "http-error" });
    expect(
      await fetchPageText("https://school.example/private", f.options),
    ).toMatchObject({ ok: false, reason: "http-error" });
  });

  it("follows up to three redirects and records them", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/1": { status: 301, headers: { location: "/2" } },
      "https://school.example/2": {
        status: 302,
        headers: { location: "https://school.example/3" },
      },
      "https://school.example/3": { status: 302, headers: { location: "/4" } },
      "https://school.example/4": { body: PAGE_HTML },
    });
    const result = await fetchPageText("https://school.example/1", f.options);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.finalUrl).toBe("https://school.example/4");
      expect(result.redirects).toBe(3);
    }
    // One request per host every three seconds, redirects included.
    const times = f.calls.map((c) => c.at);
    for (let i = 1; i < times.length; i += 1)
      expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(3000);
  });

  it("refuses a fourth redirect", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/1": { status: 301, headers: { location: "/2" } },
      "https://school.example/2": { status: 301, headers: { location: "/3" } },
      "https://school.example/3": { status: 301, headers: { location: "/4" } },
      "https://school.example/4": { status: 301, headers: { location: "/5" } },
      "https://school.example/5": { body: PAGE_HTML },
    });
    const result = await fetchPageText("https://school.example/1", f.options);
    expect(result).toMatchObject({ ok: false, reason: "too-many-redirects" });
    expect(f.calls.map((c) => c.url)).not.toContain("https://school.example/5");
  });

  it("checks robots.txt again for a redirect to another host, and refuses an https to http downgrade", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/go": {
        status: 301,
        headers: { location: "https://other.example/page" },
      },
      "https://other.example/robots.txt": {
        body: "User-agent: *\nDisallow: /\n",
      },
      "https://school.example/down": {
        status: 301,
        headers: { location: "http://school.example/page" },
      },
    });
    expect(
      await fetchPageText("https://school.example/go", f.options),
    ).toMatchObject({ ok: false, reason: "robots-disallowed" });
    expect(f.calls.map((c) => c.url)).toContain(
      "https://other.example/robots.txt",
    );
    expect(f.calls.map((c) => c.url)).not.toContain(
      "https://other.example/page",
    );
    expect(
      await fetchPageText("https://school.example/down", f.options),
    ).toMatchObject({ ok: false, reason: "bad-redirect" });
  });

  it("refuses a URL that is not http(s), and a non-text answer", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/doc.pdf": {
        body: "%PDF",
        headers: { "content-type": "application/pdf" },
      },
    });
    expect(
      await fetchPageText("ftp://school.example/x", f.options),
    ).toMatchObject({ ok: false, reason: "bad-url" });
    expect(await fetchPageText("not a url", f.options)).toMatchObject({
      ok: false,
      reason: "bad-url",
    });
    expect(
      await fetchPageText("https://school.example/doc.pdf", f.options),
    ).toMatchObject({ ok: false, reason: "not-text" });
  });

  it("reports a page with no visible text, and a network failure", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/empty": {
        body: "<html><body><script>render()</script></body></html>",
      },
      "https://school.example/down": new Error("socket hang up"),
    });
    expect(
      await fetchPageText("https://school.example/empty", f.options),
    ).toMatchObject({ ok: false, reason: "no-text" });
    expect(
      await fetchPageText("https://school.example/down", f.options),
    ).toMatchObject({ ok: false, reason: "network" });
  });

  it("keeps plain text as it is", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/t.txt": {
        body: "First line of text\nSecond line of text\n",
        headers: { "content-type": "text/plain" },
      },
    });
    const result = await fetchPageText(
      "https://school.example/t.txt",
      f.options,
    );
    expect(result.ok && result.text).toBe(
      "First line of text\nSecond line of text",
    );
  });
});

describe("runSavePageText (command line)", () => {
  const dir = mkdtempSync(join(tmpdir(), "bk-save-page-"));
  const makeDeps = (table: Record<string, Reply | Error>) => {
    const f = fake(table);
    const out: string[] = [];
    const err: string[] = [];
    const deps: SaveDeps = {
      ...f.options,
      out: (l) => out.push(l),
      err: (l) => err.push(l),
    };
    return { deps, out, err, f };
  };

  it("writes the text to the path it is given and prints a summary line", async () => {
    const { deps, out } = makeDeps({
      ...ROBOTS_OPEN,
      "https://school.example/about/": { body: PAGE_HTML },
    });
    const target = join(dir, "nested", "about.txt");
    expect(
      await runSavePageText(["https://school.example/about/", target], deps),
    ).toBe(0);
    expect(readFileSync(target, "utf8")).toBe(
      "About us\nWe teach English & more.\nOpen daily.\n",
    );
    expect(out.join("\n")).toMatch(/saved .*about\.txt .*sha256=[0-9a-f]{64}/);
  });

  it("exits 1 and writes nothing when the fetch is refused", async () => {
    const { deps, err } = makeDeps({
      "https://school.example/robots.txt": {
        body: "User-agent: *\nDisallow: /\n",
      },
    });
    const target = join(dir, "refused.txt");
    expect(
      await runSavePageText(["https://school.example/about/", target], deps),
    ).toBe(1);
    expect(existsSync(target)).toBe(false);
    expect(err.join("\n")).toContain("robots");
  });

  it("exits 2 on bad usage", async () => {
    const { deps } = makeDeps({});
    expect(await runSavePageText([], deps)).toBe(2);
    expect(await runSavePageText(["https://school.example/"], deps)).toBe(2);
    expect(await runSavePageText(["a", "b", "c"], deps)).toBe(2);
  });
});
