import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { redact } from "@/lib/redact";
import { snapshotSchema, type ActivityEvent, type Snapshot } from "@/lib/types";

export interface SnapshotResult { snapshots: Snapshot[]; rejected: { file: string; reason: string }[] }

/** Reads data/snapshots/*.json written by an external Claude session. Invalid files are reported, never half-trusted. */
export async function readSnapshots(dataDir: string): Promise<SnapshotResult> {
  const dir = path.join(dataDir, "snapshots");
  let files: string[];
  try { files = (await readdir(dir)).filter((f) => f.endsWith(".json")).sort(); } catch { return { snapshots: [], rejected: [] }; }
  const snapshots: Snapshot[] = []; const rejected: SnapshotResult["rejected"] = [];
  for (const f of files) {
    try {
      const parsed = snapshotSchema.safeParse(JSON.parse(await readFile(path.join(dir, f), "utf8")));
      if (parsed.success) snapshots.push(parsed.data); else rejected.push({ file: f, reason: parsed.error.issues[0]?.message ?? "invalid" });
    } catch (e) { rejected.push({ file: f, reason: e instanceof Error ? e.message : "unreadable" }); }
  }
  return { snapshots, rejected };
}

export function snapshotEvents(snaps: Snapshot[]): ActivityEvent[] {
  return snaps.flatMap((s, i) => s.events.map((e, j) => ({ id: `snap-${i}-${j}`, ...e, summary: redact(e.summary), provenance: "snapshot" as const })));
}
