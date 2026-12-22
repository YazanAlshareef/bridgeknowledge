import { NextResponse } from "next/server";
import { loadEcosystem } from "@/server/registry";

export const dynamic = "force-dynamic";
export async function GET() {
  const { events } = await loadEcosystem();
  return NextResponse.json({ refreshedAt: new Date().toISOString(), events: events.slice(0, 200) });
}
