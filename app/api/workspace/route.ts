import { NextResponse } from "next/server";
import { accountsEnabled, canManage, listMemberships, requireCtx } from "@/lib/auth";
import { usageFor } from "@/lib/billing";
import { billingEnabled } from "@/lib/stripe";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

/** GET: the current workspace, the caller's role, all their workspaces, the plan's usage and billing state. */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  try {
    const workspaces = ctx.userId ? await listMemberships(ctx.userId) : [];
    const { usage, billing } = ctx.userId ? await usageFor(ctx) : { usage: null, billing: null };
    return NextResponse.json({
      accounts: accountsEnabled(),
      email: ctx.email,
      name: ctx.name,
      workspace: { id: ctx.workspaceId, name: ctx.workspaceName, plan: ctx.plan },
      role: ctx.role,
      workspaces,
      usage,
      billing: {
        enabled: billingEnabled(),
        status: billing?.plan_status ?? null,
        periodEnd: billing?.period_end ?? null,
        cancelAt: billing?.cancel_at ?? null,
        hasCustomer: !!billing?.stripe_customer_id,
        canManage: canManage(ctx),
      },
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
