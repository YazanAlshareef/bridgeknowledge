/**
 * Shared, network-free helpers for the two agent tools that touch other
 * people's websites: `save-page-text.ts` (A2) and `agent-preflight.ts` (A6).
 *
 * Everything here is a pure function or takes its `fetch`, clock and sleep as
 * arguments, so the unit tests never open a connection.
 */

/** The product token a robots.txt group may name us by. */
export const ROBOTS_PRODUCT_TOKEN = "bridgeknowledge";

/** Minimum gap between two requests to one host, in milliseconds. */
export const MIN_HOST_GAP_MS = 3000;

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

// ---------------------------------------------------------------------------
// robots.txt
// ---------------------------------------------------------------------------

type RobotsRule = { allow: boolean; pattern: string };

export type Robots = {
  /** True when no rule disallows this path (path includes the query string). */
  allows: (pathAndQuery: string) => boolean;
  /** The rule that decided, for messages. */
  decidedBy: (pathAndQuery: string) => string | null;
};

function patternToRegExp(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const source = body
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${source}${anchored ? "$" : ""}`);
}

/**
 * Parse a robots.txt body. The group that names `bridgeknowledge` wins over
 * the `*` group; within a group the longest matching pattern wins and Allow
 * beats Disallow on a tie (the usual crawler reading of RFC 9309).
 */
export function parseRobots(
  body: string,
  productToken: string = ROBOTS_PRODUCT_TOKEN,
): Robots {
  type Group = { agents: string[]; rules: RobotsRule[] };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (field === "allow" || field === "disallow") {
      lastWasAgent = false;
      if (!current) continue;
      // An empty Disallow means "nothing is disallowed"; it adds no rule.
      if (value === "") continue;
      current.rules.push({ allow: field === "allow", pattern: value });
    } else {
      lastWasAgent = false;
    }
  }

  const token = productToken.toLowerCase();
  const named = groups.filter((g) =>
    g.agents.some((a) => a !== "*" && token.includes(a)),
  );
  const star = groups.filter((g) => g.agents.includes("*"));
  const chosen = (named.length > 0 ? named : star).flatMap((g) => g.rules);

  const decide = (pathAndQuery: string): RobotsRule | null => {
    let best: RobotsRule | null = null;
    for (const rule of chosen) {
      if (!patternToRegExp(rule.pattern).test(pathAndQuery)) continue;
      if (
        !best ||
        rule.pattern.length > best.pattern.length ||
        (rule.pattern.length === best.pattern.length && rule.allow)
      ) {
        best = rule;
      }
    }
    return best;
  };

  return {
    allows: (p) => {
      const rule = decide(p);
      return rule ? rule.allow : true;
    },
    decidedBy: (p) => {
      const rule = decide(p);
      return rule
        ? `${rule.allow ? "Allow" : "Disallow"}: ${rule.pattern}`
        : null;
    },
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
 * is `unknown`: the caller decides whether that stops it (save-page-text
 * refuses, the pre-flight only reports).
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
    // caller's throttled fetcher.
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
  return { state: "rules", robots: parseRobots(await response.text()) };
}

/** Whether `url` may be fetched under an already loaded robots.txt. */
export function verdictFor(file: RobotsFile, url: string): RobotsVerdict {
  if (file.state === "none") return { state: "allowed", note: file.note };
  if (file.state === "unknown") return { state: "unknown", note: file.note };
  const target = new URL(url);
  const pathAndQuery = `${target.pathname}${target.search}`;
  if (file.robots.allows(pathAndQuery)) {
    return { state: "allowed", note: "robots.txt allows this path" };
  }
  return {
    state: "disallowed",
    note: `robots.txt disallows this path (${file.robots.decidedBy(pathAndQuery)})`,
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
// One request per host per three seconds
// ---------------------------------------------------------------------------

export type HostThrottle = {
  /** Resolves when it is polite to send the next request to `host`. */
  wait: (host: string) => Promise<void>;
};

/**
 * An in-memory throttle. `now` and `sleep` are injected so a test can run it
 * on a fake clock. Only the last request time per host is remembered.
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
      const previous = last.get(host) ?? options.load?.(host) ?? null;
      if (previous !== null) {
        const remaining = previous + gap - options.now();
        if (remaining > 0) await options.sleep(remaining);
      }
      const at = options.now();
      last.set(host, at);
      options.save?.(host, at);
    },
  };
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
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  pound: "£",
  euro: "€",
  copy: "©",
  reg: "®",
  eacute: "é",
  egrave: "è",
  agrave: "à",
  ccedil: "ç",
  ntilde: "ñ",
  ouml: "ö",
  uuml: "ü",
  auml: "ä",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (match, body: string) => {
      if (body[0] === "#") {
        const code =
          body[1] === "x" || body[1] === "X"
            ? Number.parseInt(body.slice(2), 16)
            : Number.parseInt(body.slice(1), 10);
        if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return match;
        return String.fromCodePoint(code);
      }
      return NAMED_ENTITIES[body.toLowerCase()] ?? match;
    },
  );
}

const BLOCK_TAGS =
  "address|article|aside|blockquote|br|dd|details|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul";

/**
 * Visible text of an HTML page: scripts, styles, comments, templates and
 * inline SVG go; block-level tags become line breaks; entities are decoded;
 * runs of spaces collapse. Not a browser: text hidden by CSS stays.
 */
export function htmlToText(html: string): string {
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(
      /<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1\s*>/gi,
      " ",
    )
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*$/gi, " ")
    .replace(new RegExp(`</?(?:${BLOCK_TAGS})\\b[^>]*>`, "gi"), "\n")
    .replace(/<[^>]*>/g, " ");
  return decodeEntities(stripped)
    .replace(/[\t\f\v ​ ]+/g, " ")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .join("\n")
    .trim();
}

const CHALLENGE_MARKERS: { pattern: RegExp; label: string }[] = [
  { pattern: /<title>\s*just a moment/i, label: "Cloudflare challenge" },
  {
    pattern: /cf-browser-verification|cf-chl-|challenge-platform/i,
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
  },
  {
    pattern: /px-captcha|_incapsula_|incapsula incident/i,
    label: "bot-protection page",
  },
  { pattern: /g-recaptcha|h-captcha|cf-turnstile/i, label: "captcha" },
  {
    pattern: /please verify you are (a )?human|are you a robot/i,
    label: "human check",
  },
  { pattern: /<title>\s*access denied/i, label: "access denied page" },
];

/**
 * A short label when a response looks like a challenge or protection page, or
 * null. A captcha widget on a long, real page is not a challenge, so the weak
 * markers only count when the visible text is short.
 */
export function detectChallenge(html: string): string | null {
  const textLength = htmlToText(html).length;
  for (const { pattern, label } of CHALLENGE_MARKERS) {
    if (!pattern.test(html)) continue;
    const weak = label === "captcha" || label === "human check";
    if (weak && textLength > 3000) continue;
    return label;
  }
  return null;
}

/** A Location header or page that points at a sign-in step. */
export function looksLikeLoginUrl(location: string): boolean {
  return /(^|[/.?=&-])(log-?in|sign-?in|sso|auth(enticate)?|oauth|session|accounts?)([/.?=&-]|$)/i.test(
    location,
  );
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
