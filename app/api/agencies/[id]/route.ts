import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { getAgencies, isId, parseAgencyFields } from "@/lib/agencies";

export const runtime = "nodejs";

/** PUT {agency}: save changes to an agency's details and branding. DELETE: remove it (its videos stay). */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const fields = parseAgencyFields(body?.agency);
  if (!fields.name) return NextResponse.json({ error: "Въведете име на агенцията." }, { status: 400 });
  try {
    const agency = await getAgencies().update(ctx.workspaceId, id, fields);
    return agency ? NextResponse.json({ agency }) : NextResponse.json({ error: "Not found" }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    await getAgencies().remove(ctx.workspaceId, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
