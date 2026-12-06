import { randomUUID } from "node:crypto";

import { errorReportingConfig, type ErrorReportingConfig } from "@/lib/env";
import { redactText } from "@/server/security/redact";

/**
 * Server error reporting (D-0072).
 *
 * Sends an unexpected server error to Sentry over its plain HTTP ingest API, so
 * a fault in production is seen by someone instead of sitting in a log nobody
 * reads. No SDK: one `fetch`, no build plugin, nothing in the browser bundle
 * and no change to the Content-Security-Policy. It works with any service that
 * accepts a Sentry DSN.
 *
 * What leaves the server is deliberately small: the error's type, a REDACTED
 * message, the stack frames, the request method and path (never the query
 * string, headers, cookies or body), and the deploy it came from. A failed
 * database query is reported by its Postgres code only: Drizzle puts the SQL
 * and its parameters, which can be a person's email or name, in the message.
 *
 * Never throws and never waits more than two seconds: reporting a fault must
 * not become a second fault. Without `SENTRY_DSN` it does nothing.
 */

export interface ErrorContext {
  method?: string;
  /** Path only. Anything after `?` or `#` is dropped before it is sent. */
  path?: string;
  /** Where in the app it happened: "api", "render", "route", "proxy", "action". */
  kind?: string;
  /** The route's pattern, e.g. `/schools/[slug]`: groups reports by page, not by URL. */
  route?: string;
  /** Next.js's digest: the code a visitor sees on the error page. */
  digest?: string;
}

export type ReportOutcome = "sent" | "disabled" | "rate_limited" | "failed";

export interface ReporterDeps {
  config?: ErrorReportingConfig | undefined;
  fetch?: typeof fetch;
  now?: () => number;
}

interface ParsedDsn {
  envelopeUrl: string;
  publicKey: string;
}

/** `https://<key>@<host>[/<path>]/<project>` to the envelope endpoint, or null. */
export function parseDsn(dsn: string): ParsedDsn | null {
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !url.username) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  const project = segments.pop();
  if (!project || !/^\d+$/.test(project)) return null;
  const prefix = segments.length ? `/${segments.join("/")}` : "";
  return {
    envelopeUrl: `https://${url.host}${prefix}/api/${project}/envelope/`,
    publicKey: decodeURIComponent(url.username),
  };
}

const WITHHELD_QUERY = "database query failed; SQL and parameters withheld";
const MAX_CAUSES = 3;
const MAX_FRAMES = 50;

interface SentryFrame {
  function?: string;
  filename: string;
  lineno?: number;
  colno?: number;
  in_app: boolean;
}

interface SentryException {
  type: string;
  value: string;
  stacktrace?: { frames: SentryFrame[] };
}

/** True for a Drizzle query error, whose message carries the SQL and its parameters. */
function isQueryError(record: Record<string, unknown>): boolean {
  return (
    "query" in record ||
    "params" in record ||
    (typeof record.message === "string" &&
      record.message.startsWith("Failed query"))
  );
}

/** V8 stack lines into Sentry frames, oldest call first (Sentry's order). */
export function parseStack(stack: string | undefined): SentryFrame[] {
  if (!stack) return [];
  const frames: SentryFrame[] = [];
  for (const line of stack.split("\n").slice(1)) {
    const match =
      /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?\s*$/.exec(line) ?? null;
    if (!match) continue;
    const [, fn, filename, lineno, colno] = match;
    frames.push({
      ...(fn ? { function: fn } : {}),
      filename,
      lineno: Number(lineno),
      colno: Number(colno),
      in_app:
        !filename.includes("node_modules") && !filename.startsWith("node:"),
    });
    if (frames.length >= MAX_FRAMES) break;
  }
  return frames.reverse();
}

function describeOne(error: unknown): SentryException {
  if (!error || typeof error !== "object") {
    return {
      type: "NonError",
      value: redactText(String(error)).slice(0, 1000),
    };
  }
  const record = error as Record<string, unknown> & {
    name?: unknown;
    message?: unknown;
    stack?: unknown;
    code?: unknown;
  };
  const type =
    typeof record.name === "string" && record.name ? record.name : "Error";
  let value: string;
  if (isQueryError(record)) {
    const cause = record.cause as { code?: unknown } | undefined;
    const code = typeof cause?.code === "string" ? ` (${cause.code})` : "";
    value = `${WITHHELD_QUERY}${code}`;
  } else {
    value = redactText(
      typeof record.message === "string" ? record.message : "",
    ).slice(0, 1000);
  }
  const frames = parseStack(
    typeof record.stack === "string" ? record.stack : undefined,
  );
  return { type, value, ...(frames.length ? { stacktrace: { frames } } : {}) };
}

/** The error and up to three causes, innermost first: Sentry shows the last as the headline. */
function exceptionChain(error: unknown): SentryException[] {
  const chain: SentryException[] = [];
  let current: unknown = error;
  const seen = new Set<unknown>();
  while (current !== undefined && current !== null && !seen.has(current)) {
    seen.add(current);
    chain.push(describeOne(current));
    if (chain.length > MAX_CAUSES) break;
    // A query error's cause is the driver error, whose message can repeat the
    // failing values ("Key (email)=(...) already exists"): stop at the query.
    if (
      typeof current === "object" &&
      isQueryError(current as Record<string, unknown>)
    )
      break;
    current =
      typeof current === "object"
        ? (current as { cause?: unknown }).cause
        : undefined;
  }
  return chain.reverse();
}

function pathOnly(path: string | undefined): string | undefined {
  if (!path) return undefined;
  return path.split(/[?#]/)[0]?.slice(0, 300) || undefined;
}

/** The Sentry event for one error. Pure, so what is sent is tested exactly. */
export function buildEvent(
  error: unknown,
  context: ErrorContext,
  config: Pick<ErrorReportingConfig, "environment" | "release">,
  nowMs: number,
  eventId: string,
): Record<string, unknown> {
  const path = pathOnly(context.path);
  const tags: Record<string, string> = {};
  if (context.kind) tags.kind = context.kind;
  if (context.method) tags.method = context.method.toUpperCase().slice(0, 10);
  if (context.digest) tags.digest = context.digest.slice(0, 64);
  return {
    event_id: eventId,
    timestamp: nowMs / 1000,
    platform: "node",
    level: "error",
    environment: config.environment,
    ...(config.release ? { release: config.release } : {}),
    ...(context.route || path
      ? { transaction: (context.route ?? path)!.slice(0, 200) }
      : {}),
    tags,
    ...(path ? { extra: { path } } : {}),
    exception: { values: exceptionChain(error) },
  };
}

/** At most this many reports per instance per minute: a loop must not flood the quota. */
const PER_MINUTE = 30;
let windowStart = 0;
let sentInWindow = 0;

/** Test hook. */
export function resetErrorReporterForTests(): void {
  windowStart = 0;
  sentInWindow = 0;
}

export async function reportError(
  error: unknown,
  context: ErrorContext = {},
  deps: ReporterDeps = {},
): Promise<ReportOutcome> {
  try {
    const config = "config" in deps ? deps.config : errorReportingConfig();
    if (!config) return "disabled";
    const dsn = parseDsn(config.dsn);
    if (!dsn) return "disabled";

    const now = (deps.now ?? Date.now)();
    if (now - windowStart >= 60_000) {
      windowStart = now;
      sentInWindow = 0;
    }
    if (sentInWindow >= PER_MINUTE) return "rate_limited";
    sentInWindow += 1;

    const eventId = randomUUID().replace(/-/g, "");
    const event = buildEvent(error, context, config, now, eventId);
    const body = [
      JSON.stringify({
        event_id: eventId,
        sent_at: new Date(now).toISOString(),
      }),
      JSON.stringify({ type: "event", content_type: "application/json" }),
      JSON.stringify(event),
    ].join("\n");

    const response = await (deps.fetch ?? fetch)(dsn.envelopeUrl, {
      method: "POST",
      headers: {
        "content-type": "application/x-sentry-envelope",
        "x-sentry-auth": `Sentry sentry_version=7, sentry_key=${dsn.publicKey}, sentry_client=bridgeknowledge/1.0`,
      },
      body,
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) {
      console.error(`[error-report] not accepted: HTTP ${response.status}`);
      return "failed";
    }
    return "sent";
  } catch (caught) {
    // The reason only: the error being reported was already logged.
    console.error(
      "[error-report] could not send",
      caught instanceof Error ? caught.name : typeof caught,
    );
    return "failed";
  }
}
