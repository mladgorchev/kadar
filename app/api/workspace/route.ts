import { NextResponse } from "next/server";
import { accountsEnabled, canManage, listMemberships, requireCtx } from "@/lib/auth";
import { usageFor } from "@/lib/billing";
import { featuresOf, trialOf } from "@/lib/plans";
import { billingEnabled } from "@/lib/stripe";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

/** GET: the current workspace, the caller's role, all their workspaces, the plan's usage and billing state. */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  try {
    const workspaces = ctx.userId ? await listMemberships(ctx.userId) : [];
    const info = ctx.userId ? await usageFor(ctx) : null;
    const usage = info?.usage ?? null;
    const billing = info?.billing ?? null;
    const refs = ctx.userId ? await refsOf(ctx.workspaceId) : null;
    return NextResponse.json({
      accounts: accountsEnabled(),
      email: ctx.email,
      name: ctx.name,
      workspace: { id: ctx.workspaceId, name: ctx.workspaceName, plan: ctx.plan },
      role: ctx.role,
      workspaces,
      usage,
      features: info?.features ?? featuresOf({ plan: ctx.plan }),
      trialEndsAt: ctx.plan === "free" ? trialOf(billing?.created_at ?? ctx.createdAt).end.toISOString() : null,
      refs,
      billing: {
        enabled: billingEnabled(),
        status: billing?.plan_status ?? null,
        periodEnd: billing?.period_end ?? null,
        cancelAt: billing?.cancel_at ?? null,
        hasCustomer: !!billing?.stripe_customer_id,
        subscribed: !!billing?.stripe_subscription_id && ["active", "trialing", "past_due"].includes(billing?.plan_status ?? ""),
        yearly: !!billing?.period_start && !!billing?.period_end && Date.parse(billing.period_end) - Date.parse(billing.period_start) > 40 * 86_400_000,
        boughtEur: info?.boughtEur ?? 0,
        canManage: canManage(ctx),
      },
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** How new properties are numbered: prefix, running number, suffix (null until migration 0008 is run). */
async function refsOf(ws: string): Promise<{ prefix: string; suffix: string; next: number } | null> {
  const { data, error } = await getAdmin()!.from("workspaces").select("ref_prefix, ref_suffix, ref_next").eq("id", ws).maybeSingle();
  if (error || !data) return null;
  return { prefix: data.ref_prefix, suffix: data.ref_suffix, next: data.ref_next };
}

const AFFIX = /^[\p{L}\p{N} ._\/#-]{0,10}$/u;

/** PUT {name} renames the workspace; PUT {refs: {prefix, suffix, next}} sets how new properties are numbered. Owner or admin. */
export async function PUT(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!ctx.userId || !canManage(ctx)) return NextResponse.json({ error: "Само собственик или администратор може да променя това." }, { status: 403 });
  const body = await req.json().catch(() => null);
  if (body?.refs) {
    const prefix = String(body.refs.prefix ?? "").trimStart();
    const suffix = String(body.refs.suffix ?? "").trimEnd();
    const next = Number(body.refs.next);
    if (!AFFIX.test(prefix) || !AFFIX.test(suffix)) return NextResponse.json({ error: "Представката и наставката може да имат до 10 букви, цифри и знаците - / . # _" }, { status: 400 });
    if (!Number.isInteger(next) || next < 1 || next > 99999999) return NextResponse.json({ error: "Следващият номер трябва да е цяло число от 1 до 99999999." }, { status: 400 });
    const { error } = await getAdmin()!.from("workspaces").update({ ref_prefix: prefix, ref_suffix: suffix, ref_next: next }).eq("id", ctx.workspaceId);
    if (error) return NextResponse.json({ error: /ref_/.test(error.message) ? "Пуснете supabase/migrations/0008_property_numbers.sql в Supabase." : error.message }, { status: 500 });
    return NextResponse.json({ ok: true, refs: { prefix, suffix, next } });
  }
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 60) : "";
  if (!name) return NextResponse.json({ error: "Въведете име." }, { status: 400 });
  const { error } = await getAdmin()!.from("workspaces").update({ name, updated_at: new Date().toISOString() }).eq("id", ctx.workspaceId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, name });
}
