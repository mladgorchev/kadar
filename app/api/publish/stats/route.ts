import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { getProperties } from "@/lib/properties";
import { allowed, profileOf, publishOn } from "@/lib/publish";
import { stats } from "@/lib/zernio";

export const runtime = "nodejs";

/** GET: posts made through Ogledom in the last 30 days, with their views, likes and comments added up (Начало). */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!publishOn() || !allowed(ctx)) return NextResponse.json({ on: false });
  try {
    const since = Date.now() - 30 * 864e5;
    const posts = (await getProperties().list(ctx.workspaceId)).flatMap((p) => p.data.posts).filter((x) => x.status === "published" && !x.removedAt && Date.parse(x.at) >= since);
    const all = posts.length ? await stats(await profileOf(ctx)).catch(() => new Map()) : new Map();
    const sum = { posts: posts.length, views: 0, likes: 0, comments: 0 };
    for (const x of posts) {
      const s = all.get(x.id);
      if (!s) continue;
      sum.views += s.views;
      sum.likes += s.likes;
      sum.comments += s.comments;
    }
    return NextResponse.json({ on: true, ...sum });
  } catch (e) {
    return NextResponse.json({ on: true, error: (e as Error).message }, { status: 500 });
  }
}
