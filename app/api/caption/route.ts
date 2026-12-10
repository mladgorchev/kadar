import { NextResponse } from "next/server";
import { denyWithoutAccess } from "@/lib/access";
import { generateCaption } from "@/lib/caption";
import { parseAgency, parseLang, parseProperty } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const denied = denyWithoutAccess(req);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  return NextResponse.json(await generateCaption(parseProperty(body.property), parseAgency(body.agency), parseLang(body.lang)));
}
