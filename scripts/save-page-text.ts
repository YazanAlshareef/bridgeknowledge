/**
 * Save the visible text of one web page to a file (agent workflow audit, A2).
 *
 *   pnpm exec tsx scripts/save-page-text.ts <url> <output-file>
 *                 [--overwrite]
 *
 * A researcher saves the page text once and a checker saves its own copy, so
 * the six-word copy test in `about-story-check.ts` compares against the page
 * itself and not against a summary of it.
 *
 * Safety and politeness, all enforced in code (see web-politeness-lib.ts):
 *   - the URL, every redirect hop and every robots.txt URL must be a public
 *     http(s) address: no private, loopback or metadata ranges, no user name
 *     or password in the URL, no unusual port; the connection itself refuses
 *     a private DNS answer;
 *   - robots.txt is read first; if it disallows the path, or cannot be read,
 *     nothing else is fetched;
 *   - a plain user agent, no cookies, one request at a time, 15 s timeout,
 *     at most 1 MB of page read;
 *   - never more than one request per host every 3 seconds, redirects and
 *     robots.txt included, also across two runs (last times are kept in
 *     ~/.cache, mode 0700; two runs started at the same instant can both go,
 *     so run one fetch per host at a time);
 *   - at most 3 redirects, none that drop from https to http;
 *   - it stops, with a message and no retry, on HTTP 429 or a challenge page.
 *
 * The output file must lie inside one of the fixed folders /tmp, /var/tmp
 * (on macOS also /var/folders and the /private/... forms) or ./tmp under the
 * current folder, at least three path segments deep. These paths are written
 * into the code: $TMPDIR is not read, there is no option, and no environment
 * variable widens them ($AGENT_SCRATCH_BASE is trusted by agent-scratch.sh
 * only and is ignored here). A root that is a symlink leading anywhere else
 * (./tmp pointing at /usr/lib) is refused, and "/" or the home folder can
 * never be a root. No ".." segments, no symlinks in the file path, and an
 * existing file is never replaced unless --overwrite is given.
 *
 * Exit code: 0 saved, 1 refused or failed, 2 bad usage.
 */
import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  realpathSync,
  writeSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import {
  UnsafeTargetError,
  assertPublicTarget,
  createHostThrottle,
  createPersistentThrottle,
  createSafeFetch,
  describeError,
  detectChallenge,
  htmlToText,
  loadRobots,
  politeFetcher,
  readCapped,
  verdictFor,
  type FetchLike,
  type HostThrottle,
  type Lookup,
  type RobotsFile,
} from "./web-politeness-lib";

export const USER_AGENT =
  "BridgeKnowledge-PageText/1.0 (polite single-page text saver)";
export const MAX_REDIRECTS = 3;
export const MAX_BODY_BYTES = 1_000_000;
/** Pages with less visible text than this are almost always script-rendered. */
export const MIN_TEXT_CHARS = 20;

export type StopReason =
  | "bad-url"
  | "unsafe-target"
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
  /** Defaults to the operating system's resolver. */
  lookup?: Lookup;
  timeoutMs?: number;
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
  const polite = politeFetcher({
    fetch: options.fetch,
    throttle:
      options.throttle ??
      createHostThrottle({ now: options.now, sleep: options.sleep }),
    lookup: options.lookup,
    timeoutMs: options.timeoutMs,
  });
  try {
    return await fetchFollowing(startUrl, polite, options, userAgent);
  } catch (error) {
    if (error instanceof UnsafeTargetError) {
      return fail("unsafe-target", `Refused: ${error.message}.`);
    }
    return fail("network", `Failed: ${describeError(error)}.`);
  }
}

async function fetchFollowing(
  startUrl: string,
  polite: FetchLike,
  options: FetchOptions,
  userAgent: string,
): Promise<SaveResult> {
  const robotsByOrigin = new Map<string, RobotsFile>();
  let current = parseHttpUrl(startUrl);
  if (!current) {
    return fail(
      "bad-url",
      `"${startUrl.slice(0, 80)}" is not an http or https URL.`,
    );
  }

  for (let redirects = 0; ; redirects += 1) {
    const url = current.href;
    // Checked here as well as in `polite`, so nothing (not even robots.txt)
    // is requested for a URL that fails, userinfo included.
    await assertPublicTarget(url, { lookup: options.lookup });

    // robots.txt for this origin, once per run.
    let robots = robotsByOrigin.get(current.origin);
    if (!robots) {
      robots = await loadRobots(current.origin, polite, userAgent);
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
      response = await polite(url, {
        method: "GET",
        headers: {
          "user-agent": userAgent,
          accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
        },
        redirect: "manual",
        credentials: "omit",
      });
    } catch (error) {
      if (error instanceof UnsafeTargetError) throw error;
      return fail(
        "network",
        `Could not fetch ${url}: ${describeError(error)}.`,
      );
    }

    if (response.status === 429) {
      const wait = response.headers.get("retry-after");
      return fail(
        "rate-limited",
        `Stopped: ${current.host} answered HTTP 429 (too many requests)${wait ? `, Retry-After ${wait.slice(0, 40)}` : ""}. Do not retry now.`,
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
          `Stopped: ${url} redirects to a URL that is not http or https.`,
        );
      }
      if (current.protocol === "https:" && next.protocol === "http:") {
        return fail(
          "bad-redirect",
          `Stopped: ${url} redirects from https to http (${next.href}).`,
        );
      }
      current = next; // checked again by `polite` before anything is sent
      continue;
    }

    const contentType = (
      response.headers.get("content-type") ?? ""
    ).toLowerCase();
    let body: string;
    try {
      const read = await readCapped(response, MAX_BODY_BYTES);
      if (read.truncated) {
        return fail(
          "too-large",
          `${url} is larger than ${MAX_BODY_BYTES} bytes; not saved.`,
        );
      }
      body = read.text;
    } catch (error) {
      return fail("network", `Could not read ${url}: ${describeError(error)}.`);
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
        `${url} is ${contentType.slice(0, 60) || "of unknown type"}, not a web page or plain text.`,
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
// Where the file may be written
// ---------------------------------------------------------------------------

const within = (root: string, path: string) => {
  const rel = relative(root, path);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
};

export type PathContext = { cwd: string; home: string };

const defaultContext = (): PathContext => ({
  cwd: process.cwd(),
  home: homedir(),
});

const realOrResolved = (path: string) => {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
};

/**
 * The only places an output file may go: these fixed paths (never read from
 * $TMPDIR or any other variable) and ./tmp under the current folder.
 */
const FIXED_ROOTS = [
  "/tmp",
  "/var/tmp",
  "/var/folders",
  "/private/tmp",
  "/private/var/tmp",
  "/private/var/folders",
];

/** True when `cwd` is inside a git checkout (a `.git` folder or file at or above it). */
function inGitRepo(cwd: string): boolean {
  for (let dir = realOrResolved(cwd); ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) return true;
    if (dirname(dir) === dir) return false;
  }
}

/**
 * The folders an output file may go under, in the form the user sees them.
 * ./tmp counts only inside the repository: otherwise the current folder alone
 * (say /var/www/html) would pick a writable root.
 */
export function defaultOutputRoots(
  ctx: PathContext = defaultContext(),
): string[] {
  return inGitRepo(ctx.cwd)
    ? [...FIXED_ROOTS, join(ctx.cwd, "tmp")]
    : [...FIXED_ROOTS];
}

const underOrEqual = (base: string, path: string) =>
  path === base || path.startsWith(base.endsWith(sep) ? base : base + sep);

/**
 * A root is safe only if, written as given, it is one of the fixed roots (or
 * ./tmp), or inside one, AND it really is there: a symlink that leads out
 * (./tmp pointing at /usr/lib, say) is refused because its real path is not
 * under a fixed root. "/", the home folder and any folder containing it are
 * never safe.
 */
export function isSafeRoot(
  root: string,
  ctx: PathContext = defaultContext(),
): boolean {
  const written = resolve(root);
  const real = realOrResolved(written);
  const home = realOrResolved(ctx.home);
  for (const candidate of [written, real]) {
    if (
      candidate === sep ||
      candidate === home ||
      underOrEqual(candidate, home)
    ) {
      return false;
    }
  }
  const repo = inGitRepo(ctx.cwd);
  const lexicallyAllowed = [
    ...FIXED_ROOTS,
    ...(repo ? [join(ctx.cwd, "tmp")] : []),
  ].some((base) => underOrEqual(base, written));
  const reallyAllowed = [
    ...FIXED_ROOTS,
    ...(repo ? [join(realOrResolved(ctx.cwd), "tmp")] : []),
  ].some((base) => underOrEqual(base, real));
  return lexicallyAllowed && reallyAllowed;
}

/**
 * The absolute path to write, or throws. The path must lie strictly inside one
 * of `roots` that is a safe root (see `isSafeRoot`) and exists, be at least
 * three segments deep, contain no ".." segment, and reach the root through no
 * symlink; an existing file is refused unless `overwrite`.
 */
export function checkOutputPath(
  target: string,
  roots: readonly string[],
  overwrite: boolean,
  ctx?: PathContext,
): string {
  if (target.split(/[\\/]/).includes("..")) {
    throw new Error('the output path may not contain ".."');
  }
  const absolute = resolve(target);
  const root = roots
    .filter((r) => existsSync(r) && isSafeRoot(r, ctx))
    .map((r) => resolve(r))
    .find((r) => within(r, absolute));
  if (!root) {
    throw new Error(
      `the output path must be inside /tmp, /var/tmp or ./tmp (${defaultOutputRoots(ctx).join(", ")}), and never under "/" or your home folder`,
    );
  }
  if (absolute.split(sep).filter(Boolean).length < 3) {
    throw new Error(
      "the output path must be at least three folders deep, such as /tmp/agent/page.txt",
    );
  }
  // Nearest ancestor that exists, resolved through symlinks, must stay in the root.
  let ancestor = dirname(absolute);
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  const realRoot = realpathSync(root);
  const realAncestor = realpathSync(ancestor);
  if (realAncestor !== realRoot && !within(realRoot, realAncestor)) {
    throw new Error(
      "the output path goes through a symlink out of the allowed folder",
    );
  }
  // Every existing folder below the root must be ours (or root's): another user
  // could otherwise pre-create /tmp/agent and swap what is inside it.
  const me = process.getuid?.();
  if (me !== undefined) {
    for (let d = realAncestor; d !== realRoot; d = dirname(d)) {
      const owner = lstatSync(d).uid;
      if (owner !== me && owner !== 0) {
        throw new Error(`the output folder ${d} is owned by another user`);
      }
    }
  }
  if (existsSync(absolute) || isLink(absolute)) {
    if (isLink(absolute)) throw new Error("the output file is a symlink");
    if (!overwrite)
      throw new Error(
        "the output file already exists (use --overwrite to replace it)",
      );
  }
  return absolute;
}

function isLink(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

/** Create the folder (mode 0700) and write the file without following symlinks. */
export function writeOutput(
  path: string,
  text: string,
  overwrite: boolean,
): void {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const flags =
    constants.O_WRONLY |
    constants.O_CREAT |
    constants.O_NOFOLLOW |
    (overwrite ? constants.O_TRUNC : constants.O_EXCL);
  const fd = openSync(path, flags, 0o600);
  try {
    writeSync(fd, text);
  } finally {
    closeSync(fd);
  }
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

const USAGE =
  "Usage: pnpm exec tsx scripts/save-page-text.ts <url> <output-file> [--overwrite]";

export type SaveDeps = FetchOptions & {
  out: (line: string) => void;
  err: (line: string) => void;
  /** Folders the output file may be under (the temp folder and ./tmp); each must also be a safe root. */
  roots: readonly string[];
};

export function parseSaveArgs(argv: string[]): {
  url: string;
  target: string;
  overwrite: boolean;
} | null {
  const positional: string[] = [];
  let overwrite = false;
  for (const a of argv) {
    if (a === "--overwrite") overwrite = true;
    else if (a.startsWith("--")) return null;
    else positional.push(a);
  }
  if (positional.length !== 2) return null;
  return { url: positional[0], target: positional[1], overwrite };
}

export async function runSavePageText(
  argv: string[],
  deps: SaveDeps,
): Promise<number> {
  const args = parseSaveArgs(argv);
  if (!args) {
    deps.err(USAGE);
    return 2;
  }
  let path: string;
  try {
    path = checkOutputPath(args.target, deps.roots, args.overwrite);
  } catch (error) {
    deps.err(`REFUSED [output-path] ${describeError(error)}`);
    return 1;
  }
  const result = await fetchPageText(args.url, deps);
  if (!result.ok) {
    deps.err(`REFUSED [${result.reason}] ${result.message}`);
    return 1;
  }
  try {
    writeOutput(path, `${result.text}\n`, args.overwrite);
  } catch (error) {
    deps.err(
      `REFUSED [output-path] could not write ${path}: ${describeError(error)}`,
    );
    return 1;
  }
  deps.out(
    `saved ${path} (${result.words} words) sha256=${result.sha256} fetched=${result.fetchedAt} url=${result.finalUrl} redirects=${result.redirects}`,
  );
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const now = () => Date.now();
  const sleep = (ms: number) =>
    new Promise<void>((done) => setTimeout(done, ms));
  runSavePageText(process.argv.slice(2), {
    fetch: createSafeFetch(),
    now,
    sleep,
    throttle: createPersistentThrottle(now, sleep),
    roots: defaultOutputRoots(),
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => console.error(line),
  }).then((code) => {
    process.exitCode = code;
  });
}
