import { NextResponse } from "next/server";
import { isId } from "@/lib/agencies";
import { makePlan } from "@/lib/assistant";
import { requireCtx } from "@/lib/auth";
import { getProperties } from "@/lib/properties";

export const runtime = "nodejs";

/** POST {message}: the agent's request in their own words → the steps to check and run (lib/assistant.ts). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message) return NextResponse.json({ error: "Напишете какво да направим." }, { status: 400 });
  if (message.length > 600) return NextResponse.json({ error: "Напишете го по-кратко (до 600 знака)." }, { status: 400 });
  const prop = await getProperties().get(ctx.workspaceId, id);
  if (!prop) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    return NextResponse.json(await makePlan(ctx, prop, message));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
