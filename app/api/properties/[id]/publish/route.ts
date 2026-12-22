import { NextResponse } from "next/server";
import { isId } from "@/lib/agencies";
import { requireCtx } from "@/lib/auth";
import { getProperties, MEDIA_NAME } from "@/lib/properties";
import { countForImages } from "@/lib/property-count";
import { allowed, MAX_SCHEDULE_DAYS, PLATFORMS, postsWithStats, publishImages, publishOn, publishVideo, type Platform } from "@/lib/publish";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

/** GET: the property's published and scheduled posts, with likes, views and the rest. */
export async function GET(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!publishOn() || !allowed(ctx)) return NextResponse.json({ posts: [] });
  try {
    return NextResponse.json({ posts: await postsWithStats(ctx, id) });
  } catch (e) {
    return NextResponse.json({ posts: [], error: (e as Error).message });
  }
}

/**
 * POST {platform, text, at?, kind?, media?}: publish, now or at `at` (ISO, up to 6 days ahead), the property's newest
 * video, or (kind banner or carousel) images uploaded through /media.
 */
export async function POST(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!publishOn() || !allowed(ctx)) return NextResponse.json({ error: "Публикуването е в платените планове." }, { status: 403 });
  const body = await req.json().catch(() => null);
  const platform = body?.platform as Platform;
  if (!PLATFORMS.includes(platform)) return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  let at: string | null = null;
  if (typeof body.at === "string" && body.at) {
    const t = Date.parse(body.at);
    if (!Number.isFinite(t)) return NextResponse.json({ error: "Невалиден час." }, { status: 400 });
    if (t < Date.now() + 5 * 60e3) return NextResponse.json({ error: "Изберете час поне 5 минути напред." }, { status: 400 });
    if (t > Date.now() + MAX_SCHEDULE_DAYS * 864e5) return NextResponse.json({ error: `Може да насрочите до ${MAX_SCHEDULE_DAYS} дни напред.` }, { status: 400 });
    at = new Date(t).toISOString();
  }
  try {
    const text = typeof body.text === "string" ? body.text : "";
    const kind = body.kind === "banner" || body.kind === "carousel" ? body.kind : "video";
    let post;
    if (kind === "video") post = await publishVideo(ctx, id, { platform, text, at });
    else {
      const names = Array.isArray(body.media) ? (body.media as unknown[]).filter((n): n is string => typeof n === "string" && MEDIA_NAME.test(n)) : [];
      if (!names.length || names.length > 10 || (kind === "banner" && names.length !== 1)) return NextResponse.json({ error: "Няма изображения за публикуване." }, { status: 400 });
      const prop = await getProperties().get(ctx.workspaceId, id);
      if (!prop) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const c = await countForImages(ctx, prop);
      if (!c.ok) return NextResponse.json({ error: c.error, code: "limit" }, { status: 402 });
      post = await publishImages(ctx, id, { platform, kind, names, text, at });
    }
    return NextResponse.json({ post });
  } catch (e) {
    const status = (e as { status?: number }).status;
    const msg = (e as Error).message;
    return NextResponse.json({ error: status === 409 ? "Същото видео с този текст вече е публикувано в последните 24 часа." : msg }, { status: 400 });
  }
}
