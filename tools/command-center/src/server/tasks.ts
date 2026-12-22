import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";

export const TASK_STATUSES = ["pending", "queued", "running", "waiting_approval", "completed", "failed", "cancelled"] as const;
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;

export const taskInput = z.object({
  title: z.string().trim().min(1).max(200),
  details: z.string().trim().max(5000).default(""),
  priority: z.enum(PRIORITIES).default("normal"),
  agent: z.string().trim().max(100).nullable().default(null), // null = let the orchestrator choose
});
export type TaskInput = z.infer<typeof taskInput>;
export interface Task extends TaskInput { id: string; status: (typeof TASK_STATUSES)[number]; createdAt: string; updatedAt: string; history: { at: string; status: Task["status"]; note: string }[] }

const file = (dataDir: string) => path.join(dataDir, "local", "tasks.json");

export async function listTasks(dataDir: string): Promise<Task[]> {
  try { return JSON.parse(await readFile(file(dataDir), "utf8")); } catch { return []; }
}
async function save(dataDir: string, tasks: Task[]) {
  await mkdir(path.dirname(file(dataDir)), { recursive: true });
  const tmp = `${file(dataDir)}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(tasks, null, 2)); await rename(tmp, file(dataDir));
}
/** No executor is connected: a new task waits as "pending" and the history says so. */
export async function createTask(dataDir: string, input: TaskInput, now = new Date()): Promise<Task> {
  const at = now.toISOString();
  const t: Task = { ...input, id: randomUUID(), status: "pending", createdAt: at, updatedAt: at, history: [{ at, status: "pending", note: "Submitted. No executor connected; waiting for a Claude session to pick it up." }] };
  await save(dataDir, [t, ...(await listTasks(dataDir))]); return t;
}
const ALLOWED: Record<string, Task["status"][]> = { pending: ["cancelled"], queued: ["cancelled"], failed: ["pending"], cancelled: ["pending"] };
export async function transitionTask(dataDir: string, id: string, to: Task["status"], now = new Date()): Promise<Task | "not_found" | "not_allowed"> {
  const tasks = await listTasks(dataDir); const t = tasks.find((x) => x.id === id);
  if (!t) return "not_found";
  if (!ALLOWED[t.status]?.includes(to)) return "not_allowed";
  const at = now.toISOString(); t.status = to; t.updatedAt = at;
  t.history.push({ at, status: to, note: to === "pending" ? "Retried by the user." : "Cancelled by the user." });
  await save(dataDir, tasks); return t;
}
