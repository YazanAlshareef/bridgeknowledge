/**
 * The real socket path of `createSafeFetch`, tested against a loopback server
 * on 127.0.0.1. `createGuardedFetch` takes the address check as a parameter
 * only so these tests can reach loopback; the tools always use
 * `createSafeFetch`, whose check cannot be changed from the command line or
 * the environment.
 */
import { execFile } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createGuardedFetch,
  createSafeFetch,
  politeFetcher,
  readCapped,
  type FetchLike,
} from "../../scripts/web-politeness-lib";

const LIB = fileURLToPath(
  new URL("../../scripts/web-politeness-lib.ts", import.meta.url),
);
const REPO = fileURLToPath(new URL("../../", import.meta.url));
const LOOPBACK = async () => [{ address: "127.0.0.1", family: 4 }];
const PUBLIC = async () => [{ address: "93.184.216.34", family: 4 }];

let server: http.Server;
let port = 0;
let connections = 0;
let requests = 0;
const seenCookies: (string | undefined)[] = [];
const open = new Set<http.ServerResponse>();
let closedEndless = false;
let closedHuge = false;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    requests += 1;
    seenCookies.push(req.headers.cookie);
    if (req.url === "/ok") {
      res.setHeader("set-cookie", "tracker=1");
      res.setHeader("content-type", "text/plain");
      res.end("hello");
    } else if (req.url === "/redirect") {
      res.writeHead(302, { location: "http://127.0.0.1:1/elsewhere" });
      res.end();
    } else if (req.url === "/stall") {
      res.writeHead(200, { "content-type": "text/html" });
      res.write("start");
      open.add(res); // then nothing, ever
    } else if (req.url === "/endless") {
      res.writeHead(200, { "content-type": "text/html" });
      const chunk = "x".repeat(64 * 1024);
      res.on("close", () => {
        closedEndless = true;
      });
      const pump = () => {
        while (!res.destroyed && res.write(chunk)) {
          /* keep writing until the socket backs up */
        }
        if (!res.destroyed) res.once("drain", pump);
      };
      pump();
    } else if (req.url === "/huge") {
      res.writeHead(200, {
        "content-type": "text/html",
        "content-length": "50000000",
      });
      const chunk = "y".repeat(64 * 1024);
      res.on("close", () => {
        closedHuge = true;
      });
      const pump = () => {
        while (!res.destroyed && res.write(chunk)) {
          /* keep writing until the socket backs up */
        }
        if (!res.destroyed) res.once("drain", pump);
      };
      pump();
    } else {
      res.writeHead(404).end();
    }
  });
  server.on("connection", () => {
    connections += 1;
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  for (const res of open) res.destroy();
  server.closeAllConnections();
  await new Promise<void>((done) => server.close(() => done()));
});

const waitFor = async (condition: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!condition() && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 20));
  }
  return condition();
};

/** The tools' own wrapper (target check, throttle, timeout) around the test fetch. */
const polite = (timeoutMs = 400): FetchLike =>
  politeFetcher({
    fetch: createGuardedFetch(LOOPBACK, () => false),
    throttle: { wait: async () => {} },
    lookup: PUBLIC,
    allowPorts: [port],
    timeoutMs,
  });

const url = (path: string) => `http://pinned.example:${port}${path}`;

describe("createGuardedFetch over a real socket", () => {
  it("fetches, sends no cookie, drops Set-Cookie and does not follow a redirect", async () => {
    const before = seenCookies.length;
    const ok = await polite()(url("/ok"), {
      headers: { cookie: "session=secret", "user-agent": "t" },
    });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("set-cookie")).toBeNull();
    expect((await readCapped(ok, 1000)).text).toBe("hello");
    expect(seenCookies.slice(before)).toEqual([undefined]);

    const redirect = await polite()(url("/redirect"));
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get("location")).toBe(
      "http://127.0.0.1:1/elsewhere",
    );
  });

  it("gives up on a body that stalls, when the 15 s timeout (here 400 ms) fires", async () => {
    const response = await polite(400)(url("/stall"));
    const start = performance.now();
    await expect(readCapped(response, 1_000_000)).rejects.toBeDefined();
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it("stops an endless body at the cap and closes the connection", async () => {
    const response = await polite(5000)(url("/endless"));
    const { text, truncated } = await readCapped(response, 1_000_000);
    expect(truncated).toBe(true);
    expect(text.length).toBe(1_000_000);
    expect(await waitFor(() => closedEndless)).toBe(true);
  });

  it("stops at the cap when Content-Length announces 50 MB", async () => {
    const response = await polite(5000)(url("/huge"));
    expect(response.headers.get("content-length")).toBe("50000000");
    const { text, truncated } = await readCapped(response, 1_000_000);
    expect(truncated).toBe(true);
    expect(text.length).toBe(1_000_000);
    expect(await waitFor(() => closedHuge)).toBe(true);
  });
});

describe("the real guard (createSafeFetch) never connects to a private address", () => {
  it("refuses a name that resolves to loopback, before any connection", async () => {
    const connectionsBefore = connections;
    const requestsBefore = requests;
    const safe = createSafeFetch(LOOPBACK);
    await expect(safe(url("/ok"))).rejects.toThrow(/private or reserved/);
    expect(connections).toBe(connectionsBefore);
    expect(requests).toBe(requestsBefore);
  });

  it("refuses an IP-literal URL on loopback without connecting", async () => {
    const connectionsBefore = connections;
    await expect(
      createSafeFetch()(`http://127.0.0.1:${port}/ok`),
    ).rejects.toThrow(/private or reserved/);
    expect(connections).toBe(connectionsBefore);
  });

  it("refuses when one of several answers is private", async () => {
    const connectionsBefore = connections;
    const safe = createSafeFetch(async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]);
    await expect(safe(url("/ok"))).rejects.toThrow(/127\.0\.0\.1/);
    expect(connections).toBe(connectionsBefore);
  });
});

describe("an environment proxy cannot route round the guard", () => {
  it("connects directly with NODE_USE_ENV_PROXY=1 and HTTP_PROXY set", async () => {
    let proxied = 0;
    const proxy = http.createServer((_req, res) => {
      proxied += 1;
      res.writeHead(502).end();
    });
    await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
    const proxyPort = (proxy.address() as AddressInfo).port;
    try {
      const code = `
        const lib = await import(${JSON.stringify(LIB)});
        const fetcher = lib.createGuardedFetch(
          async () => [{ address: "127.0.0.1", family: 4 }],
          () => false,
        );
        const response = await fetcher("http://pinned.example:${port}/ok");
        console.log(response.status, (await response.text()));
      `;
      const output = await new Promise<string>((resolve, reject) => {
        execFile(
          process.execPath,
          ["--import", "tsx", "--input-type=module", "-e", code],
          {
            cwd: REPO,
            timeout: 30_000,
            env: {
              PATH: process.env.PATH ?? "",
              NODE_ENV: "test",
              NODE_USE_ENV_PROXY: "1",
              HTTP_PROXY: `http://127.0.0.1:${proxyPort}`,
              http_proxy: `http://127.0.0.1:${proxyPort}`,
              NO_PROXY: "",
              no_proxy: "",
            },
          },
          (error, stdout, stderr) =>
            error
              ? reject(new Error(`${error.message}\n${stderr}`))
              : resolve(stdout),
        );
      });
      expect(output.trim()).toBe("200 hello");
      expect(proxied).toBe(0);
    } finally {
      await new Promise<void>((done) => {
        proxy.closeAllConnections();
        proxy.close(() => done());
      });
    }
  }, 40_000);
});

describe("createGuardedFetch is for tests only", () => {
  it("is used by no script except web-politeness-lib.ts itself", () => {
    const scripts = fileURLToPath(new URL("../../scripts/", import.meta.url));
    const users: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|mts|js|mjs|cjs|sh)$/.test(entry.name)) {
          if (readFileSync(full, "utf8").includes("createGuardedFetch")) {
            users.push(entry.name);
          }
        }
      }
    };
    walk(scripts);
    expect(users).toEqual(["web-politeness-lib.ts"]);
  });

  it("the command-line tools build their fetch with createSafeFetch", () => {
    for (const name of ["save-page-text.ts", "agent-preflight.ts"]) {
      const source = readFileSync(
        fileURLToPath(new URL(`../../scripts/${name}`, import.meta.url)),
        "utf8",
      );
      expect(source, name).toContain("createSafeFetch()");
    }
  });
});
