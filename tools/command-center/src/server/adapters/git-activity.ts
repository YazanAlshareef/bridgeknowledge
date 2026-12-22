import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { redact } from "@/lib/redact";
import type { ActivityEvent } from "@/lib/types";

const run = promisify(execFile);

/** Real activity: commits on the repository. Returns [] when git or the repository is unavailable. */
export async function readGitActivity(repoRoot: string, limit = 50): Promise<ActivityEvent[]> {
  try {
    const { stdout } = await run("git", ["-C", repoRoot, "log", `-n${limit}`, "--all", "--date=iso-strict", "--pretty=format:%H%x1f%aI%x1f%an%x1f%s"], { maxBuffer: 4_000_000 });
    return stdout.split("\n").filter(Boolean).map((l) => {
      const [hash, at, author, subject] = l.split("\x1f");
      return { id: `git-${hash}`, at, kind: "commit", actor: author, summary: redact(subject), status: "ok" as const, provenance: "git" as const };
    });
  } catch { return []; }
}
