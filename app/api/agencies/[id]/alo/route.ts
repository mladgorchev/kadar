import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { getAgencies, isId } from "@/lib/agencies";
import { feedPath } from "@/lib/alo";
import { feedCount } from "@/lib/alo-feed";
import { SITE } from "@/lib/seo";

export const runtime = "nodejs";

/** GET: the agency's import address for alo.bg and how many properties are in it (owners and admins). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (ctx.role === "member") return NextResponse.json({ error: "Адресът за alo.bg се вижда от собственика и администраторите." }, { status: 403 });
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const agency = await getAgencies()
    .get(ctx.workspaceId, id)
    .catch(() => null);
  if (!agency) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const count = await feedCount(id).catch(() => 0);
  return NextResponse.json({ feedUrl: SITE + feedPath(id), count });
}
