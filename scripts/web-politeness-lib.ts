/**
 * Shared helpers for the two agent tools that touch other people's websites:
 * `save-page-text.ts` (A2) and `agent-preflight.ts` (A6).
 *
 * Safety rules enforced here, once, for both tools:
 *   - every request target is checked by `assertPublicTarget` (no private,
 *     loopback or metadata addresses, no userinfo, no odd ports) before it is
 *     sent, for the start URL, every redirect hop and every robots.txt URL;
 *   - the real fetch (`createSafeFetch`) resolves the name itself and refuses
 *     private answers at connect time, so a DNS answer that changes between
 *     the check and the connection cannot reach a private address;
 *   - every request has a 15 second timeout, and every body is read through
 *     `readCapped`, which stops at a byte cap even with no Content-Length;
 *   - robots.txt and HTML are parsed by linear scanners, not backtracking
 *     regular expressions.
 *
 * Everything takes its `fetch`, `lookup`, clock and sleep as arguments, so the
 * unit tests never open a connection.
 */
import * as dns from "node:dns";
import * as http from "node:http";
import * as https from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** The product token a robots.txt group may name us by. */
export const ROBOTS_PRODUCT_TOKEN = "bridgeknowledge";

/** Every name a robots.txt group may use for us (our two user agents and the product). */
export const ROBOTS_PRODUCT_TOKENS: readonly string[] = [
  "bridgeknowledge",
  "bridgeknowledge-pagetext",
  "bridgeknowledge-preflight",
];

/** Minimum gap between two requests to one host, in milliseconds. */
export const MIN_HOST_GAP_MS = 3000;

/** Every request, headers and body together, is cut off after this long. */
export const FETCH_TIMEOUT_MS = 15_000;

export const MAX_ROBOTS_BYTES = 512 * 1024;
export const MAX_RULE_CHARS = 512;
export const MAX_MATCH_CHARS = 1024;
export const MAX_RULES_PER_GROUP = 1000;
/** Character comparisons one robots decision may spend before it gives up. */
export const MATCH_STEP_BUDGET = 200_000;

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

// ---------------------------------------------------------------------------
// Target safety (SSRF)
// ---------------------------------------------------------------------------

export type Resolved = { address: string; family: number };
export type Lookup = (host: string) => Promise<Resolved[]>;

export class UnsafeTargetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeTargetError";
  }
}

/** All addresses a name resolves to (A and AAAA), as the operating system sees them. */
export const systemLookup: Lookup = async (host) => {
  const found = await dns.promises.lookup(host, { all: true, verbatim: true });
  return found.map((f) => ({ address: f.address, family: f.family }));
};

/** An IPv6 address as eight 16-bit groups, or null if it is not valid IPv6. */
export function parseIPv6(input: string): number[] | null {
  let text = input.replace(/^\[|\]$/g, "");
  const zone = text.indexOf("%");
  if (zone >= 0) text = text.slice(0, zone);
  if (isIP(text) !== 6) return null;
  // A dotted IPv4 tail becomes two hex groups.
  const dotted = text.match(/^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(2).map(Number);
    text = `${dotted[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [
    ...head,
    ...Array(halves.length === 2 ? missing : 0).fill("0"),
    ...tail,
  ];
  const numbers = groups.map((g) => Number.parseInt(g, 16));
  return numbers.length === 8 && numbers.every((n) => n >= 0 && n <= 0xffff)
    ? numbers
    : null;
}

function isPrivateIPv4(a: number, b: number, c: number): boolean {
  return (
    a === 0 || // "this" network, 0.0.0.0
    a === 10 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    a === 127 ||
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) || // documentation
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) || // documentation
    (a === 203 && b === 0 && c === 113) || // documentation
    a >= 224 // multicast, reserved, broadcast
  );
}

/** True for any address a polite public crawler must never connect to. */
export function isPrivateAddress(address: string): boolean {
  const kind = isIP(address.replace(/^\[|\]$/g, "").replace(/%.*$/, ""));
  if (kind === 4) {
    const [a, b, c] = address.split(".").map(Number);
    return isPrivateIPv4(a, b, c);
  }
  const g = parseIPv6(address);
  if (!g) return true; // not an address we can read: do not connect
  const v4 = (hi: number, lo: number) =>
    isPrivateIPv4(hi >> 8, hi & 255, lo >> 8);
  const zeros = (n: number) => g.slice(0, n).every((x) => x === 0);
  if (zeros(7) && g[7] <= 1) return true; // :: and ::1
  if (zeros(5) && g[5] === 0xffff) return v4(g[6], g[7]); // IPv4-mapped
  if (zeros(6)) return v4(g[6], g[7]); // IPv4-compatible
  // ::ffff:0:a.b.c.d, IPv4-translated (SIIT)
  if (zeros(4) && g[4] === 0xffff && g[5] === 0) return v4(g[6], g[7]);
  if (g[0] === 0x64 && g[1] === 0xff9b && g[2] === 1) return true; // 64:ff9b:1::/48
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentation
  if ((g[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return v4(g[6], g[7]); // NAT64 well-known prefix
  }
  if (g[0] === 0x2002) return v4(g[1], g[2]); // 6to4 embeds an IPv4 address
  if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  return false;
}

export type TargetOptions = {
  lookup?: Lookup;
  /** Ports allowed besides the scheme default. Empty by default. */
  allowPorts?: readonly number[];
};

/**
 * Throws `UnsafeTargetError` unless `raw` is an http(s) URL with no userinfo,
 * a standard port (or an explicitly allowed one), and a host whose every
 * address is public. IP-literal hosts are checked directly; names are
 * resolved and rejected if ANY answer is private.
 */
export async function assertPublicTarget(
  raw: string,
  options: TargetOptions = {},
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeTargetError(`"${raw.slice(0, 80)}" is not a valid URL`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnsafeTargetError(`${url.protocol} URLs are not allowed`);
  }
  if (url.username !== "" || url.password !== "") {
    throw new UnsafeTargetError(
      "URLs with a user name or password are not allowed",
    );
  }
  if (
    url.port !== "" &&
    !(options.allowPorts ?? []).includes(Number(url.port))
  ) {
    throw new UnsafeTargetError(`port ${url.port} is not allowed`);
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host === "" || host === "localhost" || host.endsWith(".localhost")) {
    throw new UnsafeTargetError(`${host || "empty host"} is a local name`);
  }
  const literal = host.replace(/^\[|\]$/g, "");
  if (isIP(literal) !== 0) {
    if (isPrivateAddress(literal)) {
      throw new UnsafeTargetError(
        `${literal} is a private or reserved address`,
      );
    }
    return url;
  }
  let answers: Resolved[];
  try {
    answers = await (options.lookup ?? systemLookup)(host);
  } catch (error) {
    throw new UnsafeTargetError(
      `${host} could not be resolved (${describeError(error)})`,
    );
  }
  if (answers.length === 0) {
    throw new UnsafeTargetError(`${host} did not resolve to any address`);
  }
  const bad = answers.find((a) => isPrivateAddress(a.address));
  if (bad) {
    throw new UnsafeTargetError(
      `${host} resolves to ${bad.address}, a private or reserved address`,
    );
  }
  return url;
}

/**
 * The real fetch for the tools. It speaks http/https itself, with its own
 * explicit agents (so no proxy setting in the environment, such as
 * NODE_USE_ENV_PROXY, can route it round the guard), and resolves names
 * itself at connect time: every answer is checked and a private one refuses
 * the connection. An IP-literal host is checked before connecting. It never
 * follows redirects (the callers do, hop by hop), sends no cookies and
 * ignores Set-Cookie.
 */
export function createSafeFetch(lookup: Lookup = systemLookup): FetchLike {
  return createGuardedFetch(lookup, isPrivateAddress);
}

const httpAgent = new http.Agent({ keepAlive: false });
const httpsAgent = new https.Agent({ keepAlive: false });

/**
 * The connect step behind `createSafeFetch`, with the address check as a
 * parameter so a test can reach a loopback server. It is exported only for
 * tests: nothing on the command line or in the environment can select a
 * different check, and the tools call `createSafeFetch`.
 */
export function createGuardedFetch(
  lookup: Lookup,
  isBlocked: (address: string) => boolean,
): FetchLike {
  const safeLookup = (
    hostname: string,
    options: { all?: boolean; family?: number },
    callback: (...args: unknown[]) => void,
  ) => {
    lookup(hostname).then(
      (answers) => {
        const bad = answers.find((a) => isBlocked(a.address));
        if (bad || answers.length === 0) {
          callback(
            new UnsafeTargetError(
              bad
                ? `${hostname} resolves to ${bad.address}, a private or reserved address`
                : `${hostname} did not resolve to any address`,
            ),
          );
          return;
        }
        if (options.all) callback(null, answers);
        else callback(null, answers[0].address, answers[0].family);
      },
      (error) => callback(error),
    );
  };

  return (input, init) =>
    new Promise<Response>((resolve, reject) => {
      const url = new URL(input);
      const literal = url.hostname.replace(/^\[|\]$/g, "");
      if (isIP(literal) !== 0 && isBlocked(literal)) {
        reject(
          new UnsafeTargetError(`${literal} is a private or reserved address`),
        );
        return;
      }
      const secure = url.protocol === "https:";
      const transport = secure ? https : http;
      const headers: Record<string, string> = { "accept-encoding": "identity" };
      new Headers(init?.headers).forEach((value, key) => {
        if (key.toLowerCase() !== "cookie") headers[key] = value;
      });
      const request = transport.request(
        url,
        {
          method: init?.method ?? "GET",
          headers,
          agent: secure ? httpsAgent : httpAgent,
          lookup: safeLookup as never,
          signal: init?.signal ?? undefined,
        },
        (res) => {
          const out = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (key === "set-cookie" || value === undefined) continue;
            try {
              out.set(key, Array.isArray(value) ? value.join(", ") : value);
            } catch {
              // A header the Headers class refuses is not one we need.
            }
          }
          const status = res.statusCode ?? 0;
          const empty = status === 204 || status === 205 || status === 304;
          resolve(
            new Response(
              empty ? null : (Readable.toWeb(res) as unknown as BodyInit),
              { status, headers: out },
            ),
          );
        },
      );
      request.on("error", reject);
      request.end();
    });
}

// ---------------------------------------------------------------------------
// Polite fetching: guard, throttle, timeout
// ---------------------------------------------------------------------------

export type HostThrottle = {
  /** Resolves when it is polite to send the next request to `host`. */
  wait: (host: string) => Promise<void>;
};

/**
 * An in-memory throttle. `now` and `sleep` are injected so a test can run it
 * on a fake clock. A remembered time in the future (a bad clock, a tampered
 * file) is ignored, and the wait never exceeds one gap.
 */
export function createHostThrottle(options: {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  gapMs?: number;
  /** Optional persistence, so two CLI runs seconds apart still honour the gap. */
  load?: (host: string) => number | null;
  save?: (host: string, at: number) => void;
}): HostThrottle {
  const gap = options.gapMs ?? MIN_HOST_GAP_MS;
  const last = new Map<string, number>();
  return {
    wait: async (host) => {
      let previous = last.get(host) ?? options.load?.(host) ?? null;
      if (previous !== null && previous > options.now()) previous = null;
      if (previous !== null) {
        const remaining = Math.min(gap, previous + gap - options.now());
        if (remaining > 0) await options.sleep(remaining);
      }
      const at = options.now();
      last.set(host, at);
      options.save?.(host, at);
    },
  };
}

/**
 * Last-request times kept in a private folder (mode 0700, under the user's
 * own cache directory), so a second command a moment later still waits.
 * Symlinks are refused. Limit: two commands started at the same instant can
 * both read the old time and both go; run one fetch per host at a time.
 */
export function fileThrottleStore(dir: string) {
  const fileFor = (host: string) =>
    join(
      dir,
      `${host
        .toLowerCase()
        .replace(/[^a-z0-9.-]/g, "_")
        .slice(0, 100)}.txt`,
    );
  const isSymlink = (path: string) => {
    try {
      return lstatSync(path).isSymbolicLink();
    } catch {
      return false;
    }
  };
  return {
    load: (host: string): number | null => {
      try {
        const file = fileFor(host);
        if (isSymlink(dir) || isSymlink(file)) return null;
        const value = Number(readFileSync(file, "utf8"));
        return Number.isFinite(value) ? value : null;
      } catch {
        return null;
      }
    },
    save: (host: string, at: number): void => {
      try {
        if (isSymlink(dir)) return;
        mkdirSync(dir, { recursive: true, mode: 0o700 });
        chmodSync(dir, 0o700);
        const file = fileFor(host);
        if (isSymlink(file)) return;
        writeFileSync(file, String(at), { encoding: "utf8", mode: 0o600 });
      } catch {
        // The throttle still works inside this run.
      }
    },
  };
}

/** The folder both tools keep per-host request times in. */
export function defaultThrottleDir(): string {
  return join(homedir(), ".cache", "bridgeknowledge-page-text-throttle");
}

/**
 * The throttle both command-line tools use, so a pre-flight and a page save
 * a moment apart still keep the 3-second gap on one host.
 */
export function createPersistentThrottle(
  now: () => number,
  sleep: (ms: number) => Promise<void>,
  dir: string = defaultThrottleDir(),
): HostThrottle {
  const store = fileThrottleStore(dir);
  return createHostThrottle({ now, sleep, load: store.load, save: store.save });
}

const signals = new WeakMap<Response, AbortSignal>();

export type PoliteOptions = {
  fetch: FetchLike;
  throttle: HostThrottle;
  lookup?: Lookup;
  allowPorts?: readonly number[];
  timeoutMs?: number;
};

/**
 * Wrap a fetch so that every request is target-checked, throttled per host and
 * given a timeout. Throws `UnsafeTargetError` before anything is sent.
 */
export function politeFetcher(options: PoliteOptions): FetchLike {
  return async (url, init) => {
    const target = await assertPublicTarget(url, options);
    await options.throttle.wait(target.host);
    const signal = AbortSignal.timeout(options.timeoutMs ?? FETCH_TIMEOUT_MS);
    const response = await options.fetch(url, { ...init, signal });
    signals.set(response, signal);
    return response;
  };
}

/**
 * Read at most `maxBytes` of a response body. Works when Content-Length is
 * missing or chunked: it counts bytes as they arrive and cancels the stream at
 * the cap. If the request's timeout fires while the body is stalled, it throws.
 */
export async function readCapped(
  response: Response,
  maxBytes: number,
): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) return { text: "", truncated: false };
  const reader = response.body.getReader();
  const signal = signals.get(response);
  let stop: (() => void) | null = null;
  const aborted = signal
    ? new Promise<never>((_, reject) => {
        stop = () => reject(signal.reason ?? new Error("aborted"));
        if (signal.aborted) stop();
        else signal.addEventListener("abort", stop, { once: true });
      })
    : null;
  aborted?.catch(() => {});

  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  try {
    for (;;) {
      const next = await (aborted
        ? Promise.race([reader.read(), aborted])
        : reader.read());
      if (next.done) break;
      chunks.push(next.value);
      total += next.value.byteLength;
      if (total > maxBytes) {
        truncated = true;
        break;
      }
    }
  } finally {
    if (stop) signal?.removeEventListener("abort", stop);
    reader.cancel().catch(() => {});
  }
  const bytes = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    if (offset >= bytes.length) break;
    const part = chunk.subarray(0, bytes.length - offset);
    bytes.set(part, offset);
    offset += part.length;
  }
  return { text: new TextDecoder().decode(bytes), truncated };
}

// ---------------------------------------------------------------------------
// robots.txt
// ---------------------------------------------------------------------------

type RobotsRule = { allow: boolean; pattern: string };

export type RobotsDecision =
  | { state: "allowed" | "disallowed"; rule: string | null }
  | { state: "unknown"; rule: null; note: string };

export type Robots = {
  /** The decision for a path (with query string); `unknown` fails closed. */
  decide: (pathAndQuery: string) => RobotsDecision;
  /** True only when `decide` says allowed: unknown counts as not allowed. */
  allows: (pathAndQuery: string) => boolean;
  /** The rule that decided, for messages. */
  decidedBy: (pathAndQuery: string) => string | null;
};

export class RobotsBudgetError extends Error {
  constructor() {
    super("robots.txt is too complex to check safely");
    this.name = "RobotsBudgetError";
  }
}

const UNRESERVED = /[A-Za-z0-9\-._~]/;

/** Decode %XX escapes of unreserved characters and upper-case the rest. */
export function normalisePercent(text: string): string {
  return text.replace(/%([0-9a-fA-F]{2})/g, (match, hex: string) => {
    const ch = String.fromCharCode(Number.parseInt(hex, 16));
    return UNRESERVED.test(ch) ? ch : `%${hex.toUpperCase()}`;
  });
}

/** Non-ASCII characters as UTF-8 percent escapes (a lone surrogate becomes U+FFFD). */
export function encodeNonAscii(text: string): string {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number;
    if (cp < 0x80) out += ch;
    else if (cp >= 0xd800 && cp <= 0xdfff) out += "%EF%BF%BD";
    else out += encodeURIComponent(ch);
  }
  return out;
}

/** The form in which rules and paths are compared. */
const canonical = (text: string) => normalisePercent(encodeNonAscii(text));

/**
 * Whether `text` starts with `pattern`, where `*` matches any run of
 * characters and a trailing `$` means "ends here". It backtracks only to the
 * most recent `*`, and every loop step is charged to `budget` (when given):
 * past the budget it throws `RobotsBudgetError`, so one hostile robots.txt
 * cannot hold the process.
 */
export function globMatch(
  pattern: string,
  text: string,
  budget?: { left: number },
): boolean {
  const anchored = pattern.endsWith("$");
  const pat = anchored ? pattern.slice(0, -1) : pattern;
  let p = 0;
  let t = 0;
  let star = -1;
  let mark = 0;
  for (;;) {
    if (budget && (budget.left -= 1) < 0) throw new RobotsBudgetError();
    if (p === pat.length) {
      if (!anchored || t === text.length) return true;
      if (star < 0) return false;
      p = star + 1;
      mark += 1;
      t = mark;
      if (t > text.length) return false;
      continue;
    }
    if (pat[p] === "*") {
      star = p;
      p += 1;
      mark = t;
      continue;
    }
    if (t < text.length && pat[p] === text[t]) {
      p += 1;
      t += 1;
      continue;
    }
    if (star >= 0 && mark < text.length) {
      p = star + 1;
      mark += 1;
      t = mark;
      continue;
    }
    return false;
  }
}

/**
 * Parse a robots.txt body. A group that names one of our tokens exactly wins
 * over the `*` group; within a group the longest matching pattern wins and
 * Allow beats Disallow on a tie (the usual crawler reading of RFC 9309).
 * Empty User-agent values are skipped. A group with a rule longer than 512
 * characters, or more than 1000 rules, is not trusted: every decision under
 * it is `unknown`, as is a path longer than 1024 characters or a match that
 * overruns the step budget.
 */
export function parseRobots(
  body: string,
  productTokens: readonly string[] = ROBOTS_PRODUCT_TOKENS,
): Robots {
  type Group = {
    agents: string[];
    rules: RobotsRule[];
    /** Why a rule was left out, kept per kind: a dropped Allow only matters if a Disallow exists. */
    dropped: { allow: string | null; disallow: string | null };
  };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;

  for (const rawLine of body.split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === "user-agent") {
      if (value === "") continue;
      if (!current || !lastWasAgent) {
        current = {
          agents: [],
          rules: [],
          dropped: { allow: null, disallow: null },
        };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (field === "allow" || field === "disallow") {
      lastWasAgent = false;
      if (!current) continue;
      // An empty Disallow means "nothing is disallowed"; it adds no rule.
      if (value === "") continue;
      const kind = field === "allow" ? "allow" : "disallow";
      if (value.length > MAX_RULE_CHARS) {
        current.dropped[kind] =
          `a robots.txt rule is longer than ${MAX_RULE_CHARS} characters`;
      } else if (current.rules.length >= MAX_RULES_PER_GROUP) {
        current.dropped[kind] =
          `a robots.txt group has more than ${MAX_RULES_PER_GROUP} rules`;
      } else {
        current.rules.push({
          allow: kind === "allow",
          pattern: canonical(value),
        });
      }
    } else {
      lastWasAgent = false;
    }
  }

  const tokens = productTokens.map((t) => t.toLowerCase());
  const named = groups.filter((g) => g.agents.some((a) => tokens.includes(a)));
  const star = groups.filter((g) => g.agents.includes("*"));
  const used = named.length > 0 ? named : star;
  const rules = used.flatMap((g) => g.rules);
  // Only Disallow rules can block. A dropped Disallow always makes the group
  // untrustworthy; a dropped Allow only matters when some Disallow exists.
  const hasDisallow = rules.some((r) => !r.allow);
  const incomplete =
    used.find((g) => g.dropped.disallow)?.dropped.disallow ??
    (hasDisallow ? used.find((g) => g.dropped.allow)?.dropped.allow : null) ??
    null;
  const blockers = rules.filter((r) => !r.allow);

  const decide = (pathAndQuery: string): RobotsDecision => {
    // No Disallow rule at all (an empty robots.txt, or only Allow rules):
    // nothing can block, whatever the path.
    if (blockers.length === 0 && !incomplete) {
      return { state: "allowed", rule: null };
    }
    if (incomplete) return { state: "unknown", rule: null, note: incomplete };
    const subject = canonical(pathAndQuery);
    if (subject.length > MAX_MATCH_CHARS) {
      return {
        state: "unknown",
        rule: null,
        note: `the path is longer than ${MAX_MATCH_CHARS} characters`,
      };
    }
    const budget = { left: MATCH_STEP_BUDGET };
    let best: RobotsRule | null = null;
    try {
      for (const rule of rules) {
        if (!globMatch(rule.pattern, subject, budget)) continue;
        if (
          !best ||
          rule.pattern.length > best.pattern.length ||
          (rule.pattern.length === best.pattern.length && rule.allow)
        ) {
          best = rule;
        }
      }
    } catch (error) {
      if (error instanceof RobotsBudgetError) {
        return { state: "unknown", rule: null, note: error.message };
      }
      throw error;
    }
    if (!best) return { state: "allowed", rule: null };
    return {
      state: best.allow ? "allowed" : "disallowed",
      rule: `${best.allow ? "Allow" : "Disallow"}: ${best.pattern}`,
    };
  };

  return {
    decide,
    allows: (p) => decide(p).state === "allowed",
    decidedBy: (p) => decide(p).rule,
  };
}

export type RobotsVerdict =
  | { state: "allowed"; note: string }
  | { state: "disallowed"; note: string }
  | { state: "unknown"; note: string };

export type RobotsFile =
  | { state: "none"; note: string }
  | { state: "rules"; robots: Robots }
  | { state: "unknown"; note: string };

/**
 * Fetch `<origin>/robots.txt`. 404 and 410 mean "no rules". Any other failure
 * is `unknown`: the caller decides whether that stops it. An unsafe target is
 * not "unknown": `UnsafeTargetError` is rethrown. At most 512 KB is read.
 */
export async function loadRobots(
  origin: string,
  fetcher: FetchLike,
  userAgent: string,
): Promise<RobotsFile> {
  const robotsUrl = `${origin}/robots.txt`;
  let response: Response;
  try {
    // Redirects are followed by hand (3 at most) so each hop goes through the
    // caller's guarded fetcher.
    let target = robotsUrl;
    for (let hop = 0; ; hop += 1) {
      response = await fetcher(target, {
        headers: { "user-agent": userAgent, accept: "text/plain" },
        redirect: "manual",
        credentials: "omit",
      });
      const location = response.headers.get("location");
      if (response.status < 300 || response.status >= 400 || !location) break;
      if (hop >= 3) {
        return {
          state: "unknown",
          note: "robots.txt redirected more than 3 times",
        };
      }
      target = new URL(location, target).href;
    }
  } catch (error) {
    if (error instanceof UnsafeTargetError) throw error;
    return {
      state: "unknown",
      note: `could not fetch ${robotsUrl}: ${describeError(error)}`,
    };
  }
  if (response.status === 404 || response.status === 410) {
    return { state: "none", note: "no robots.txt (HTTP 404)" };
  }
  if (!response.ok) {
    return {
      state: "unknown",
      note: `robots.txt answered HTTP ${response.status}`,
    };
  }
  try {
    const { text } = await readCapped(response, MAX_ROBOTS_BYTES);
    return { state: "rules", robots: parseRobots(text) };
  } catch (error) {
    return {
      state: "unknown",
      note: `could not read ${robotsUrl}: ${describeError(error)}`,
    };
  }
}

/** Whether `url` may be fetched under an already loaded robots.txt. */
export function verdictFor(file: RobotsFile, url: string): RobotsVerdict {
  if (file.state === "none") return { state: "allowed", note: file.note };
  if (file.state === "unknown") return { state: "unknown", note: file.note };
  const target = new URL(url);
  const decision = file.robots.decide(`${target.pathname}${target.search}`);
  if (decision.state === "allowed") {
    return { state: "allowed", note: "robots.txt allows this path" };
  }
  if (decision.state === "unknown") {
    return {
      state: "unknown",
      note: `robots.txt could not be applied safely (${decision.note})`,
    };
  }
  return {
    state: "disallowed",
    note: `robots.txt disallows this path (${decision.rule})`,
  };
}

/** `loadRobots` then `verdictFor`, for callers that check one URL. */
export async function robotsVerdict(
  url: string,
  fetcher: FetchLike,
  userAgent: string,
): Promise<RobotsVerdict> {
  const file = await loadRobots(new URL(url).origin, fetcher, userAgent);
  return verdictFor(file, url);
}

// ---------------------------------------------------------------------------
// HTML to text, challenge and login detection
// ---------------------------------------------------------------------------

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  hellip: "\u2026",
  pound: "\u00A3",
  euro: "\u20AC",
  copy: "\u00A9",
  reg: "\u00AE",
  eacute: "\u00E9",
  egrave: "\u00E8",
  agrave: "\u00E0",
  ccedil: "\u00E7",
  ntilde: "\u00F1",
  ouml: "\u00F6",
  uuml: "\u00FC",
  auml: "\u00E4",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{1,32});/gi,
    (match, body: string) => {
      if (body[0] === "#") {
        const code =
          body[1] === "x" || body[1] === "X"
            ? Number.parseInt(body.slice(2), 16)
            : Number.parseInt(body.slice(1), 10);
        // NUL, lone surrogates and out-of-range values are dropped.
        if (
          !Number.isFinite(code) ||
          code === 0 ||
          (code >= 0xd800 && code <= 0xdfff) ||
          code > 0x10ffff
        ) {
          return "";
        }
        return String.fromCodePoint(code);
      }
      return NAMED_ENTITIES[body.toLowerCase()] ?? match;
    },
  );
}

const BLOCK_TAGS = new Set(
  "address article aside blockquote br dd details div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section summary table tbody td tfoot th thead tr ul".split(
    " ",
  ),
);
const SKIPPED_ELEMENTS = new Set([
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "head",
]);

/**
 * Index of the ">" that ends the tag starting before `from`, skipping a
 * quoted attribute value (`title="x>y"`), or -1 if there is none.
 */
function findTagEnd(html: string, from: number): number {
  let i = from;
  while (i < html.length) {
    const ch = html[i];
    if (ch === ">") return i;
    if (ch === '"' || ch === "'") {
      let k = i - 1;
      while (k >= from && /\s/.test(html[k])) k -= 1;
      if (html[k] === "=") {
        const close = html.indexOf(ch, i + 1);
        if (close < 0) return -1;
        i = close + 1;
        continue;
      }
    }
    i += 1;
  }
  return -1;
}

/**
 * Visible text of an HTML page: scripts, styles, comments, templates and
 * inline SVG go; block-level tags become line breaks; entities are decoded;
 * runs of spaces collapse. One left-to-right scan, so cost is linear. An
 * unterminated comment, tag, script or style hides the rest of the page (as a
 * browser would); a <head> with no </head> hides nothing. Not a browser: text
 * hidden by CSS stays.
 */
export function htmlToText(html: string): string {
  const lower = html.toLowerCase();
  const missingClose = new Set<string>();
  let out = "";
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, lt);
    if (lower.startsWith("<!--", lt)) {
      let end: number;
      if (html.startsWith(">", lt + 4))
        end = lt + 5; // "<!-->" is an empty comment
      else if (html.startsWith("->", lt + 4))
        end = lt + 6; // so is "<!--->"
      else {
        const close = html.indexOf("-->", lt + 4);
        if (close < 0) break;
        end = close + 3;
      }
      out += " ";
      i = end;
      continue;
    }
    const next = html[lt + 1] ?? "";
    const closing = next === "/";
    const nameStart = lt + (closing ? 2 : 1);
    const nameMatch = /^[a-z][a-z0-9-]*/.exec(
      lower.slice(nameStart, nameStart + 40),
    );
    if (!nameMatch && next !== "!" && next !== "?") {
      out += "<"; // a lone "<" in text, such as "a < b"
      i = lt + 1;
      continue;
    }
    const gt = findTagEnd(html, lt + 1);
    if (gt < 0) break;
    const name = nameMatch ? nameMatch[0] : "";
    if (!closing && SKIPPED_ELEMENTS.has(name)) {
      // A closing tag that is missing once is missing for the rest of the
      // page, so it is searched for once per tag name, never once per tag.
      let close = -1;
      if (!missingClose.has(name)) {
        close = lower.indexOf(`</${name}`, gt + 1);
        if (close < 0) missingClose.add(name);
      }
      if (close < 0) {
        if (name === "head") {
          // No </head>: browsers close it implicitly, so the page is not hidden.
          out += " ";
          i = gt + 1;
          continue;
        }
        break;
      }
      const closeEnd = html.indexOf(">", close);
      if (closeEnd < 0) break;
      out += " ";
      i = closeEnd + 1;
      continue;
    }
    out += BLOCK_TAGS.has(name) ? "\n" : " ";
    i = gt + 1;
  }
  return decodeEntities(out)
    .replace(/\u0000/g, "")
    .replace(/[\t\f\v\u00A0\u200B ]+/g, " ")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .join("\n")
    .trim();
}

/**
 * `weak`: only counts when the page has under 3,000 characters of text.
 * `short`: only counts on a thin page (under 300 characters, no <main> or
 * <article>), because a real page can say "access denied" or "protected by".
 */
type Marker = {
  pattern: RegExp;
  label: string;
  weak?: boolean;
  short?: boolean;
};

const CHALLENGE_MARKERS: Marker[] = [
  { pattern: /<title>\s*just a moment/i, label: "Cloudflare challenge" },
  {
    pattern: /cf-browser-verification|cf-chl-/i,
    label: "Cloudflare challenge",
  },
  {
    pattern: /enable javascript and cookies to continue/i,
    label: "Cloudflare challenge",
  },
  {
    pattern: /attention required!? \|? ?cloudflare/i,
    label: "Cloudflare block page",
  },
  {
    pattern: /checking your browser before accessing/i,
    label: "browser check page",
  },
  {
    pattern: /vercel security checkpoint/i,
    label: "Vercel security checkpoint",
  },
  {
    pattern: /protected by vercel|vercel authentication/i,
    label: "Vercel protection page",
    short: true,
  },
  {
    pattern: /px-captcha|_incapsula_|incapsula incident/i,
    label: "bot-protection page",
  },
  { pattern: /Reference #18\.[0-9a-f]/i, label: "Akamai block page" },
  {
    pattern: /captcha-delivery\.com|datadome/i,
    label: "DataDome page",
    weak: true,
  },
  {
    pattern: /g-recaptcha|h-captcha|cf-turnstile/i,
    label: "captcha",
    weak: true,
  },
  {
    pattern: /please verify you are (a )?human|are you a robot/i,
    label: "human check",
    weak: true,
  },
  {
    pattern: /<title>\s*access denied/i,
    label: "access denied page",
    short: true,
  },
];

/**
 * A short label when a response looks like a challenge or protection page, or
 * null. Weak markers (a captcha widget, a script a CDN adds to every page)
 * only count when the visible text is short, so a long real page is not
 * mistaken for a challenge.
 */
export function detectChallenge(html: string): string | null {
  const textLength = htmlToText(html).length;
  const thin = textLength < 300 && !/<(main|article)\b/i.test(html);
  for (const { pattern, label, weak, short } of CHALLENGE_MARKERS) {
    if (!pattern.test(html)) continue;
    if (weak && textLength > 3000) continue;
    if (short && !thin) continue;
    return label;
  }
  return null;
}

const LOGIN_SEGMENTS = new Set([
  "login",
  "log-in",
  "signin",
  "sign-in",
  "sso",
  "sso-api", // Vercel's protected-preview redirect
  "oauth",
  "oauth2",
  "authenticate",
  "authorize",
  "auth",
  "saml",
  "adfs",
  "wp-login",
]);
const LOGIN_HOST_LABELS = new Set(["login", "signin", "sso", "auth", "oauth"]);

/**
 * A Location that points at a sign-in step: a whole path segment such as
 * /login or /sso-api, or a host such as login.example.com. Ordinary paths
 * like /session-info or /accounts/ are not flagged.
 */
export function looksLikeLoginUrl(location: string): boolean {
  let url: URL;
  try {
    url = new URL(location, "https://relative.invalid/");
  } catch {
    return false;
  }
  const labels = url.hostname.toLowerCase().split(".");
  if (labels.length > 2 && LOGIN_HOST_LABELS.has(labels[0])) return true;
  return url.pathname
    .toLowerCase()
    .split("/")
    .map((segment) =>
      // sign_in, signin.aspx, wp-login.php: same step, other spellings.
      segment.replace(/\.(php|aspx?|jsp|html?)$/, "").replace(/_/g, "-"),
    )
    .some((segment) => LOGIN_SEGMENTS.has(segment));
}

export function describeError(error: unknown): string {
  if (error instanceof Error) {
    const cause = (error as { cause?: unknown }).cause;
    return cause instanceof Error
      ? `${error.message} (${cause.message})`
      : error.message;
  }
  return String(error);
}

/** Remote text made safe to print: control and bidi characters become "?". */
export function printable(text: string, max = 200): string {
  return text
    .replace(
      /[\u0000-\u001F\u007F-\u009F\u061C\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g,
      "?",
    )
    .slice(0, max);
}
