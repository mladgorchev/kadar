import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { isId } from "@/lib/agencies";
import { requireCtx } from "@/lib/auth";
import { getProperties } from "@/lib/properties";
import { allowed, publishOn } from "@/lib/publish";

export const runtime = "nodejs";

/** POST {count}: upload links for a banner or carousel slides about to be published (JPEG, at most 10). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!publishOn() || !allowed(ctx)) return NextResponse.json({ error: "Публикуването е в платените планове. Изберете план в „План и плащане“." }, { status: 403 });
  const body = await req.json().catch(() => null);
  const count = Number(body?.count);
  if (!Number.isInteger(count) || count < 1 || count > 10) return NextResponse.json({ error: "Между 1 и 10 изображения." }, { status: 400 });
  const props = getProperties();
  if (!(await props.get(ctx.workspaceId, id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const names = Array.from({ length: count }, () => `m_${randomBytes(6).toString("hex")}.jpg`);
    return NextResponse.json({ targets: await props.mediaTargets(id, names) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
