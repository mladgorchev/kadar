import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

/**
 * Optional shared access code (ACCESS_CODE env), so a public deployment can't be used by
 * strangers to spend your AI / TTS credits. Replace with Supabase Auth when you add accounts.
 */
export function denyWithoutAccess(req: Request): NextResponse | null {
  const code = process.env.ACCESS_CODE;
  if (!code) return null;
  const given = req.headers.get("x-access-code") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(code);
  if (a.length === b.length && timingSafeEqual(a, b)) return null;
  return NextResponse.json({ error: "access_code" }, { status: 401 });
}
