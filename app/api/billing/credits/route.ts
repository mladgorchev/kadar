import { NextResponse } from "next/server";
import { canManage, requireCtx } from "@/lib/auth";
import { addCredits, creditPriceFor, customerFor, getBilling } from "@/lib/billing";
import { CREDIT_PACKS, isCreditPack } from "@/lib/plans";
import { billingEnabled, stripe } from "@/lib/stripe";

export const runtime = "nodejs";

const siteUrl = (req: Request) => (process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
const LIVE = new Set(["active", "trialing", "past_due"]);

/**
 * POST {pack: "one" | "five", back?: path}: extra properties when the plan's month (or the trial) has run out.
 * With a paid plan they are added at once and charged with the next monthly invoice (one click, no card page).
 * Without one, a Stripe Checkout page; the webhook adds them when it's paid. Owner or admin only.
 */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!ctx.userId) return NextResponse.json({ error: "Само с акаунт." }, { status: 400 });
  if (!canManage(ctx)) return NextResponse.json({ error: "Само собственик или администратор може да купува имоти." }, { status: 403 });
  if (!billingEnabled()) return NextResponse.json({ error: "Плащанията още не са включени. Пишете ни." }, { status: 503 });
  const body = await req.json().catch(() => null);
  if (!isCreditPack(body?.pack)) return NextResponse.json({ error: "Непознат пакет." }, { status: 400 });
  const pack = CREDIT_PACKS[body.pack as keyof typeof CREDIT_PACKS];
  const back = typeof body?.back === "string" && body.back.startsWith("/app") && !body.back.startsWith("//") ? body.back : "/app?view=plan";
  try {
    const billing = await getBilling(ctx.workspaceId);
    if (!billing) return NextResponse.json({ error: "Няма работно пространство." }, { status: 404 });
    if (billing.plan === "unlimited") return NextResponse.json({ error: "Това пространство е без ограничение." }, { status: 400 });
    const customer = await customerFor(ctx, billing);
    const price = await creditPriceFor(body.pack);

    if (billing.plan !== "free" && billing.stripe_subscription_id && LIVE.has(billing.plan_status ?? "")) {
      const item = await stripe<{ id: string }>("POST", "invoiceitems", {
        customer,
        subscription: billing.stripe_subscription_id,
        pricing: { price },
        metadata: { workspace_id: ctx.workspaceId, credits: String(pack.credits) },
      }).catch(async (e) => {
        // Older API versions take the price directly.
        if (!/pricing/.test((e as Error).message)) throw e;
        return stripe<{ id: string }>("POST", "invoiceitems", {
          customer,
          subscription: billing.stripe_subscription_id,
          price,
          metadata: { workspace_id: ctx.workspaceId, credits: String(pack.credits) },
        });
      });
      await addCredits(ctx.workspaceId, pack.credits, `ii:${item.id}`, pack.eur);
      return NextResponse.json({ added: pack.credits, invoice: "next" });
    }

    const site = siteUrl(req);
    const sep = back.includes("?") ? "&" : "?";
    const session = await stripe<{ url: string }>("POST", "checkout/sessions", {
      mode: "payment",
      customer,
      client_reference_id: ctx.workspaceId,
      line_items: [{ price, quantity: 1 }],
      metadata: { workspace_id: ctx.workspaceId, credits: String(pack.credits), eur: String(pack.eur) },
      invoice_creation: { enabled: true },
      saved_payment_method_options: { payment_method_save: "enabled" },
      billing_address_collection: "required",
      tax_id_collection: { enabled: true, required: "if_supported" },
      name_collection: { business: { enabled: true, optional: false } },
      customer_update: { name: "auto", address: "auto" },
      locale: "bg",
      success_url: `${site}${back}${sep}bought=${pack.credits}`,
      cancel_url: `${site}${back}`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
