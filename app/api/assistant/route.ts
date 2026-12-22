import { NextResponse } from "next/server";
import { routeRequest } from "@/lib/assistant";
import { requireCtx } from "@/lib/auth";
import { getProperties } from "@/lib/properties";

export const runtime = "nodejs";

/** POST {message}: Начало's box. A listing link → a new property; otherwise the property the request names (lib/assistant.ts). */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const body = await req.json().catch(() => null);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message) return NextResponse.json({ error: "Напишете какво да направим." }, { status: 400 });
  if (message.length > 600) return NextResponse.json({ error: "Напишете го по-кратко (до 600 знака)." }, { status: 400 });
  try {
    return NextResponse.json(await routeRequest(ctx, await getProperties().list(ctx.workspaceId), message));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
