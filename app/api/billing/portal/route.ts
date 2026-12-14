import { NextResponse } from "next/server";
import { canManage, requireCtx } from "@/lib/auth";
import { getBilling, knownCustomer, portalConfiguration } from "@/lib/billing";
import { billingEnabled, stripe } from "@/lib/stripe";

export const runtime = "nodejs";

/** POST: Stripe's customer portal for this workspace: card, invoices, company details, change plan, cancel. */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!ctx.userId || !canManage(ctx)) return NextResponse.json({ error: "Само собственик или администратор може да управлява плащането." }, { status: 403 });
  if (!billingEnabled()) return NextResponse.json({ error: "Плащанията още не са включени." }, { status: 503 });
  try {
    const billing = await getBilling(ctx.workspaceId);
    if (!billing?.stripe_customer_id || !(await knownCustomer(billing.stripe_customer_id))) return NextResponse.json({ error: "Още нямате плащания." }, { status: 400 });
    const site = (process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
    const configuration = await portalConfiguration();
    const s = await stripe<{ url: string }>("POST", "billing_portal/sessions", {
      customer: billing.stripe_customer_id,
      return_url: `${site}/app?view=plan`,
      locale: "bg",
      ...(configuration ? { configuration } : {}),
    });
    return NextResponse.json({ url: s.url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
