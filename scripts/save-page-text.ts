/**
 * Save the visible text of one web page to a file (agent workflow audit, A2).
 *
 *   pnpm exec tsx scripts/save-page-text.ts <url> <output-file>
 *
 * A researcher saves the page text once and a checker saves its own copy, so
 * the six-word copy test in `about-story-check.ts` compares against the page
 * itself and not against a summary of it.
 *
 * Politeness rules, all enforced here:
 *   - robots.txt is read first; if it disallows the path, or cannot be read,
 *     nothing else is fetched.
 *   - a plain user agent, no cookies, one request at a time.
 *   - never more than one request per host every 3 seconds, redirects and
 *     robots.txt requests included, even across two runs of this command.
 *   - at most 3 redirects, none that drop from https to http.
 *   - it stops, with a message and no retry, on HTTP 429 or a challenge page.
 *
 * Exit code: 0 saved, 1 refused or failed, 2 bad usage.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  MIN_HOST_GAP_MS,
  createHostThrottle,
  describeError,
  detectChallenge,
  htmlToText,
  loadRobots,
  verdictFor,
  type FetchLike,
  type HostThrottle,
  type RobotsFile,
} from "./web-politeness-lib";

export const USER_AGENT =
  "BridgeKnowledge-PageText/1.0 (polite single-page text saver)";
export const MAX_REDIRECTS = 3;
export const MAX_BODY_CHARS = 5_000_000;
/** Pages with less visible text than this are almost always script-rendered. */
export const MIN_TEXT_CHARS = 20;

export type StopReason =
  | "bad-url"
  | "robots-disallowed"
  | "robots-unknown"
  | "rate-limited"
  | "challenge"
  | "too-many-redirects"
  | "bad-redirect"
  | "http-error"
  | "not-text"
  | "too-large"
  | "no-text"
  | "network";

export type SaveResult =
  | {
      ok: true;
      finalUrl: string;
      status: number;
      text: string;
      words: number;
      sha256: string;
      fetchedAt: string;
      redirects: number;
    }
  | { ok: false; reason: StopReason; message: string };

export type FetchOptions = {
  fetch: FetchLike;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  /** Defaults to an in-memory throttle on `now` and `sleep`. */
  throttle?: HostThrottle;
  userAgent?: string;
};

const fail = (reason: StopReason, message: string): SaveResult => ({
  ok: false,
  reason,
  message,
});

function parseHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

export async function fetchPageText(
  startUrl: string,
  options: FetchOptions,
): Promise<SaveResult> {
  const userAgent = options.userAgent ?? USER_AGENT;
  const throttle =
    options.throttle ??
    createHostThrottle({ now: options.now, sleep: options.sleep });
  const robotsByOrigin = new Map<string, RobotsFile>();

  /** Every request goes through here: wait for the host's slot, then fetch. */
  const politeFetch: FetchLike = async (url, init) => {
    await throttle.wait(new URL(url).host);
    return options.fetch(url, init);
  };

  let current = parseHttpUrl(startUrl);
  if (!current) {
    return fail("bad-url", `"${startUrl}" is not an http or https URL.`);
  }

  for (let redirects = 0; ; redirects += 1) {
    const url = current.href;

    // robots.txt for this origin, once per run.
    let robots = robotsByOrigin.get(current.origin);
    if (!robots) {
      robots = await loadRobots(current.origin, politeFetch, userAgent);
      robotsByOrigin.set(current.origin, robots);
    }
    const verdict = verdictFor(robots, url);
    if (verdict.state === "disallowed") {
      return fail("robots-disallowed", `Not fetched: ${verdict.note}.`);
    }
    if (verdict.state === "unknown") {
      return fail(
        "robots-unknown",
        `Not fetched: robots.txt could not be checked (${verdict.note}).`,
      );
    }

    let response: Response;
    try {
      response = await politeFetch(url, {
        method: "GET",
        headers: {
          "user-agent": userAgent,
          accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
        },
        redirect: "manual",
        credentials: "omit",
      });
    } catch (error) {
      return fail(
        "network",
        `Could not fetch ${url}: ${describeError(error)}.`,
      );
    }

    if (response.status === 429) {
      const wait = response.headers.get("retry-after");
      return fail(
        "rate-limited",
        `Stopped: ${current.host} answered HTTP 429 (too many requests)${wait ? `, Retry-After ${wait}` : ""}. Do not retry now.`,
      );
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        return fail(
          "http-error",
          `${url} answered HTTP ${response.status} with no Location.`,
        );
      }
      if (redirects >= MAX_REDIRECTS) {
        return fail(
          "too-many-redirects",
          `Stopped: more than ${MAX_REDIRECTS} redirects from ${startUrl}.`,
        );
      }
      let next: URL | null = null;
      try {
        next = parseHttpUrl(new URL(location, current).href);
      } catch {
        next = null;
      }
      if (!next) {
        return fail(
          "bad-redirect",
          `Stopped: ${url} redirects to "${location}", which is not an http or https URL.`,
        );
      }
      if (current.protocol === "https:" && next.protocol === "http:") {
        return fail(
          "bad-redirect",
          `Stopped: ${url} redirects from https to http (${next.href}).`,
        );
      }
      current = next;
      continue;
    }

    const contentType = (
      response.headers.get("content-type") ?? ""
    ).toLowerCase();
    const declared = Number(response.headers.get("content-length") ?? "0");
    if (declared > MAX_BODY_CHARS) {
      return fail(
        "too-large",
        `${url} is ${declared} bytes; the limit is ${MAX_BODY_CHARS}.`,
      );
    }
    let body: string;
    try {
      body = await response.text();
    } catch (error) {
      return fail("network", `Could not read ${url}: ${describeError(error)}.`);
    }
    if (body.length > MAX_BODY_CHARS) {
      return fail(
        "too-large",
        `${url} is larger than ${MAX_BODY_CHARS} characters.`,
      );
    }

    // A challenge can arrive with any status, 200 included.
    const challenge = /html|xml|text\/plain|^$/.test(contentType)
      ? detectChallenge(body)
      : null;
    if (challenge) {
      return fail(
        "challenge",
        `Stopped: ${url} answered HTTP ${response.status} with a ${challenge}. Do not try to get round it.`,
      );
    }
    if (response.status === 401 || response.status === 403) {
      return fail(
        "http-error",
        `${url} answered HTTP ${response.status}: it needs a login or refuses automated readers.`,
      );
    }
    if (!response.ok) {
      return fail("http-error", `${url} answered HTTP ${response.status}.`);
    }

    const isHtml = /html|xml/.test(contentType);
    const isPlain = contentType.includes("text/plain");
    if (!isHtml && !isPlain) {
      return fail(
        "not-text",
        `${url} is ${contentType || "of unknown type"}, not a web page or plain text.`,
      );
    }

    const text = isHtml ? htmlToText(body) : body.replace(/\r\n/g, "\n").trim();
    if (text.length < MIN_TEXT_CHARS) {
      return fail(
        "no-text",
        `${url} has almost no visible text (${text.length} characters); it may need a browser to render.`,
      );
    }
    return {
      ok: true,
      finalUrl: url,
      status: response.status,
      text,
      words: text.split(/\s+/).filter(Boolean).length,
      sha256: createHash("sha256").update(text).digest("hex"),
      fetchedAt: new Date(options.now()).toISOString(),
      redirects,
    };
  }
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

const USAGE =
  "Usage: pnpm exec tsx scripts/save-page-text.ts <url> <output-file>";

export type SaveDeps = FetchOptions & {
  out: (line: string) => void;
  err: (line: string) => void;
};

export async function runSavePageText(
  argv: string[],
  deps: SaveDeps,
): Promise<number> {
  if (argv.length !== 2 || argv.some((a) => a.startsWith("--"))) {
    deps.err(USAGE);
    return 2;
  }
  const [url, target] = argv;
  const result = await fetchPageText(url, deps);
  if (!result.ok) {
    deps.err(`REFUSED [${result.reason}] ${result.message}`);
    return 1;
  }
  const path = resolve(target);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${result.text}\n`, "utf8");
  deps.out(
    `saved ${path} (${result.words} words) sha256=${result.sha256} fetched=${result.fetchedAt} url=${result.finalUrl} redirects=${result.redirects}`,
  );
  return 0;
}

/** Remembers the last request time per host in the temp folder, across runs. */
function fileThrottle(now: () => number, sleep: (ms: number) => Promise<void>) {
  const dir = join(tmpdir(), "bridgeknowledge-page-text-throttle");
  const fileFor = (host: string) =>
    join(dir, `${host.replace(/[^a-z0-9.-]/gi, "_")}.txt`);
  return createHostThrottle({
    now,
    sleep,
    gapMs: MIN_HOST_GAP_MS,
    load: (host) => {
      try {
        const value = Number(readFileSync(fileFor(host), "utf8"));
        return Number.isFinite(value) ? value : null;
      } catch {
        return null;
      }
    },
    save: (host, at) => {
      try {
        mkdirSync(dir, { recursive: true });
        writeFileSync(fileFor(host), String(at), "utf8");
      } catch {
        // The throttle still works inside this run.
      }
    },
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const now = () => Date.now();
  const sleep = (ms: number) =>
    new Promise<void>((done) => setTimeout(done, ms));
  runSavePageText(process.argv.slice(2), {
    fetch: (url, init) => fetch(url, init),
    now,
    sleep,
    throttle: fileThrottle(now, sleep),
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => console.error(line),
  }).then((code) => {
    process.exitCode = code;
  });
}
