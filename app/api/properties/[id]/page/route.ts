import { NextResponse } from "next/server";
import { isId } from "@/lib/agencies";
import { requireCtx } from "@/lib/auth";
import { getPageState, listLeads, markLeadsSeen, pagePath, parsePageSettings, setPage } from "@/lib/pages";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const site = (req: Request) => process.env.SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;

/** GET: the property's public page (published?, link, settings, views) and its viewing requests. */
export async function GET(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const page = await getPageState(ctx.workspaceId, id);
    if (!page) return NextResponse.json({ error: "Имотът не е намерен." }, { status: 404 });
    const { leads } = await listLeads(ctx.workspaceId, id);
    // Opening the property shows its requests: they count as seen.
    await markLeadsSeen(ctx.workspaceId, leads.filter((l) => !l.seen).map((l) => l.id)).catch(() => {});
    return NextResponse.json({ page, url: page.code ? site(req) + pagePath(page.code) : null, leads });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** PUT {on?, settings?}: publish or hide the page, and what it shows. */
export async function PUT(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    const page = await setPage(ctx.workspaceId, id, {
      on: typeof body.on === "boolean" ? body.on : undefined,
      settings: body.settings ? parsePageSettings(body.settings) : undefined,
    });
    if (!page) return NextResponse.json({ error: "Имотът не е намерен." }, { status: 404 });
    return NextResponse.json({ page, url: page.code ? site(req) + pagePath(page.code) : null });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
