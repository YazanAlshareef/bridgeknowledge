/**
 * A pre-flight for the lead, run before spawning agents (audit item A6).
 *
 *   pnpm exec tsx scripts/agent-preflight.ts --urls <url>[,<url>...] [--repo <owner/name>]
 *
 * Prints one line per URL: HTTP status, whether the answer is a login or
 * protection page, and whether robots.txt allows the path. With `--repo` and
 * the `gh` CLI it also reads the last three Actions runs and says whether they
 * show the "no budget" symptom (failed in under 5 seconds with no steps).
 *
 * It only reports. It never starts or re-runs CI, never follows a redirect,
 * and always exits 0, so it cannot block anything.
 */
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import {
  UnsafeTargetError,
  assertPublicTarget,
  createHostThrottle,
  createPersistentThrottle,
  createSafeFetch,
  describeError,
  detectChallenge,
  loadRobots,
  looksLikeLoginUrl,
  politeFetcher,
  printable,
  readCapped,
  verdictFor,
  type FetchLike,
  type HostThrottle,
  type Lookup,
  type RobotsFile,
} from "./web-politeness-lib";

export const USER_AGENT = "BridgeKnowledge-Preflight/1.0 (read-only check)";
export const MAX_BODY_BYTES = 200_000;
const BUDGET_SYMPTOM_MAX_SECONDS = 5;

/** owner/name as GitHub allows it, never "." or ".." for either part. */
export function isRepoName(repo: string): boolean {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return false;
  return repo.split("/").every((part) => part !== "." && part !== "..");
}

export type UrlReport = {
  url: string;
  status: number | null;
  /** Why the answer looks like a login or protection page, or null. */
  login: string | null;
  robots: "allows" | "disallows" | "unknown";
  note: string;
};

export type ExecResult = { code: number; stdout: string; stderr: string };

export type PreflightDeps = {
  fetch: FetchLike;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  exec: (cmd: string, args: string[]) => Promise<ExecResult>;
  out: (line: string) => void;
  lookup?: Lookup;
  timeoutMs?: number;
  /** Per-host throttle; the command line shares it with save-page-text.ts. */
  throttle?: HostThrottle;
};

type UrlDeps = Pick<
  PreflightDeps,
  "fetch" | "sleep" | "now" | "lookup" | "timeoutMs"
> & {
  throttle?: HostThrottle;
  robotsCache?: Map<string, RobotsFile>;
};

export async function checkUrl(url: string, deps: UrlDeps): Promise<UrlReport> {
  const report = (r: Partial<UrlReport>): UrlReport => ({
    url,
    status: null,
    login: null,
    robots: "unknown",
    note: "",
    ...r,
  });
  let target: URL;
  try {
    target = new URL(url);
    if (target.protocol !== "https:" && target.protocol !== "http:") {
      throw new Error("not http");
    }
  } catch {
    return report({ note: "not a valid URL" });
  }
  const polite = politeFetcher({
    fetch: deps.fetch,
    throttle:
      deps.throttle ?? createHostThrottle({ now: deps.now, sleep: deps.sleep }),
    lookup: deps.lookup,
    timeoutMs: deps.timeoutMs,
  });
  const cache = deps.robotsCache ?? new Map<string, RobotsFile>();

  try {
    // Before anything is sent, even robots.txt.
    await assertPublicTarget(url, { lookup: deps.lookup });
    let robotsFile = cache.get(target.origin);
    if (!robotsFile) {
      robotsFile = await loadRobots(target.origin, polite, USER_AGENT);
      cache.set(target.origin, robotsFile);
    }
    const verdict = verdictFor(robotsFile, url);
    const robots =
      verdict.state === "allowed"
        ? "allows"
        : verdict.state === "disallowed"
          ? "disallows"
          : "unknown";
    // Only read pages the site allows robots to read.
    if (verdict.state !== "allowed") {
      return report({ robots, note: `not fetched: robots (${verdict.note})` });
    }

    const response = await polite(url, {
      method: "GET",
      headers: { "user-agent": USER_AGENT, accept: "text/html,*/*;q=0.5" },
      redirect: "manual",
      credentials: "omit",
    });

    const reasons: string[] = [];
    const location = response.headers.get("location");
    if (location && looksLikeLoginUrl(location)) {
      reasons.push(`redirects to ${location}`);
    }
    if (response.status === 401 || response.status === 403) {
      reasons.push(`HTTP ${response.status}`);
    }
    let body = "";
    try {
      body = (await readCapped(response, MAX_BODY_BYTES)).text;
    } catch {
      // A body we cannot read adds no evidence either way.
    }
    const challenge = body ? detectChallenge(body) : null;
    if (challenge) reasons.push(challenge);
    return report({
      status: response.status,
      login: reasons.length > 0 ? reasons.join("; ") : null,
      robots,
      note:
        location && reasons.length === 0
          ? `redirects to ${location}`
          : verdict.note,
    });
  } catch (error) {
    if (error instanceof UnsafeTargetError) {
      return report({ note: `refused: ${error.message}` });
    }
    return report({ note: `request failed: ${describeError(error)}` });
  }
}

export function formatUrlReport(r: UrlReport): string {
  const status = r.status === null ? "no response" : `HTTP ${r.status}`;
  const login = r.login ? `YES (${printable(r.login)})` : "no";
  return `${printable(r.url)} | ${status} | login/protection: ${login} | robots: ${r.robots}${r.note ? ` | ${printable(r.note)}` : ""}`;
}

// ---------------------------------------------------------------------------
// GitHub Actions budget symptom
// ---------------------------------------------------------------------------

type RunsResponse = {
  workflow_runs?: {
    id: number;
    name?: string;
    conclusion: string | null;
    status?: string;
    run_started_at?: string;
    created_at?: string;
    updated_at?: string;
  }[];
};
type JobsResponse = { jobs?: { steps?: unknown[] }[] };

async function ghJson<T>(
  exec: PreflightDeps["exec"],
  path: string,
): Promise<T | string> {
  let result: ExecResult;
  try {
    result = await exec("gh", ["api", path]);
  } catch (error) {
    const code = (error as { code?: string }).code;
    return code === "ENOENT"
      ? "gh is not available here, so CI health was not checked."
      : `could not run gh: ${describeError(error)}`;
  }
  if (result.code !== 0) {
    return `could not read ${path}: ${printable(result.stderr.trim(), 120) || `gh exited ${result.code}`}`;
  }
  try {
    return JSON.parse(result.stdout) as T;
  } catch {
    return `could not read ${path}: gh did not return JSON`;
  }
}

export async function ciReport(
  repo: string,
  exec: PreflightDeps["exec"],
): Promise<string[]> {
  if (!isRepoName(repo)) {
    return [
      `CI: "${printable(repo, 60)}" is not owner/name, so CI health was not checked.`,
    ];
  }
  const runs = await ghJson<RunsResponse>(
    exec,
    `repos/${repo}/actions/runs?per_page=3`,
  );
  if (typeof runs === "string") return [`CI: ${runs}`];
  const list = runs.workflow_runs ?? [];
  if (list.length === 0)
    return [`CI: ${repo} has no Actions runs; no budget symptom.`];

  const lines: string[] = [];
  let symptoms = 0;
  let latestSymptom = false;
  for (const [index, run] of list.entries()) {
    const started = Date.parse(run.run_started_at ?? run.created_at ?? "");
    const ended = Date.parse(run.updated_at ?? "");
    const seconds =
      Number.isFinite(started) && Number.isFinite(ended)
        ? Math.max(0, Math.round((ended - started) / 1000))
        : null;
    const jobs = await ghJson<JobsResponse>(
      exec,
      `repos/${repo}/actions/runs/${run.id}/jobs`,
    );
    const steps =
      typeof jobs === "string"
        ? null
        : (jobs.jobs ?? []).reduce((n, j) => n + (j.steps?.length ?? 0), 0);
    const symptom =
      run.conclusion === "failure" &&
      seconds !== null &&
      seconds < BUDGET_SYMPTOM_MAX_SECONDS &&
      steps === 0;
    if (symptom) {
      symptoms += 1;
      if (index === 0) latestSymptom = true;
    }
    lines.push(
      `  run ${Number(run.id)} (${printable(run.name ?? "workflow", 60)}): ${printable(String(run.conclusion ?? run.status ?? "unknown"), 30)} in ${seconds === null ? "?" : `${seconds}s`}, ${steps === null ? "steps unknown" : `${steps} steps`}${symptom ? " <- budget symptom" : ""}`,
    );
  }
  const head = latestSymptom
    ? `CI: BUDGET SYMPTOM on the latest run (${symptoms} of ${list.length} recent runs failed in under ${BUDGET_SYMPTOM_MAX_SECONDS}s with no steps). Do not re-run or push to probe CI; read the job annotations and the billing state first.`
    : symptoms > 0
      ? `CI: no budget symptom on the latest run, but ${symptoms} of ${list.length} recent runs failed in under ${BUDGET_SYMPTOM_MAX_SECONDS}s with no steps.`
      : `CI: no budget symptom in the last ${list.length} runs.`;
  return [head, ...lines];
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

const USAGE =
  "Usage: pnpm exec tsx scripts/agent-preflight.ts --urls <url>[,<url>...] [--repo <owner/name>]";

export function parsePreflightArgs(argv: string[]): {
  urls: string[];
  repo: string | null;
} {
  const urls: string[] = [];
  let repo: string | null = null;
  let inUrls = false;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--urls") inUrls = true;
    else if (a === "--repo") {
      repo = argv[i + 1] ?? null;
      i += 1;
      inUrls = false;
    } else if (a.startsWith("--")) inUrls = false;
    else if (inUrls) urls.push(...a.split(",").filter(Boolean));
  }
  return { urls, repo };
}

export async function runPreflight(
  argv: string[],
  deps: PreflightDeps,
): Promise<number> {
  const { urls, repo } = parsePreflightArgs(argv);
  if (urls.length === 0 && !repo) {
    deps.out(USAGE);
    return 0;
  }
  const throttle =
    deps.throttle ?? createHostThrottle({ now: deps.now, sleep: deps.sleep });
  const robotsCache = new Map<string, RobotsFile>();
  for (const url of urls) {
    deps.out(
      formatUrlReport(await checkUrl(url, { ...deps, throttle, robotsCache })),
    );
  }
  if (repo) {
    for (const line of await ciReport(repo, deps.exec)) deps.out(line);
  } else {
    deps.out("CI: no --repo given, so CI health was not checked.");
  }
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  runPreflight(process.argv.slice(2), {
    fetch: createSafeFetch(),
    sleep: (ms) => new Promise<void>((done) => setTimeout(done, ms)),
    now: () => Date.now(),
    throttle: createPersistentThrottle(
      () => Date.now(),
      (ms) => new Promise<void>((done) => setTimeout(done, ms)),
    ),
    exec: (cmd, args) =>
      new Promise<ExecResult>((resolve, reject) => {
        execFile(
          cmd,
          args,
          { timeout: 20_000, maxBuffer: 5_000_000 },
          (error, stdout, stderr) => {
            if (error && (error as { code?: unknown }).code === "ENOENT")
              reject(error);
            else {
              const code = error
                ? Number((error as { code?: unknown }).code) || 1
                : 0;
              resolve({ code, stdout, stderr });
            }
          },
        );
      }),
    out: (line) => process.stdout.write(`${line}\n`),
  })
    .catch((error) => {
      // Never block: report and carry on.
      console.error(`preflight failed: ${describeError(error)}`);
    })
    .finally(() => {
      process.exitCode = 0;
    });
}
