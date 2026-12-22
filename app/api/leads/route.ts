import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { listLeads, markLeadsSeen } from "@/lib/pages";

export const runtime = "nodejs";

/** GET: the workspace's viewing requests and how many are new; ?count=1 for the count alone. */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  try {
    const { leads, unseen } = await listLeads(ctx.workspaceId);
    if (new URL(req.url).searchParams.has("count")) return NextResponse.json({ unseen });
    return NextResponse.json({ leads, unseen });
  } catch (e) {
    // Before migration 0007 there are no requests: the app shows none rather than an error everywhere.
    return NextResponse.json({ leads: [], unseen: 0, error: (e as Error).message });
  }
}

/** POST {ids}: mark requests as seen. */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const body = await req.json().catch(() => null);
  const ids = Array.isArray(body?.ids) ? (body.ids as unknown[]).filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x)).slice(0, 200) : [];
  try {
    await markLeadsSeen(ctx.workspaceId, ids);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
