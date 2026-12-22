import { NextResponse } from "next/server";
import { z } from "zod";
import { config } from "@/server/config";
import { transitionTask } from "@/server/tasks";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = z.object({ status: z.enum(["cancelled", "pending"]) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "invalid_status" }, { status: 422 });
  const r = await transitionTask(config().dataDir, (await params).id, body.data.status);
  if (r === "not_found") return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (r === "not_allowed") return NextResponse.json({ error: "not_allowed" }, { status: 409 });
  return NextResponse.json({ task: r });
}
