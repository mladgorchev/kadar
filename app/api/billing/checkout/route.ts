import { NextResponse } from "next/server";
import { canManage, requireCtx } from "@/lib/auth";
import { customerFor, getBilling, priceFor } from "@/lib/billing";
import { isPaidPlan } from "@/lib/plans";
import { billingEnabled, stripe } from "@/lib/stripe";

export const runtime = "nodejs";

const siteUrl = (req: Request) => (process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, "");

/**
 * POST {plan: "start" | "agent" | "agency", interval?: "month" | "year"}: a Stripe Checkout page for the plan (owner or admin). Business customers only:
 * company name, address and ЕИК/VAT number are asked for, and go on the invoices. A workspace that already pays
 * changes plan in the customer portal instead.
 */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!ctx.userId) return NextResponse.json({ error: "Плановете са само с акаунт." }, { status: 400 });
  if (!canManage(ctx)) return NextResponse.json({ error: "Само собственик или администратор може да избира план." }, { status: 403 });
  if (!billingEnabled()) return NextResponse.json({ error: "Плащанията още не са включени. Пишете ни и ще включим плана ръчно." }, { status: 503 });
  const body = await req.json().catch(() => null);
  const plan = body?.plan;
  if (!isPaidPlan(plan)) return NextResponse.json({ error: "Непознат план." }, { status: 400 });
  try {
    const billing = await getBilling(ctx.workspaceId);
    if (!billing) return NextResponse.json({ error: "Няма работно пространство." }, { status: 404 });
    if (billing.plan === "unlimited") return NextResponse.json({ error: "Това пространство е без ограничение." }, { status: 400 });
    const site = siteUrl(req);
    const customer = await customerFor(ctx, billing);
    if (billing.plan !== "free" && billing.stripe_subscription_id) {
      const portal = await stripe<{ url: string }>("POST", "billing_portal/sessions", { customer, return_url: `${site}/app?view=plan` });
      return NextResponse.json({ url: portal.url });
    }
    const session = await stripe<{ url: string }>("POST", "checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: ctx.workspaceId,
      line_items: [{ price: await priceFor(plan, body?.interval === "year" ? "year" : "month"), quantity: 1 }],
      subscription_data: { metadata: { workspace_id: ctx.workspaceId, plan } },
      metadata: { workspace_id: ctx.workspaceId },
      allow_promotion_codes: true,
      billing_address_collection: "required",
      tax_id_collection: { enabled: true, required: "if_supported" },
      // The legal name for the invoice (e.g. „Морски Имоти ЕООД“), which is often not the brand's name.
      name_collection: { business: { enabled: true, optional: false } },
      customer_update: { name: "auto", address: "auto" },
      locale: "bg",
      success_url: `${site}/app?view=plan&paid=1`,
      cancel_url: `${site}/app?view=plan`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
