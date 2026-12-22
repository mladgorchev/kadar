import { NextResponse } from "next/server";
import { getAgencies, isId } from "@/lib/agencies";
import { requireCtx } from "@/lib/auth";
import { getProperties, parsePropertyData } from "@/lib/properties";
import { getStore, type JobRow } from "@/lib/store";

export const runtime = "nodejs";

/** GET: the workspace's properties, newest first, with a cover photo link and how many videos each has. */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  try {
    const props = getProperties();
    const list = await props.list(ctx.workspaceId);
    const jobs: JobRow[] = await getStore().listWorkspace(ctx.workspaceId, 2000).catch(() => []);
    const count = new Map<string, number>();
    for (const j of jobs) {
      const pid = j.property_id ?? j.input.propertyId;
      if (pid && j.status === "done") count.set(pid, (count.get(pid) ?? 0) + 1);
    }
    const covers = await Promise.all(list.map((p) => (p.photos[0] ? props.photoUrls(p.id, [p.photos[0]]).then((u) => u[p.photos[0]] ?? null).catch(() => null) : null)));
    return NextResponse.json({
      properties: list.map((p, i) => ({
        id: p.id,
        ref: p.ref,
        agencyId: p.agencyId,
        data: p.data,
        photoCount: p.photos.length,
        cover: covers[i],
        videos: count.get(p.id) ?? 0,
        sourceUrl: p.sourceUrl,
        updatedAt: p.updatedAt,
        photosRemovedAt: p.photosRemovedAt,
      })),
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** POST {data, agencyId?, sourceUrl?}: a new property (photos are added next, see ./[id]/photos). */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const body = await req.json().catch(() => null);
  let agencyId: string | null = null;
  if (isId(body?.agencyId)) agencyId = (await getAgencies().get(ctx.workspaceId, body.agencyId).catch(() => null))?.id ?? null;
  const sourceUrl = typeof body?.sourceUrl === "string" && /^https?:\/\//.test(body.sourceUrl) ? body.sourceUrl.slice(0, 500) : null;
  try {
    const p = await getProperties().create(ctx.workspaceId, { agencyId, data: parsePropertyData(body?.data), sourceUrl });
    return NextResponse.json({ property: p });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
