import { NextResponse } from "next/server";
import { isId } from "@/lib/agencies";
import { requireCtx } from "@/lib/auth";
import { getProperties } from "@/lib/properties";
import { countForImages } from "@/lib/property-count";

export const runtime = "nodejs";

/** POST: a banner or carousel is about to be downloaded, shared or published; counts the property if needed. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const prop = await getProperties().get(ctx.workspaceId, id);
  if (!prop) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!prop.photos.length) return NextResponse.json({ error: "Първо добавете снимки." }, { status: 400 });
  try {
    const r = await countForImages(ctx, prop);
    if (!r.ok) return NextResponse.json({ error: r.error, code: "limit", usage: r.usage }, { status: 402 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
