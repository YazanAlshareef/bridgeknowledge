import { z } from "zod";

/** Where a piece of data came from. Every record carries one so the UI can never present sample data as real. */
export const provenance = z.enum(["repo-file", "git", "snapshot", "local-store"]);
export type Provenance = z.infer<typeof provenance>;

export interface AgentDef {
  id: string;
  name: string;
  description: string;
  tools: string[];
  model: string | null;
  source: string; // repo-relative path
  provenance: Provenance;
}

export type SkillCategory =
  | "Programming" | "Frontend development" | "Backend development" | "UI/UX" | "Research"
  | "Data analysis" | "Finance" | "Business" | "Productivity" | "Communication" | "Automation" | "Other";

export interface SkillDef {
  id: string;
  name: string;
  description: string;
  category: SkillCategory;
  categoryInferred: true; // categories come from keyword rules, not from the skill file
  source: string;
  provenance: Provenance;
}

export interface ActivityEvent {
  id: string;
  at: string; // ISO
  kind: string;
  actor: string;
  summary: string;
  status: "ok" | "info" | "warn" | "error";
  provenance: Provenance;
}

/** What an external Claude session may write into data/snapshots/*.json. Validated on read. */
export const snapshotSchema = z.object({
  generatedAt: z.string(),
  source: z.string().min(1), // e.g. "claude-session export"
  threads: z.array(z.object({
    id: z.string(), title: z.string(), state: z.enum(["working", "blocked", "review_ready", "done", "failed", "stopped"]),
    lastActivityAt: z.string().optional(),
  })).default([]),
  integrations: z.array(z.object({
    name: z.string(), kind: z.string(), status: z.enum(["connected", "needs_auth", "unavailable"]),
  })).default([]),
  events: z.array(z.object({
    at: z.string(), kind: z.string(), actor: z.string(), summary: z.string(),
    status: z.enum(["ok", "info", "warn", "error"]).default("info"),
  })).default([]),
});
export type Snapshot = z.infer<typeof snapshotSchema>;

export interface AdapterStatus {
  id: string;
  label: string;
  state: "connected" | "empty" | "missing";
  detail: string;
}
