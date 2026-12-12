import { NextResponse } from "next/server";
import { accountsEnabled, canManage, FREE_VIDEOS, listMemberships, requireCtx } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

/** GET: the current workspace, the caller's role, all their workspaces, and free-plan usage. */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  try {
    const workspaces = ctx.userId ? await listMemberships(ctx.userId) : [];
    const used = ctx.plan === "free" ? (await getStore().propertyKeys(ctx.workspaceId)).size : null;
    return NextResponse.json({
      accounts: accountsEnabled(),
      email: ctx.email,
      workspace: { id: ctx.workspaceId, name: ctx.workspaceName, plan: ctx.plan },
      role: ctx.role,
      workspaces,
      usage: ctx.plan === "free" ? { used, limit: FREE_VIDEOS } : null,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** PUT {name}: rename the workspace (owner or admin). */
export async function PUT(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!ctx.userId || !canManage(ctx)) return NextResponse.json({ error: "Само собственик или администратор може да променя това." }, { status: 403 });
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 60) : "";
  if (!name) return NextResponse.json({ error: "Въведете име." }, { status: 400 });
  const { error } = await getAdmin()!.from("workspaces").update({ name, updated_at: new Date().toISOString() }).eq("id", ctx.workspaceId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, name });
}
