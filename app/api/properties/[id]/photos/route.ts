import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { isId } from "@/lib/agencies";
import { requireCtx } from "@/lib/auth";
import { getProperties, MAX_PROPERTY_PHOTOS } from "@/lib/properties";

export const runtime = "nodejs";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 15 * 1024 * 1024;

/**
 * POST {files: [{type, size}]}: one signed upload URL per photo. The browser uploads straight to Storage,
 * then saves the new order with PUT /api/properties/:id {photos}.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const files: { type: string; size: number }[] = Array.isArray(body?.files) ? body.files : [];
  if (!files.length) return NextResponse.json({ error: "Няма снимки." }, { status: 400 });
  for (const [i, f] of files.entries()) {
    if (!EXT[f?.type] || !(f.size > 0) || f.size > MAX_BYTES) return NextResponse.json({ error: `Снимка ${i + 1} трябва да е JPEG, PNG или WebP под 15 MB.` }, { status: 400 });
  }
  try {
    const props = getProperties();
    const p = await props.get(ctx.workspaceId, id);
    if (!p) return NextResponse.json({ error: "Имотът не е намерен." }, { status: 404 });
    // An improved photo takes its original's place, so it doesn't add to the count.
    if (body?.replace !== true && p.photos.length + files.length > MAX_PROPERTY_PHOTOS) return NextResponse.json({ error: `Най-много ${MAX_PROPERTY_PHOTOS} снимки на имот.` }, { status: 400 });
    const named = files.map((f) => ({ name: `p_${randomBytes(6).toString("hex")}.${EXT[f.type]}`, contentType: f.type }));
    return NextResponse.json({ uploads: await props.uploadTargets(id, named) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
