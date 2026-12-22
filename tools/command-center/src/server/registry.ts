import { config } from "./config";
import { readRepoAgents } from "./adapters/repo-agents";
import { readRepoSkills } from "./adapters/repo-skills";
import { readGitActivity } from "./adapters/git-activity";
import { readSnapshots, snapshotEvents } from "./adapters/snapshot";
import { readIntegrations } from "./adapters/integrations";
import { listTasks } from "./tasks";
import type { AdapterStatus } from "@/lib/types";

export async function loadEcosystem() {
  const { repoRoot, dataDir } = config();
  const [agents, skills, git, snap, integrations, tasks] = await Promise.all([
    readRepoAgents(repoRoot), readRepoSkills(repoRoot), readGitActivity(repoRoot),
    readSnapshots(dataDir), readIntegrations(repoRoot), listTasks(dataDir),
  ]);
  const events = [...git, ...snapshotEvents(snap.snapshots)].sort((a, b) => b.at.localeCompare(a.at));
  const adapters: AdapterStatus[] = [
    { id: "repo-agents", label: "Agent definitions (.claude/agents)", state: agents.length ? "connected" : "empty", detail: `${agents.length} files read` },
    { id: "repo-skills", label: "Skills (.claude/skills)", state: skills.length ? "connected" : "empty", detail: `${skills.length} files read` },
    { id: "git", label: "Git history", state: git.length ? "connected" : "empty", detail: `${git.length} recent commits` },
    { id: "snapshot", label: "Session snapshots (data/snapshots)", state: snap.snapshots.length ? "connected" : "missing",
      detail: snap.snapshots.length ? `${snap.snapshots.length} valid, ${snap.rejected.length} rejected` : "No snapshot yet. Claude sessions, threads and workflow runs are not reachable from this app; they appear only when a session exports one." },
    { id: "executor", label: "Task executor", state: "missing", detail: "Not built. Submitted tasks wait as pending." },
    { id: "usage", label: "Token and cost data", state: "missing", detail: "No usage source is connected, so no cost figures are shown." },
  ];
  return { agents, skills, events, snapshots: snap.snapshots, rejected: snap.rejected, integrations, tasks, adapters };
}
