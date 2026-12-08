import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chownSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import {
  checkOutputPath,
  defaultOutputRoots,
  isSafeRoot,
  fetchPageText,
  runSavePageText,
  writeOutput,
  type SaveDeps,
} from "../../scripts/save-page-text";
import {
  UnsafeTargetError,
  assertPublicTarget,
  createHostThrottle,
  createSafeFetch,
  detectChallenge,
  fileThrottleStore,
  globMatch,
  htmlToText,
  isPrivateAddress,
  looksLikeLoginUrl,
  parseRobots,
  printable,
  RobotsBudgetError,
  readCapped,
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
    options: {
      fetch: fetcher,
      sleep,
      now,
      lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    },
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
  const dir = mkdtempSync(join("/tmp", "bk-save-page-"));
  const makeDeps = (table: Record<string, Reply | Error>) => {
    const f = fake(table);
    const out: string[] = [];
    const err: string[] = [];
    const deps: SaveDeps = {
      ...f.options,
      roots: [dir],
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

// ---------------------------------------------------------------------------
// Review fixes: SSRF, ReDoS, timeouts and caps, output path, throttle store
// ---------------------------------------------------------------------------

const PUBLIC = [{ address: "93.184.216.34", family: 4 }];

describe("isPrivateAddress", () => {
  it.each([
    "127.0.0.1",
    "127.255.255.254",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "0.0.0.0",
    "100.64.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "febf::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:10.0.0.1",
    "::ffff:169.254.169.254",
    "64:ff9b::7f00:1",
    "2002:7f00:1::1",
    "[::1]",
  ])("rejects %s", (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each([
    "8.8.8.8",
    "93.184.216.34",
    "172.15.255.255",
    "172.32.0.1",
    "100.63.0.1",
    "2606:4700::1111",
    "::ffff:8.8.8.8",
  ])("allows %s", (address) => {
    expect(isPrivateAddress(address)).toBe(false);
  });
});

describe("assertPublicTarget", () => {
  const lookup = async () => PUBLIC;

  it.each([
    "file:///etc/passwd",
    "ftp://school.example/x",
    "http://localhost/x",
    "http://app.localhost/x",
    "http://127.0.0.1/x",
    "http://2130706433/x",
    "http://0x7f.1/x",
    "http://[::1]/x",
    "http://[::ffff:127.0.0.1]/x",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/x",
    "http://0.0.0.0/x",
    "https://user:secret@school.example/x",
    "https://school.example:8443/x",
    "not a url",
  ])("refuses %s", async (url) => {
    await expect(assertPublicTarget(url, { lookup })).rejects.toBeInstanceOf(
      UnsafeTargetError,
    );
  });

  it("allows a normal public URL and an explicitly allowed port", async () => {
    await expect(
      assertPublicTarget("https://school.example/about", { lookup }),
    ).resolves.toBeInstanceOf(URL);
    await expect(
      assertPublicTarget("https://school.example:8443/", {
        lookup,
        allowPorts: [8443],
      }),
    ).resolves.toBeInstanceOf(URL);
  });

  it("refuses a name when ANY of its addresses is private", async () => {
    const mixed = async () => [...PUBLIC, { address: "10.0.0.7", family: 4 }];
    await expect(
      assertPublicTarget("https://school.example/", { lookup: mixed }),
    ).rejects.toThrow(/10\.0\.0\.7/);
  });

  it("refuses a name that does not resolve or resolves to nothing", async () => {
    await expect(
      assertPublicTarget("https://school.example/", {
        lookup: async () => {
          throw new Error("ENOTFOUND");
        },
      }),
    ).rejects.toBeInstanceOf(UnsafeTargetError);
    await expect(
      assertPublicTarget("https://school.example/", { lookup: async () => [] }),
    ).rejects.toBeInstanceOf(UnsafeTargetError);
  });
});

describe("SSRF through fetchPageText", () => {
  it("refuses a private start URL without sending anything", async () => {
    const f = fake({});
    const result = await fetchPageText("http://127.0.0.1/admin", f.options);
    expect(result).toMatchObject({ ok: false, reason: "unsafe-target" });
    expect(f.calls).toHaveLength(0);
  });

  it("refuses a redirect to the cloud metadata address", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/go": {
        status: 302,
        headers: { location: "https://169.254.169.254/latest/meta-data/" },
      },
    });
    const result = await fetchPageText("https://school.example/go", f.options);
    expect(result).toMatchObject({ ok: false, reason: "unsafe-target" });
    expect(f.calls.map((c) => c.url).join(" ")).not.toContain("169.254");
  });

  it("refuses a redirect to a name that resolves to a private address", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/go": {
        status: 302,
        headers: { location: "https://internal.example/x" },
      },
    });
    const options = {
      ...f.options,
      lookup: async (host: string) =>
        host === "internal.example"
          ? [{ address: "192.168.0.10", family: 4 }]
          : PUBLIC,
    };
    const result = await fetchPageText("https://school.example/go", options);
    expect(result).toMatchObject({ ok: false, reason: "unsafe-target" });
    expect(f.calls.map((c) => c.url).join(" ")).not.toContain(
      "internal.example",
    );
  });

  it("refuses a robots.txt that redirects to a private address", async () => {
    const f = fake({
      "https://school.example/robots.txt": {
        status: 301,
        headers: { location: "http://10.0.0.1/robots.txt" },
      },
    });
    const result = await fetchPageText("https://school.example/a", f.options);
    expect(result).toMatchObject({ ok: false, reason: "unsafe-target" });
    expect(f.calls.map((c) => c.url)).toEqual([
      "https://school.example/robots.txt",
    ]);
  });

  it("refuses a URL with a user name and password", async () => {
    const f = fake({});
    const result = await fetchPageText(
      "https://a:b@school.example/",
      f.options,
    );
    expect(result).toMatchObject({ ok: false, reason: "unsafe-target" });
    expect(f.calls).toHaveLength(0);
  });
});

describe("createSafeFetch", () => {
  it("refuses at connect time when a name resolves to a private address", async () => {
    const safe = createSafeFetch(async () => [
      { address: "127.0.0.1", family: 4 },
    ]);
    await expect(safe("http://rebind.example:9/")).rejects.toThrow(
      /private or reserved/,
    );
  });

  it("refuses when any one of several answers is private", async () => {
    const safe = createSafeFetch(async () => [
      ...PUBLIC,
      { address: "169.254.169.254", family: 4 },
    ]);
    await expect(safe("http://rebind.example:9/")).rejects.toThrow(
      /169\.254\.169\.254/,
    );
  });
});

describe("robots.txt matching cannot be made slow", () => {
  const timed = (fn: () => unknown) => {
    const start = performance.now();
    const value = fn();
    return { ms: performance.now() - start, value };
  };

  it('finishes "*a" x30 + "b" against a long path in under 100 ms', () => {
    const pattern = "*a".repeat(30) + "b";
    const { ms, value } = timed(() => globMatch(pattern, "a".repeat(4000)));
    expect(value).toBe(false);
    expect(ms).toBeLessThan(100);
    const robots = parseRobots(`User-agent: *\nDisallow: ${pattern}\n`);
    const second = timed(() => robots.allows(`/${"a".repeat(1000)}`));
    expect(second.value).toBe(true);
    expect(second.ms).toBeLessThan(100);
  });

  it("matches wildcards and the $ anchor correctly", () => {
    expect(globMatch("/a*b", "/axxb")).toBe(true);
    expect(globMatch("/a*b", "/axxbzzz")).toBe(true); // prefix match
    expect(globMatch("/a*b$", "/axxbzzz")).toBe(false);
    expect(globMatch("/a*b$", "/axxb")).toBe(true);
    expect(globMatch("/*.pdf$", "/x/y.pdf")).toBe(true);
    expect(globMatch("/*.pdf$", "/x/y.pdf?a=1")).toBe(false);
    expect(globMatch("/*a*a*b$", "/aaab")).toBe(true);
    expect(globMatch("/*a*a*b$", "/aab")).toBe(true);
    expect(globMatch("/*a*a*b$", "/ab")).toBe(false);
    expect(globMatch("/x", "/")).toBe(false);
    expect(globMatch("*", "")).toBe(true);
    expect(globMatch("/a$", "/a")).toBe(true);
  });

  it("does not trust a group with a rule over 512 characters, or a path over 1024", () => {
    const robots = parseRobots(
      `User-agent: *\nDisallow: /${"a".repeat(600)}\nDisallow: /blocked\n`,
    );
    expect(robots.decide("/blocked").state).toBe("unknown");
    expect(robots.allows("/blocked")).toBe(false); // fails closed
    const ok = parseRobots("User-agent: *\nDisallow: /blocked\n");
    expect(ok.decide(`/${"a".repeat(1100)}`).state).toBe("unknown");
    expect(ok.decide("/blocked").state).toBe("disallowed");
  });

  it("skips an empty User-agent, matches our token exactly, and normalises percent-encoding", () => {
    const empty = parseRobots("User-agent:\nDisallow: /\n");
    expect(empty.allows("/x")).toBe(true);
    // "bridge" is a substring of our token but not our token.
    const partial = parseRobots(
      "User-agent: *\nDisallow:\n\nUser-agent: bridge\nDisallow: /\n",
    );
    expect(partial.allows("/x")).toBe(true);
    const exact = parseRobots(
      "User-agent: *\nDisallow:\n\nUser-agent: BridgeKnowledge\nDisallow: /\n",
    );
    expect(exact.allows("/x")).toBe(false);
    expect(
      parseRobots("User-agent: *\nDisallow: /%61bout\n").allows("/about"),
    ).toBe(false);
    expect(
      parseRobots("User-agent: *\nDisallow: /about\n").allows("/%61bout"),
    ).toBe(false);
    expect(
      parseRobots("User-agent: *\nDisallow: /a%2fb\n").allows("/a%2Fb"),
    ).toBe(false);
    expect(
      parseRobots("User-agent: *\nDisallow: /a%2fb\n").allows("/a/b"),
    ).toBe(true);
  });
});

describe("htmlToText cannot be made slow", () => {
  const timed = (fn: () => string) => {
    const start = performance.now();
    const value = fn();
    return { ms: performance.now() - start, value };
  };

  it("handles 30,000 unterminated comments and 20,000 unterminated tags in under 100 ms", () => {
    const a = timed(() => htmlToText(`<p>visible</p>${"<!--".repeat(30_000)}`));
    expect(a.value).toBe("visible");
    expect(a.ms).toBeLessThan(100);
    const b = timed(() =>
      htmlToText(`<p>visible</p>${"<div ".repeat(20_000)}`),
    );
    expect(b.value).toBe("visible");
    expect(b.ms).toBeLessThan(100);
    const c = timed(() => htmlToText(`<p>x</p>${"<script>".repeat(20_000)}`));
    expect(c.ms).toBeLessThan(100);
    const d = timed(() => htmlToText("<".repeat(100_000)));
    expect(d.ms).toBeLessThan(100);
  });

  it("hides everything after an unterminated comment, tag or script", () => {
    expect(htmlToText("<p>shown</p><!-- secret <p>hidden</p>")).toBe("shown");
    expect(htmlToText("<p>shown</p><div class='a'")).toBe("shown");
    expect(htmlToText("<p>shown</p><script>var a = 1;")).toBe("shown");
  });

  it("keeps a lone less-than sign, treats <header> as text and <head> as skipped", () => {
    expect(htmlToText("<p>1 < 2 and 3 > 2</p>")).toBe("1 < 2 and 3 > 2");
    expect(
      htmlToText(
        "<header>Top</header><head><title>T</title></head><p>Body</p>",
      ),
    ).toBe("Top\nBody");
  });

  it("strips NUL and lone surrogates from decoded entities, keeps real characters", () => {
    expect(htmlToText("<p>a&#0;b&#xD800;c&#x110000;d&#x1F600;e&#65;</p>")).toBe(
      "abcd\u{1F600}eA",
    );
    expect(htmlToText("<p>x\u0000y</p>")).toBe("xy");
  });
});

describe("detectChallenge markers", () => {
  const long = `<p>${"word ".repeat(1000)}</p>`;

  it("does not call a normal page with Cloudflare's injected script a challenge", () => {
    expect(
      detectChallenge(
        `<script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script>${long}`,
      ),
    ).toBeNull();
  });

  it("never calls Cloudflare's injected script a challenge, even on a short page", () => {
    const script =
      '<script src="/cdn-cgi/challenge-platform/h/b/orchestrate.js"></script>';
    expect(detectChallenge(`${script}<p>Wait</p>`)).toBeNull();
    expect(
      detectChallenge(`${script}<p>${"word ".repeat(500)}</p>`),
    ).toBeNull();
  });

  it("recognises cf-chl, the JavaScript-and-cookies page, Akamai and DataDome", () => {
    expect(detectChallenge('<form id="cf-chl-form"></form>')).toMatch(
      /Cloudflare/,
    );
    expect(
      detectChallenge("<p>Enable JavaScript and cookies to continue</p>"),
    ).toMatch(/Cloudflare/);
    expect(
      detectChallenge(
        "<h1>Access Denied</h1>Reference #18.2d351ab8.1557333295.a4e16ab",
      ),
    ).toMatch(/Akamai|access denied/i);
    expect(
      detectChallenge("<p>Reference #18.2d351ab8.1557333295.a4e16ab</p>"),
    ).toBe("Akamai block page");
    expect(
      detectChallenge(
        '<iframe src="https://geo.captcha-delivery.com/x"></iframe>',
      ),
    ).toBe("DataDome page");
    expect(
      detectChallenge(
        `<script src="https://js.datadome.co/tags.js"></script>${long}`,
      ),
    ).toBeNull();
  });
});

describe("readCapped and timeouts", () => {
  const stream = (
    pull: (
      c: ReadableStreamDefaultController<Uint8Array>,
    ) => void | Promise<void>,
    cancelled?: () => void,
  ) => new ReadableStream<Uint8Array>({ pull, cancel: () => cancelled?.() });

  it("stops an endless stream at the cap, with no Content-Length", async () => {
    let cancelled = false;
    const chunk = new Uint8Array(64 * 1024).fill(97);
    const response = new Response(
      stream(
        (c) => c.enqueue(chunk),
        () => {
          cancelled = true;
        },
      ),
    );
    const start = performance.now();
    const { text, truncated } = await readCapped(response, 1_000_000);
    expect(truncated).toBe(true);
    expect(text.length).toBe(1_000_000);
    expect(performance.now() - start).toBeLessThan(2000);
    await Promise.resolve();
    expect(cancelled).toBe(true);
  });

  it("reads a small body whole, across chunks, and decodes multi-byte text", async () => {
    const bytes = new TextEncoder().encode(
      "caf\u00E9 \u0645\u062F\u0631\u0633\u0629",
    );
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(bytes.slice(0, 4)); // splits the \u00E9
          c.enqueue(bytes.slice(4));
          c.close();
        },
      }),
    );
    expect(await readCapped(response, 1000)).toEqual({
      text: "caf\u00E9 \u0645\u062F\u0631\u0633\u0629",
      truncated: false,
    });
  });

  it("gives up on a stalled body when the request timeout fires", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
    });
    const stalled: FetchLike = async (url, init) => {
      if (url.endsWith("/robots.txt")) return f.options.fetch(url, init);
      return new Response(
        stream(() => new Promise<void>(() => {})),
        {
          headers: { "content-type": "text/html" },
        },
      );
    };
    const start = performance.now();
    const result = await fetchPageText("https://school.example/slow", {
      ...f.options,
      fetch: stalled,
      timeoutMs: 50,
    });
    expect(result).toMatchObject({ ok: false, reason: "network" });
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it("treats a stalled robots.txt as unreadable, so nothing else is fetched", async () => {
    const calls: string[] = [];
    const stalled: FetchLike = async (url) => {
      calls.push(url);
      return new Response(stream(() => new Promise<void>(() => {})));
    };
    const result = await fetchPageText("https://school.example/a", {
      ...fake({}).options,
      fetch: stalled,
      timeoutMs: 50,
    });
    expect(result).toMatchObject({ ok: false, reason: "robots-unknown" });
    expect(calls).toEqual(["https://school.example/robots.txt"]);
  });

  it("refuses a page over 1 MB, whether sized or endless", async () => {
    const big = fake({
      ...ROBOTS_OPEN,
      "https://school.example/big": { body: `<p>${"x".repeat(1_100_000)}</p>` },
    });
    expect(
      await fetchPageText("https://school.example/big", big.options),
    ).toMatchObject({
      ok: false,
      reason: "too-large",
    });
    const chunk = new Uint8Array(64 * 1024).fill(120);
    const endless: FetchLike = async (url, init) =>
      url.endsWith("/robots.txt")
        ? big.options.fetch(url, init)
        : new Response(
            stream((c) => c.enqueue(chunk)),
            {
              headers: { "content-type": "text/html" },
            },
          );
    expect(
      await fetchPageText("https://school.example/endless", {
        ...big.options,
        fetch: endless,
      }),
    ).toMatchObject({ ok: false, reason: "too-large" });
  });

  it("reads at most 512 KB of robots.txt", async () => {
    const rules = `User-agent: *\n${"# padding\n".repeat(70_000)}Disallow: /late\n`;
    const f = fake({
      "https://school.example/robots.txt": {
        body: rules,
        headers: { "content-type": "text/plain" },
      },
      "https://school.example/late": { body: PAGE_HTML },
    });
    // The Disallow line sits past the 512 KB cut, so it is never read.
    expect(
      (await fetchPageText("https://school.example/late", f.options)).ok,
    ).toBe(true);
  });

  it("passes an abort signal to every request", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/about/": { body: PAGE_HTML },
    });
    await fetchPageText("https://school.example/about/", f.options);
    expect(f.calls.length).toBe(2);
    for (const call of f.calls)
      expect(call.init?.signal).toBeInstanceOf(AbortSignal);
  });
});

describe("output path rules", () => {
  const made: string[] = [];
  const tmp = (prefix: string) => {
    const d = mkdtempSync(join("/tmp", prefix));
    made.push(d);
    return d;
  };
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });

  it("accepts a new file inside the allowed folder, refuses outside and '..'", () => {
    const root = tmp("bk-root-");
    const outside = tmp("bk-outside-");
    expect(checkOutputPath(join(root, "a", "b.txt"), [root], false)).toBe(
      join(root, "a", "b.txt"),
    );
    expect(() =>
      checkOutputPath(join(outside, "x.txt"), [root], false),
    ).toThrow(/inside \/tmp, \/var\/tmp or \.\/tmp/);
    expect(() => checkOutputPath(`${root}/a/../b.txt`, [root], false)).toThrow(
      /\.\./,
    );
    expect(() => checkOutputPath(`${root}/../x.txt`, [root], false)).toThrow(
      /\.\./,
    );
    expect(() => checkOutputPath(root, [root], false)).toThrow();
    expect(() => checkOutputPath(join(root, "x.txt"), [], false)).toThrow(
      /inside \/tmp, \/var\/tmp or \.\/tmp/,
    );
  });

  it("refuses a symlinked folder that leads out of the allowed folder", () => {
    const root = tmp("bk-root-");
    const outside = tmp("bk-outside-");
    symlinkSync(outside, join(root, "escape"));
    expect(() =>
      checkOutputPath(join(root, "escape", "x.txt"), [root], false),
    ).toThrow(/symlink/);
    expect(() =>
      checkOutputPath(join(root, "escape", "deeper", "x.txt"), [root], false),
    ).toThrow(/symlink/);
  });

  it("refuses a symlinked file, even with --overwrite", () => {
    const root = tmp("bk-root-");
    const outside = tmp("bk-outside-");
    writeFileSync(join(outside, "victim.txt"), "keep me");
    symlinkSync(join(outside, "victim.txt"), join(root, "link.txt"));
    expect(() => checkOutputPath(join(root, "link.txt"), [root], true)).toThrow(
      /symlink/,
    );
    expect(readFileSync(join(outside, "victim.txt"), "utf8")).toBe("keep me");
  });

  it("will not replace an existing file without --overwrite, and writes private files", () => {
    const root = tmp("bk-root-");
    const path = join(root, "sub", "page.txt");
    writeOutput(checkOutputPath(path, [root], false), "one\n", false);
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(statSync(join(root, "sub")).mode & 0o777).toBe(0o700);
    expect(() => checkOutputPath(path, [root], false)).toThrow(
      /already exists/,
    );
    expect(() => writeOutput(path, "two\n", false)).toThrow(/EEXIST/);
    expect(readFileSync(path, "utf8")).toBe("one\n");
    writeOutput(checkOutputPath(path, [root], true), "two\n", true);
    expect(readFileSync(path, "utf8")).toBe("two\n");
  });

  it("the command line refuses a bad path before fetching anything", async () => {
    const root = tmp("bk-root-");
    const f = fake({
      ...ROBOTS_OPEN,
      "https://school.example/a": { body: PAGE_HTML },
    });
    const err: string[] = [];
    const deps: SaveDeps = {
      ...f.options,
      roots: [root],
      out: () => {},
      err: (l) => err.push(l),
    };
    expect(
      await runSavePageText(
        ["https://school.example/a", "/etc/bk-should-not-exist.txt"],
        deps,
      ),
    ).toBe(1);
    expect(f.calls).toHaveLength(0);
    expect(err.join("\n")).toContain("output-path");
    // There is no --scratch, and AGENT_SCRATCH_BASE does not widen the roots.
    const other = tmp("bk-scratch-");
    expect(
      await runSavePageText(
        ["https://school.example/a", join(other, "p.txt"), "--scratch", other],
        deps,
      ),
    ).toBe(2);
    const saved = process.env.AGENT_SCRATCH_BASE;
    process.env.AGENT_SCRATCH_BASE = other;
    try {
      expect(
        await runSavePageText(
          ["https://school.example/a", join(other, "p.txt")],
          deps,
        ),
      ).toBe(1);
    } finally {
      if (saved === undefined) delete process.env.AGENT_SCRATCH_BASE;
      else process.env.AGENT_SCRATCH_BASE = saved;
    }
    expect(existsSync(join(other, "p.txt"))).toBe(false);
    expect(
      await runSavePageText(["https://school.example/a", "x", "--wat"], deps),
    ).toBe(2);
  });
});

describe("throttle persistence", () => {
  const made: string[] = [];
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });
  const tmp = () => {
    const d = mkdtempSync(join(tmpdir(), "bk-throttle-"));
    made.push(d);
    return d;
  };

  it("keeps the last time in a private folder, so a second run still waits", async () => {
    const f = fake({});
    const dir = join(tmp(), "state");
    const store = fileThrottleStore(dir);
    const first = createHostThrottle({
      ...f.options,
      load: store.load,
      save: store.save,
    });
    await first.wait("school.example");
    expect(statSync(dir).mode & 0o777).toBe(0o700);
    expect(statSync(join(dir, "school.example.txt")).mode & 0o777).toBe(0o600);

    // A new process: a new throttle object over the same store.
    const second = createHostThrottle({
      ...f.options,
      load: store.load,
      save: store.save,
    });
    const before = f.options.now();
    await second.wait("school.example");
    expect(f.options.now() - before).toBe(3000);
  });

  it("refuses to use a symlinked state folder", () => {
    const real = tmp();
    const link = join(tmp(), "link");
    symlinkSync(real, link);
    const store = fileThrottleStore(link);
    store.save("school.example", 123);
    expect(store.load("school.example")).toBeNull();
    expect(readdirSync(real)).toEqual([]);
  });

  it("ignores a stored time in the future and never waits more than one gap", async () => {
    const f = fake({});
    const start = f.options.now();
    const future = createHostThrottle({
      ...f.options,
      load: () => start + 10 ** 9,
    });
    await future.wait("a.example");
    expect(f.options.now() - start).toBe(0);
    const recent = createHostThrottle({
      ...f.options,
      load: () => f.options.now() - 1,
    });
    await recent.wait("b.example");
    expect(f.options.now() - start).toBe(2999);
  });

  it("ignores garbage in the state file", () => {
    const dir = tmp();
    writeFileSync(join(dir, "school.example.txt"), "not a number");
    expect(fileThrottleStore(dir).load("school.example")).toBeNull();
  });
});

describe("printable", () => {
  it("replaces control and bidi characters in remote text", () => {
    expect(printable("a\u001B[31mred\u0007\nb\u202Ec")).toBe("a?[31mred??b?c");
    expect(printable("x".repeat(500), 10)).toHaveLength(10);
  });
});

// ---------------------------------------------------------------------------
// Second review: robots budget, output roots, challenge markers, HTML edges
// ---------------------------------------------------------------------------

describe("robots decisions have a step budget and fail closed", () => {
  const timed = <T>(fn: () => T) => {
    const start = performance.now();
    const value = fn();
    return { ms: performance.now() - start, value };
  };

  it("answers unknown at once for 346 rules of '*' + 1500 a + 'b' (over the rule cap)", () => {
    const rule = `Disallow: *${"a".repeat(1500)}b\n`;
    const body = `User-agent: *\n${rule.repeat(346)}`;
    expect(body.length).toBeGreaterThan(500_000);
    const robots = parseRobots(body);
    const { ms, value } = timed(() => robots.decide(`/${"a".repeat(1000)}`));
    expect(value.state).toBe("unknown");
    expect(ms).toBeLessThan(200);
  });

  it("gives up with unknown when rules under the cap still cost too much", () => {
    const rule = `Disallow: *${"a".repeat(400)}b\n`;
    const robots = parseRobots(`User-agent: *\n${rule.repeat(346)}`);
    const { ms, value } = timed(() => robots.decide(`/${"a".repeat(1000)}`));
    expect(value.state).toBe("unknown");
    expect(robots.allows(`/${"a".repeat(1000)}`)).toBe(false);
    expect(ms).toBeLessThan(200);
  });

  it("throws RobotsBudgetError from globMatch once the budget is spent", () => {
    expect(() =>
      globMatch("*a".repeat(30) + "b", "a".repeat(1000), { left: 1000 }),
    ).toThrow(RobotsBudgetError);
    expect(globMatch("/a*b", "/axxb", { left: 1000 })).toBe(true);
  });

  it("treats more than 1000 rules in the chosen group as unknown", () => {
    const body = `User-agent: *\n${"Disallow: /x\n".repeat(1001)}`;
    expect(parseRobots(body).decide("/y").state).toBe("unknown");
    const fine = `User-agent: *\n${"Disallow: /x\n".repeat(1000)}`;
    expect(parseRobots(fine).decide("/y").state).toBe("allowed");
  });

  it("makes the page fetch stop with robots-unknown, so nothing is fetched", async () => {
    const rule = `Disallow: *${"a".repeat(400)}b\n`;
    const f = fake({
      "https://school.example/robots.txt": {
        body: `User-agent: *\n${rule.repeat(346)}`,
        headers: { "content-type": "text/plain" },
      },
      [`https://school.example/${"a".repeat(1000)}`]: { body: PAGE_HTML },
    });
    const result = await fetchPageText(
      `https://school.example/${"a".repeat(1000)}`,
      f.options,
    );
    expect(result).toMatchObject({ ok: false, reason: "robots-unknown" });
    expect(f.calls).toHaveLength(1);
  });

  it("does not silently shorten a long path: unknown, not allowed", async () => {
    const f = fake({
      ...ROBOTS_OPEN,
      [`https://school.example/${"a".repeat(1200)}`]: { body: PAGE_HTML },
    });
    const result = await fetchPageText(
      `https://school.example/${"a".repeat(1200)}`,
      f.options,
    );
    expect(result).toMatchObject({ ok: false, reason: "robots-unknown" });
  });
});

describe("robots groups, tokens and encodings", () => {
  it("honours a group that names either of our user agents or the product", () => {
    for (const agent of [
      "BridgeKnowledge-PageText",
      "BridgeKnowledge-Preflight",
      "bridgeknowledge",
    ]) {
      const robots = parseRobots(
        `User-agent: *\nDisallow:\n\nUser-agent: ${agent}\nDisallow: /\n`,
      );
      expect(robots.allows("/x"), agent).toBe(false);
    }
  });

  it("splits lines on CRLF, LF and bare CR", () => {
    for (const eol of ["\r\n", "\n", "\r"]) {
      const robots = parseRobots(`User-agent: *${eol}Disallow: /x${eol}`);
      expect(robots.allows("/x"), JSON.stringify(eol)).toBe(false);
    }
  });

  it("percent-encodes non-ASCII characters in rules and paths before matching", () => {
    const robots = parseRobots("User-agent: *\nDisallow: /caf\u00E9\n");
    expect(robots.allows("/caf%C3%A9")).toBe(false);
    expect(robots.allows("/caf\u00E9")).toBe(false);
    expect(robots.allows("/cafe")).toBe(true);
    const encoded = parseRobots("User-agent: *\nDisallow: /caf%c3%a9\n");
    expect(encoded.allows("/caf\u00E9")).toBe(false);
  });
});

describe("output roots cannot be widened", () => {
  const made: string[] = [];
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });
  const tmp = () => {
    const d = mkdtempSync(join("/tmp", "bk-roots-"));
    made.push(d);
    return d;
  };

  it.each([
    ["/"],
    ["/root"],
    ["/etc"],
    ["/usr"],
    [homedir()],
    [dirname(homedir())],
  ])("refuses %s as a root", (root) => {
    expect(isSafeRoot(root)).toBe(false);
    expect(() =>
      checkOutputPath(join(root, "bk-never", "x.txt"), [root], false),
    ).toThrow(/inside \/tmp, \/var\/tmp or \.\/tmp/);
  });

  it("refuses /etc/cron.d/x.txt even when '/' is offered as a root", () => {
    expect(() => checkOutputPath("/etc/cron.d/x.txt", ["/"], true)).toThrow(
      /inside \/tmp, \/var\/tmp or \.\/tmp/,
    );
  });

  it("accepts /tmp, folders inside it, and ./tmp, from a fixed list", () => {
    const inside = tmp();
    expect(isSafeRoot(inside)).toBe(true);
    expect(isSafeRoot("/tmp")).toBe(true);
    expect(isSafeRoot(join(process.cwd(), "tmp"))).toBe(true);
    expect(defaultOutputRoots()).toEqual([
      "/tmp",
      "/var/tmp",
      "/var/folders",
      "/private/tmp",
      "/private/var/tmp",
      "/private/var/folders",
      join(process.cwd(), "tmp"),
    ]);
  });

  it("needs at least three path segments, so a file directly under /tmp is refused", () => {
    expect(() =>
      checkOutputPath("/tmp/bk-direct.txt", ["/tmp"], false),
    ).toThrow(/three folders deep/);
  });
});

describe("challenge markers that need a thin page", () => {
  const long = `<p>${"word ".repeat(300)}</p>`;

  it("flags 'Protected by Vercel' and an Access Denied title only on a thin page", () => {
    expect(detectChallenge("<p>Protected by Vercel</p>")).toBe(
      "Vercel protection page",
    );
    expect(detectChallenge("<title>Access Denied</title><p>No.</p>")).toBe(
      "access denied page",
    );
  });

  it("does not flag them on a page with real text, <main> or <article>", () => {
    expect(
      detectChallenge(`<footer>Protected by Vercel</footer>${long}`),
    ).toBeNull();
    expect(detectChallenge("<title>Access Denied</title>" + long)).toBeNull();
    expect(
      detectChallenge("<main><p>Protected by Vercel is our topic.</p></main>"),
    ).toBeNull();
    expect(
      detectChallenge(
        "<article><p>Why Access Denied pages matter.</p></article>",
      ),
    ).toBeNull();
  });

  it("still flags the strong markers on any page", () => {
    expect(detectChallenge(`<title>Just a moment...</title>${long}`)).toMatch(
      /Cloudflare/,
    );
    expect(detectChallenge(`<p>Vercel Security Checkpoint</p>${long}`)).toMatch(
      /Vercel/,
    );
  });
});

describe("htmlToText edge cases", () => {
  it("does not hide the page when <head> has no </head>", () => {
    expect(
      htmlToText("<head><title>T</title><body><p>Shown</p></body>"),
    ).toContain("Shown");
  });

  it("treats <!--> and <!---> as empty comments", () => {
    expect(htmlToText("<p>a</p><!--><p>visible</p>")).toBe("a\nvisible");
    expect(htmlToText("<p>a</p><!---><p>visible</p>")).toBe("a\nvisible");
    expect(htmlToText("<p>a</p><!-- c --><p>b</p>")).toBe("a\nb");
  });

  it("does not leak the rest of a tag whose attribute contains '>'", () => {
    expect(htmlToText('<a title="x>y">link</a>')).toBe("link");
    expect(htmlToText("<a title='x>y' href=z>link</a>")).toBe("link");
    expect(htmlToText("<p>1 > 0</p>")).toBe("1 > 0");
  });

  it("drops the rest of the page on an unterminated quoted attribute, quickly", () => {
    expect(htmlToText('<p>shown</p><a title="never closed>hidden')).toBe(
      "shown",
    );
    const start = performance.now();
    htmlToText(`<p>x</p>${'<a title="'.repeat(20_000)}`);
    expect(performance.now() - start).toBeLessThan(100);
  });
});

describe("address ranges, printable and login URLs", () => {
  it.each([
    "::ffff:0:7f00:1",
    "::ffff:0:10.0.0.1",
    "fec0::1",
    "64:ff9b:1::1",
    "192.0.2.5",
    "198.51.100.7",
    "203.0.113.9",
    "2001:db8::1",
  ])("rejects %s", (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it("still allows a public address inside the IPv4-translated form", () => {
    expect(isPrivateAddress("::ffff:0:8.8.8.8")).toBe(false);
  });

  it("strips Arabic letter mark, BOM, word joiners and line separators", () => {
    const text = "a\u061Cb\uFEFFc\u2060d\u2064e\u2028f\u2029g";
    expect(printable(text)).toBe("a?b?c?d?e?f?g");
  });

  it("flags real login steps but not ordinary paths", () => {
    for (const yes of [
      "https://vercel.com/login?next=/x",
      "https://vercel.com/sso-api?url=https%3A%2F%2Fx",
      "/sign-in",
      "https://login.example.com/",
      "https://x.example/auth/callback",
      "https://x.example/oauth2/authorize",
    ]) {
      expect(looksLikeLoginUrl(yes), yes).toBe(true);
    }
    for (const no of [
      "/session-info",
      "/accounts/",
      "/author/jane",
      "/login-help-faq",
      "https://login.com/",
      "https://www.example.com/about",
      "https://www.example.com/",
    ]) {
      expect(looksLikeLoginUrl(no), no).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// Third review: no quadratic HTML, fixed output roots, robots only when needed
// ---------------------------------------------------------------------------

describe("htmlToText stays linear on repeated openers", () => {
  const under200 = (name: string, html: string) => {
    const start = performance.now();
    htmlToText(html);
    const ms = performance.now() - start;
    expect(ms, name).toBeLessThan(200);
  };

  it.each([
    ["<head> x160000", "<head>".repeat(160_000)],
    ["<head>x x140000", "<head>x".repeat(140_000)],
    ["<script> x160000", "<script>".repeat(160_000)],
    ["<style> x160000", "<style>".repeat(160_000)],
    ["<title> x160000", "<title>".repeat(160_000)],
    ["<noscript> x160000", "<noscript>".repeat(160_000)],
    ["<template> x160000", "<template>".repeat(160_000)],
    ["<svg> x160000", "<svg>".repeat(160_000)],
    ["<textarea> x160000", "<textarea>".repeat(160_000)],
    ["<!-- x250000", "<!--".repeat(250_000)],
    ['<a title=" x20000', '<a title="'.repeat(20_000)],
  ])("%s finishes under 200 ms", (name, html) => {
    under200(name, `<p>start</p>${html}`);
  });

  it("also keeps detectChallenge fast on those inputs", () => {
    const start = performance.now();
    detectChallenge("<head>".repeat(160_000));
    expect(performance.now() - start).toBeLessThan(400);
  });

  it("still shows the page after a head that is never closed, and skips a closed one", () => {
    expect(htmlToText("<head><title>T</title><p>Shown</p>")).toContain("Shown");
    expect(htmlToText("<head><p>Hidden</p></head><p>Shown</p>")).toBe("Shown");
    expect(htmlToText("<head><meta><head><p>Both open</p>")).toContain(
      "Both open",
    );
  });
});

describe("output roots are fixed paths, not $TMPDIR", () => {
  const made: string[] = [];
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });
  const tmpFolder = (prefix: string) => {
    const d = mkdtempSync(join("/tmp", prefix));
    made.push(d);
    return d;
  };
  const SAVE = fileURLToPath(
    new URL("../../scripts/save-page-text.ts", import.meta.url),
  );
  const REPO = fileURLToPath(new URL("../../", import.meta.url));

  /** Run the path check in a child process whose TMPDIR points somewhere hostile. */
  const inChild = (tmpdirValue: string, targets: string[]) => {
    const code = `
      const m = await import(${JSON.stringify(SAVE)});
      const results = {};
      results.roots = m.defaultOutputRoots();
      for (const target of ${JSON.stringify(targets)}) {
        try {
          m.checkOutputPath(target, m.defaultOutputRoots(), true);
          results[target] = "accepted";
        } catch (error) {
          results[target] = "refused";
        }
      }
      console.log(JSON.stringify(results));
    `;
    const out = execFileSync(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "-e", code],
      {
        cwd: REPO,
        timeout: 30_000,
        encoding: "utf8",
        env: {
          PATH: process.env.PATH ?? "",
          NODE_ENV: "test",
          TMPDIR: tmpdirValue,
          // tsx keeps its cache in $TMPDIR/tsx-<uid>; a normal user cannot
          // create that in /etc, so the cache is off for these children.
          TSX_DISABLE_CACHE: "1",
        },
      },
    );
    return JSON.parse(out.trim().split("\n").pop() as string) as Record<
      string,
      string | string[]
    >;
  };

  it.each([
    ["/etc", "/etc/a/b.txt"],
    ["/root/.ssh", "/root/.ssh/authorized_keys"],
    ["/usr/lib", "/usr/lib/x/y.txt"],
    ["/root/.cache", "/root/.cache/x/y.txt"],
    ["/home", "/home/user/.bashrc"],
  ])("TMPDIR=%s does not make %s writable", (tmpdirValue, target) => {
    const marker = join("/tmp", `bk-ok-${process.pid}`, "page.txt");
    mkdirSync(dirname(marker), { recursive: true });
    made.push(dirname(marker));
    const result = inChild(tmpdirValue, [target, marker]);
    expect(result[target]).toBe("refused");
    expect(result[marker]).toBe("accepted"); // /tmp still works
    expect(result.roots).not.toContain(tmpdirValue);
  });

  it("refuses a ./tmp that is a symlink to somewhere else", () => {
    const cwd = tmpFolder("bk-cwd-");
    mkdirSync(join(cwd, ".git"));
    symlinkSync("/usr/lib", join(cwd, "tmp"));
    const ctx = { cwd, home: homedir() };
    expect(isSafeRoot(join(cwd, "tmp"), ctx)).toBe(false);
    expect(() =>
      checkOutputPath(
        join(cwd, "tmp", "authorized_keys"),
        defaultOutputRoots(ctx),
        true,
        ctx,
      ),
    ).toThrow();
  });

  it("accepts a real ./tmp, and refuses a symlinked folder inside /tmp that leads out", () => {
    const cwd = tmpFolder("bk-cwd-");
    mkdirSync(join(cwd, ".git"));
    mkdirSync(join(cwd, "tmp"));
    const ctx = { cwd, home: homedir() };
    expect(isSafeRoot(join(cwd, "tmp"), ctx)).toBe(true);
    expect(defaultOutputRoots(ctx)).toContain(join(cwd, "tmp"));
    const out = tmpFolder("bk-linkout-");
    symlinkSync("/etc", join(out, "etc-link"));
    expect(isSafeRoot(join(out, "etc-link"))).toBe(false);
  });

  // The cwd must be outside /tmp, /var/tmp etc. (those roots allow it anyway).
  it.skipIf(!existsSync("/dev/shm"))(
    "refuses ./tmp when the cwd is not in a git repo, accepts it from a repo subfolder",
    () => {
      const repo = mkdtempSync(join("/dev/shm", "bk-repo-"));
      made.push(repo);
      mkdirSync(join(repo, ".git"));
      const sub = join(repo, "sub");
      mkdirSync(join(sub, "tmp"), { recursive: true });
      expect(isSafeRoot(join(sub, "tmp"), { cwd: sub, home: homedir() })).toBe(
        true,
      );

      // Like `cd /var/www/html && mkdir tmp`: the cwd alone must not pick a root.
      const plain = mkdtempSync(join("/dev/shm", "bk-nogit-"));
      made.push(plain);
      mkdirSync(join(plain, "tmp"));
      const ctx = { cwd: plain, home: homedir() };
      expect(isSafeRoot(join(plain, "tmp"), ctx)).toBe(false);
      expect(defaultOutputRoots(ctx)).not.toContain(join(plain, "tmp"));
      expect(() =>
        checkOutputPath(
          join(plain, "tmp", "a", "x.txt"),
          [join(plain, "tmp")],
          false,
          ctx,
        ),
      ).toThrow(/must be inside/);
    },
  );

  it.skipIf(process.getuid?.() !== 0)(
    "refuses a folder below the root that another user owns",
    () => {
      const out = tmpFolder("bk-owner-");
      const mine = join(out, "mine");
      const theirs = join(out, "theirs");
      mkdirSync(join(mine, "sub"), { recursive: true });
      mkdirSync(join(theirs, "sub"), { recursive: true });
      chownSync(theirs, 54321, 54321);
      chownSync(mine, 0, 0);
      expect(
        checkOutputPath(join(mine, "sub", "x.txt"), [out], false),
      ).toContain("mine");
      expect(() =>
        checkOutputPath(join(theirs, "sub", "x.txt"), [out], false),
      ).toThrow(/owned by another user/);
    },
  );

  it("still refuses the previously refused roots", () => {
    for (const root of [
      "/",
      "/root",
      "/etc",
      "/usr",
      homedir(),
      dirname(homedir()),
    ]) {
      expect(isSafeRoot(root), root).toBe(false);
    }
  });
});

describe("robots.txt is 'unknown' only when a rule could matter", () => {
  const longPath = `/${"a".repeat(1200)}`;

  it("allows any path when there is no Disallow rule at all", () => {
    expect(parseRobots("").decide(longPath).state).toBe("allowed");
    expect(
      parseRobots("User-agent: *\nDisallow:\n").decide(longPath).state,
    ).toBe("allowed");
    const onlyAllow = `User-agent: *\n${"Allow: /x\n".repeat(1100)}`;
    expect(parseRobots(onlyAllow).decide(longPath).state).toBe("allowed");
    expect(parseRobots(onlyAllow).allows("/anything")).toBe(true);
  });

  it("is unknown for a long path only when a Disallow rule exists", () => {
    expect(
      parseRobots("User-agent: *\nDisallow: /x\n").decide(longPath).state,
    ).toBe("unknown");
  });

  it("treats dropped Allow rules as unknown only when a Disallow exists too", () => {
    const manyAllows = "Allow: /x\n".repeat(1001);
    expect(parseRobots(`User-agent: *\n${manyAllows}`).decide("/y").state).toBe(
      "allowed",
    );
    expect(
      parseRobots(`User-agent: *\nDisallow: /z\n${manyAllows}`).decide("/y")
        .state,
    ).toBe("unknown");
  });

  it("ignores the size of groups we do not use", () => {
    const body = `User-agent: SomeoneElse\n${"Disallow: /x\n".repeat(5000)}\nUser-agent: *\nDisallow: /secret\n`;
    const robots = parseRobots(body);
    expect(robots.decide("/open").state).toBe("allowed");
    expect(robots.decide("/secret").state).toBe("disallowed");
  });

  it("lets a page on a site with no robots.txt through, however long the path", async () => {
    const url = `https://school.example${longPath}`;
    const f = fake({ [url]: { body: PAGE_HTML } });
    expect((await fetchPageText(url, f.options)).ok).toBe(true);
  });
});

describe("login URL spellings", () => {
  it("flags /users/sign_in, /signin.aspx and /wp-login.php", () => {
    for (const yes of [
      "https://gitlab.example/users/sign_in",
      "https://x.example/signin.aspx",
      "https://x.example/wp-login.php?redirect_to=%2F",
      "/Account/Login.aspx",
    ]) {
      expect(looksLikeLoginUrl(yes), yes).toBe(true);
    }
    for (const no of [
      "/sign-up",
      "/signing-day",
      "/login-help-faq",
      "/blog/log",
    ]) {
      expect(looksLikeLoginUrl(no), no).toBe(false);
    }
  });
});
