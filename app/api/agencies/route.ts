import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { getAgencies, parseAgencyFields } from "@/lib/agencies";

export const runtime = "nodejs";

/** GET: all saved agencies. POST {agency}: save a new one. */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  try {
    return NextResponse.json({ agencies: await getAgencies().list(ctx.workspaceId) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const body = await req.json().catch(() => null);
  const fields = parseAgencyFields(body?.agency);
  if (!fields.name) return NextResponse.json({ error: "Въведете име на агенцията." }, { status: 400 });
  try {
    return NextResponse.json({ agency: await getAgencies().create(ctx.workspaceId, fields) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
