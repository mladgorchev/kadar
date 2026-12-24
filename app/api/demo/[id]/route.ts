import { NextResponse } from "next/server";
import { demoStatus } from "@/lib/demo";

export const runtime = "nodejs";

/** GET: a free try's progress, then its video. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const s = await demoStatus(id);
  if (!s) return NextResponse.json({ error: "Видеото не е намерено." }, { status: 404 });
  return NextResponse.json(s, { headers: { "cache-control": "no-store" } });
}
