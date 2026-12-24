import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { seatsLeft } from "@/lib/billing";
import { canManage, hashToken, requireCtx } from "@/lib/auth";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

const DAYS = 7;

/** POST {role}: make an invite link (owner or admin). The token is shown once; only its hash is stored. */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!ctx.userId || !canManage(ctx)) return NextResponse.json({ error: "Само собственик или администратор може да кани хора." }, { status: 403 });
  const seats = await seatsLeft(ctx.workspaceId, true);
  if (seats.left <= 0) {
    const msg =
      seats.people <= 1
        ? "Вашият план е за един човек. За екип изберете план „Агент“ (2 души) или „Агенция“ (до 10) в „План и плащане“."
        : `Планът е за до ${seats.people} души, заедно с неизползваните покани. За повече изберете по-голям план в „План и плащане“.`;
    return NextResponse.json({ error: msg, code: "seats" }, { status: 402 });
  }
  const body = await req.json().catch(() => null);
  const role = body?.role === "admin" && ctx.role === "owner" ? "admin" : "member";
  const token = randomBytes(24).toString("base64url");
  const expires = new Date(Date.now() + DAYS * 24 * 3600 * 1000).toISOString();
  const { data, error } = await getAdmin()!
    .from("workspace_invites")
    .insert({ workspace_id: ctx.workspaceId, token_hash: hashToken(token), role, created_by: ctx.userId, expires_at: expires })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const origin = process.env.APP_URL?.replace(/\/$/, "") || new URL(req.url).origin;
  return NextResponse.json({ id: data.id, role, expiresAt: expires, link: `${origin}/invite/${token}` });
}
