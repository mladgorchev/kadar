import { NextResponse } from "next/server";
import { denyWithoutAccess } from "@/lib/access";
import { generateScript } from "@/lib/script";
import { parseAgency, parseLang, parseProperty } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const denied = denyWithoutAccess(req);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  const result = await generateScript(parseProperty(body.property), parseAgency(body.agency), parseLang(body.lang));
  return NextResponse.json(result);
}
