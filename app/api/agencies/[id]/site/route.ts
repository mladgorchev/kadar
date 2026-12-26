import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { getAgencies, isId } from "@/lib/agencies";
import { getSiteState, parseSiteSettings, setSiteState, slugify, validSlug } from "@/lib/sites";

export const runtime = "nodejs";

/** GET: the agency page's settings and address (with a suggested address when it has none). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const st = await getSiteState(ctx.workspaceId, id);
    if (!st) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const agency = await getAgencies().get(ctx.workspaceId, id);
    return NextResponse.json({ ...st, suggested: st.slug ?? slugify(agency?.name ?? "") });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** PUT {slug?, settings?}: owners and admins publish, hide or change the agency page. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (ctx.role === "member")
    return NextResponse.json({ error: "Само собственикът или администратор може да променя страницата на агенцията." }, { status: 403 });
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { slug?: unknown; settings?: unknown } | null;
  const patch: { slug?: string; settings?: ReturnType<typeof parseSiteSettings> } = {};
  if (typeof body?.slug === "string") {
    const slug = body.slug.trim().toLowerCase();
    if (!validSlug(slug)) return NextResponse.json({ error: "Адресът е от 3 до 40 латински букви, цифри и тирета, напр. morski-imoti." }, { status: 400 });
    patch.slug = slug;
  }
  if (body?.settings !== undefined) patch.settings = parseSiteSettings(body.settings);
  try {
    const cur = await getSiteState(ctx.workspaceId, id);
    if (!cur) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (patch.settings?.on && !(patch.slug ?? cur.slug)) return NextResponse.json({ error: "Изберете адрес на страницата." }, { status: 400 });
    const st = await setSiteState(ctx.workspaceId, id, patch);
    return st ? NextResponse.json(st) : NextResponse.json({ error: "Not found" }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
