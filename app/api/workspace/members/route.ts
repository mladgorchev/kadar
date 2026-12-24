import { NextResponse } from "next/server";
import { canManage, personName, personPhone, requireCtx } from "@/lib/auth";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

/** GET: people in the workspace, and (for owners/admins) the open invite links. */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!ctx.userId) return NextResponse.json({ members: [], invites: [] });
  const db = getAdmin()!;
  const { data, error } = await db.from("workspace_members").select("user_id, role, created_at").eq("workspace_id", ctx.workspaceId).order("created_at");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const members = await Promise.all(
    (data ?? []).map(async (m) => {
      const { data: u } = await db.auth.admin.getUserById(m.user_id);
      return { userId: m.user_id, email: u?.user?.email ?? "", name: personName(u?.user?.user_metadata), phone: personPhone(u?.user?.user_metadata), role: m.role, joinedAt: m.created_at, you: m.user_id === ctx.userId };
    }),
  );
  let invites: { id: string; role: string; createdAt: string; expiresAt: string }[] = [];
  if (canManage(ctx)) {
    const { data: inv, error: e2 } = await db
      .from("workspace_invites")
      .select("id, role, created_at, expires_at")
      .eq("workspace_id", ctx.workspaceId)
      .is("accepted_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false });
    if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });
    invites = (inv ?? []).map((i) => ({ id: i.id, role: i.role, createdAt: i.created_at, expiresAt: i.expires_at }));
  }
  return NextResponse.json({ members, invites });
}
