import { NextResponse } from "next/server";
import { isId } from "@/lib/agencies";
import { requireCtx } from "@/lib/auth";
import { getAlo, setAlo } from "@/lib/alo-feed";
import { ALO_CATS, catsFor, ALO_REGIONS, type AloFields } from "@/lib/alo";
import { allowed } from "@/lib/publish";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const options = () => ({
  cats: { sale: catsFor("sale").map((c) => ({ id: c.id, label: c.label })), rent: catsFor("rent").map((c) => ({ id: c.id, label: c.label })) },
  regions: ALO_REGIONS,
});

/** GET: whether the property goes to alo.bg, the category and answers, what's missing and the agency's feed address. */
export async function GET(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const v = await getAlo(ctx.workspaceId, id);
    if (!v) return NextResponse.json({ error: "Имотът не е намерен." }, { status: 404 });
    return NextResponse.json({ ...v, allowed: allowed(ctx), ...options() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** PUT {on?, fields?}: send the property to alo.bg (or stop) and keep the answers alo.bg needs. */
export async function PUT(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  if (body.on === true && !allowed(ctx))
    return NextResponse.json({ error: "Публикуването е в платените планове. Изберете план в „План и плащане“." }, { status: 403 });
  const fields: AloFields = {};
  if (body.fields && typeof body.fields === "object") {
    for (const [k, v] of Object.entries(body.fields as Record<string, unknown>)) {
      if (!/^[a-z_]{2,24}$/.test(k) || typeof v !== "string") continue;
      if (k === "cat" && !ALO_CATS[Number(v)]) continue;
      fields[k] = v.trim().slice(0, 120);
    }
  }
  try {
    const v = await setAlo(ctx.workspaceId, id, { on: typeof body.on === "boolean" ? body.on : undefined, fields });
    if (!v) return NextResponse.json({ error: "Имотът не е намерен." }, { status: 404 });
    return NextResponse.json({ ...v, allowed: allowed(ctx), ...options() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
