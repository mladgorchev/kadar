import { NextResponse } from "next/server";
import { getAgencies, isId } from "@/lib/agencies";
import { requireCtx } from "@/lib/auth";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";

/** GET: the agency's newest videos, with fresh links to watch and download the finished ones. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    if (!(await getAgencies().get(ctx.workspaceId, id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const store = getStore();
    const rows = await store.listJobs(id, 50);
    const videos = await Promise.all(
      rows.map(async (r) => {
        const p = r.input.property;
        const done = r.status === "done";
        const urls = done ? await store.videoUrls(r.id).catch(() => null) : null;
        return {
          id: r.id,
          status: r.status,
          createdAt: r.created_at,
          title: p.title || [p.rooms, p.type, p.neighbourhood || p.city].filter(Boolean).join(", "),
          priceEur: p.priceEur,
          durationSec: r.duration_sec,
          error: r.error,
          play: urls?.play ?? null,
          download: urls?.download ?? null,
          feed: urls?.feed ?? null,
          listing: urls?.listing ?? null,
        };
      }),
    );
    return NextResponse.json({ videos });
  } catch (e) {
    const msg = (e as Error).message;
    const missing = /agency_id/.test(msg) ? "Пуснете supabase/migrations/0002_agencies.sql в Supabase (SQL Editor)." : msg;
    return NextResponse.json({ error: missing }, { status: 500 });
  }
}
