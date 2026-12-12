import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { videoView } from "@/lib/videos";

export const runtime = "nodejs";

/** GET: the workspace's newest videos, of all properties. */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  try {
    const store = getStore();
    const rows = await store.listWorkspace(ctx.workspaceId, 100);
    return NextResponse.json({ videos: await Promise.all(rows.map((r) => videoView(store, r))) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
