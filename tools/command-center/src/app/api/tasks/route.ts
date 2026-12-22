import { NextResponse } from "next/server";
import { config } from "@/server/config";
import { createTask, listTasks, taskInput } from "@/server/tasks";

export const dynamic = "force-dynamic";
export async function GET() { return NextResponse.json({ tasks: await listTasks(config().dataDir) }); }
export async function POST(req: Request) {
  const parsed = taskInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_task", issues: parsed.error.issues.map((i) => i.message) }, { status: 422 });
  return NextResponse.json({ task: await createTask(config().dataDir, parsed.data) }, { status: 201 });
}
