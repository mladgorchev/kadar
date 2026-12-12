import { NextResponse } from "next/server";
import { canManage, isUuid, requireCtx } from "@/lib/auth";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

/**
 * DELETE: remove someone from the workspace, or leave it yourself.
 * Owners and admins can remove members; nobody can remove the owner (and the owner can't leave).
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { userId } = await params;
  if (!ctx.userId || !isUuid(userId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const self = userId === ctx.userId;
  if (!self && !canManage(ctx)) return NextResponse.json({ error: "Само собственик или администратор може да премахва хора." }, { status: 403 });
  const db = getAdmin()!;
  const { data: target } = await db.from("workspace_members").select("role").eq("workspace_id", ctx.workspaceId).eq("user_id", userId).maybeSingle();
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (target.role === "owner") return NextResponse.json({ error: "Собственикът не може да бъде премахнат." }, { status: 400 });
  if (target.role === "admin" && ctx.role !== "owner" && !self) return NextResponse.json({ error: "Само собственикът може да премахне администратор." }, { status: 403 });
  const { error } = await db.from("workspace_members").delete().eq("workspace_id", ctx.workspaceId).eq("user_id", userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
