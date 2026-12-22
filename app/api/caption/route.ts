import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { CHANNELS, generateCaption, generatePortalText, type Channel } from "@/lib/caption";
import { parseAgency, parseLang, parseProperty } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  const p = parseProperty(body.property);
  const a = parseAgency(body.agency);
  const lang = parseLang(body.lang);
  // "portal": the title and longer description for imot.bg and alo.bg; otherwise a post for Facebook, Instagram or TikTok.
  if (body.kind === "portal") return NextResponse.json(await generatePortalText(p, a, lang));
  const channel: Channel = CHANNELS.includes(body.kind) ? body.kind : "facebook";
  return NextResponse.json(await generateCaption(p, a, lang, channel));
}
