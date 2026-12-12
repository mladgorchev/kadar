import { NextResponse } from "next/server";
import { canManage, isUuid, requireCtx } from "@/lib/auth";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

/** DELETE: cancel an invite link that hasn't been used yet. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!ctx.userId || !canManage(ctx)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { error } = await getAdmin()!.from("workspace_invites").delete().eq("workspace_id", ctx.workspaceId).eq("id", id).is("accepted_at", null);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
