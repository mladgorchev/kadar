import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { generateCaption, generatePortalText } from "@/lib/caption";
import { parseAgency, parseLang, parseProperty } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  // "portal": the title and longer description for imot.bg and alo.bg; otherwise the social post.
  const make = body.kind === "portal" ? generatePortalText : generateCaption;
  return NextResponse.json(await make(parseProperty(body.property), parseAgency(body.agency), parseLang(body.lang)));
}
