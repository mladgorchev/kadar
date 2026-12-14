import { NextResponse } from "next/server";
import { getAgencies, isId } from "@/lib/agencies";
import { requireCtx } from "@/lib/auth";
import { getProperties, MAX_PROPERTY_PHOTOS, parsePropertyData, PHOTO_NAME, type PropertyPatch } from "@/lib/properties";
import { getStore } from "@/lib/store";
import { videoView } from "@/lib/videos";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const norm = (v: string | undefined) => (v ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const LOCKED_PLACE = "Градът и кварталът не се сменят, след като имотът има видео. За друг имот създайте нов имот.";

/** GET: the property, links to its photos (1 hour) and its videos. */
export async function GET(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const props = getProperties();
    const p = await props.get(ctx.workspaceId, id);
    if (!p) return NextResponse.json({ error: "Имотът не е намерен." }, { status: 404 });
    const store = getStore();
    const [urls, rows] = await Promise.all([props.photoUrls(id, p.photos), store.listByProperty(id, 50).catch(() => [])]);
    const videos = await Promise.all(rows.map((r) => videoView(store, r)));
    return NextResponse.json({ property: p, photos: p.photos.map((name) => ({ name, url: urls[name] ?? null })), videos });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** PUT {data?, agencyId?, photos?}: save details, the client, or the photos' order (photos left out are deleted). */
export async function PUT(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    const props = getProperties();
    const cur = await props.get(ctx.workspaceId, id);
    if (!cur) return NextResponse.json({ error: "Имотът не е намерен." }, { status: 404 });
    const patch: PropertyPatch = {};
    if (body.data) {
      patch.data = parsePropertyData(body.data);
      // After the first video the place is fixed: another city or quarter is another property.
      const moved = (["city", "neighbourhood"] as const).filter((f) => norm(cur.data[f]) && norm(patch.data![f]) !== norm(cur.data[f]));
      if (moved.length) {
        const made = (await getStore().listByProperty(id, 50)).some((r) => r.status !== "error");
        if (made) return NextResponse.json({ error: LOCKED_PLACE, code: "place" }, { status: 400 });
      }
    }
    if (body.agencyId === null) patch.agencyId = null;
    else if (isId(body.agencyId)) {
      const a = await getAgencies().get(ctx.workspaceId, body.agencyId).catch(() => null);
      if (a) patch.agencyId = a.id;
    }
    let gone: string[] = [];
    if (Array.isArray(body.photos)) {
      // Only files that really are in this property's folder, in the order given.
      const stored = new Set(await props.listFiles(id));
      const wanted = [...new Set((body.photos as unknown[]).filter((n): n is string => typeof n === "string" && PHOTO_NAME.test(n) && stored.has(n)))];
      if (wanted.length > MAX_PROPERTY_PHOTOS) return NextResponse.json({ error: `Най-много ${MAX_PROPERTY_PHOTOS} снимки.` }, { status: 400 });
      patch.photos = wanted;
      gone = [...stored].filter((n) => !wanted.includes(n));
    }
    const p = await props.update(ctx.workspaceId, id, patch);
    if (gone.length) await props.removeFiles(id, gone).catch(() => {});
    return NextResponse.json({ property: p });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** DELETE: the property and its photos. Its videos stay (in the Видеа list). */
export async function DELETE(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    await getProperties().remove(ctx.workspaceId, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
